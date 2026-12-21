const mongoose = require('mongoose')
const { Order, Shipment } = require('../models')
const shiprocket = require('../services/shippingService')
const { sendTrackingNotifications } = require('../services/orderNotificationService')
const {
  applyTrackingUpdate,
  getNotificationMilestone,
  isValidWebhookKey,
  parseTrackingDate,
} = require('../services/shipmentTrackingService')

const eligibleOrderStatuses = ['placed', 'processing']
const activeOrderStatuses = [...eligibleOrderStatuses, 'shipped', 'delivered']
const cancellableShipmentStatuses = ['created', 'awb_assigned', 'pickup_scheduled', 'manifest_ready']

function httpError(message, status = 400) {
  const error = new Error(message)
  error.status = status
  return error
}

function validatePackage(body = {}) {
  const packageDetails = {
    packageWeight: Number(body.packageWeight),
    packageLength: Number(body.packageLength),
    packageBreadth: Number(body.packageBreadth),
    packageHeight: Number(body.packageHeight),
  }
  const ranges = {
    packageWeight: [0.01, 1000],
    packageLength: [0.5, 500],
    packageBreadth: [0.5, 500],
    packageHeight: [0.5, 500],
  }
  for (const [field, [minimum, maximum]] of Object.entries(ranges)) {
    if (!Number.isFinite(packageDetails[field]) || packageDetails[field] < minimum || packageDetails[field] > maximum) {
      throw httpError(`${field} must be between ${minimum} and ${maximum}.`)
    }
  }
  return packageDetails
}

function splitName(name) {
  const [firstName, ...lastName] = String(name || '').trim().split(/\s+/)
  return { firstName: firstName || 'Customer', lastName: lastName.join(' ') }
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits
}

function addressLine2(address) {
  return [address.locality, address.landmark].filter(Boolean).join(', ')
}

function buildShiprocketOrder(order, shipment) {
  const email = String(order.buyer.email || '').trim()
  if (!email) throw httpError('Add a customer email to this order before creating its Shiprocket shipment.')
  const address = order.shippingAddress
  if (!address || !/^\d{6}$/.test(String(address.pinCode || ''))) {
    throw httpError('The delivery address needs a valid six-digit Indian PIN code.')
  }
  const phone = normalizePhone(address.mobile || order.buyer.mobile)
  if (!/^[6-9]\d{9}$/.test(phone)) throw httpError('The delivery address needs a valid Indian mobile number.')
  const { firstName, lastName } = splitName(address.fullName || order.buyer.name)
  const productsSubtotal = (order.items || []).reduce((total, item) => total + Number(item.price || 0) * Number(item.quantity || 0), 0)
  const totalDiscount = Math.max(0, Number(order.discount || 0) + Number(order.supercoinDiscount || 0))
  const alternatePhone = normalizePhone(address.alternatePhone)
  const items = (order.items || []).map((item) => ({
    name: String(item.name || 'VERDEL item').slice(0, 120),
    sku: String(item.product?.sku || item.product?._id || item.product || item.name || 'VERDEL-ITEM').slice(0, 80),
    units: Number(item.quantity),
    selling_price: Number(item.price),
    discount: 0,
    tax: 0,
  }))
  const address2 = addressLine2(address)

  return {
    order_id: String(order.orderNumber).slice(0, 50),
    order_date: new Date(order.createdAt || Date.now()).toISOString().slice(0, 19).replace('T', ' '),
    pickup_location: shipment.pickupAddress,
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: String(address.address).slice(0, 190),
    billing_address_2: address2.slice(0, 190),
    billing_city: String(address.city).slice(0, 30),
    billing_pincode: Number(address.pinCode),
    billing_state: String(address.state).slice(0, 60),
    billing_country: 'India',
    billing_email: email,
    billing_phone: Number(phone),
    ...(/^[6-9]\d{9}$/.test(alternatePhone) ? { billing_alternate_phone: Number(alternatePhone) } : {}),
    shipping_is_billing: true,
    order_items: items,
    payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
    shipping_charges: Number(order.shippingCharge || 0),
    giftwrap_charges: 0,
    transaction_charges: 0,
    total_discount: totalDiscount,
    sub_total: Math.round(productsSubtotal * 100) / 100,
    length: shipment.packageLength,
    breadth: shipment.packageBreadth,
    height: shipment.packageHeight,
    weight: shipment.packageWeight,
  }
}

function extractUrl(response, keys) {
  if (!response || typeof response !== 'object') return ''
  for (const key of keys) {
    if (typeof response[key] === 'string' && /^https?:\/\//i.test(response[key])) return response[key]
  }
  for (const value of Object.values(response)) {
    const url = extractUrl(value, keys)
    if (url) return url
  }
  return ''
}

function mapShipment(order, shipment) {
  return {
    order,
    shipment,
    shipmentStatus: shipment?.shipmentStatus || 'pending_shipment',
  }
}

async function notifyTrackingMilestones(order, shipment, milestones) {
  for (const milestone of new Set(milestones.filter(Boolean))) {
    if (shipment) {
      let claimed
      try {
        claimed = await Shipment.findOneAndUpdate(
          { _id: shipment._id, trackingNotificationMilestones: { $ne: milestone } },
          { $addToSet: { trackingNotificationMilestones: milestone } },
          { new: false },
        )
      } catch (error) {
        console.error(`Tracking notification claim failed for shipment ${shipment._id}:`, error.message)
        continue
      }
      if (!claimed) continue
    }
    try {
      await sendTrackingNotifications(order, shipment, milestone)
    } catch (error) {
      console.error(`Tracking notification failed for VERDEL order ${order.orderNumber}:`, error.message)
    }
  }
}

async function syncOrderAfterCourierHandoff(order, shipment) {
  if (!['shipped', 'in_transit', 'out_for_delivery', 'delivered'].includes(shipment.shipmentStatus)) return
  if (!eligibleOrderStatuses.includes(order.status)) return
  order.status = 'shipped'
  await order.save()
}

exports.checkServiceability = async (req, res, next) => {
  try {
    res.json(await shiprocket.checkServiceability(String(req.params.pinCode || '').trim()))
  } catch (error) {
    next(error)
  }
}

exports.listShipments = async (req, res, next) => {
  try {
    const orders = await Order.find({ status: { $in: activeOrderStatuses } })
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('items.product', 'sku')
      .lean()
    const shipments = await Shipment.find({ order: { $in: orders.map((order) => order._id) } })
      .select('-trackingEvents -trackingNotificationMilestones')
      .lean()
    const shipmentByOrder = new Map(shipments.map((shipment) => [String(shipment.order), shipment]))
    let rows = orders.map((order) => mapShipment(order, shipmentByOrder.get(String(order._id)) || null))
    const filter = String(req.query.status || '')
    if (filter === 'pending_shipment') rows = rows.filter(({ shipment, order }) => !shipment && eligibleOrderStatuses.includes(order.status))
    else if (filter === 'ready_to_ship') rows = rows.filter(({ shipment }) => shipment && ['created', 'awb_assigned', 'pickup_scheduled', 'manifest_ready'].includes(shipment.shipmentStatus))
    else if (['creation_failed', 'creation_uncertain', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'].includes(filter)) {
      rows = rows.filter(({ shipment }) => shipment?.shipmentStatus === filter)
    }
    res.json(rows)
  } catch (error) { next(error) }
}

exports.getShipment = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid shipment id.' })
    const shipment = await Shipment.findById(req.params.id).populate({
      path: 'order',
      populate: { path: 'items.product', select: 'sku' },
    })
    if (!shipment) return res.status(404).json({ message: 'Shipment not found.' })
    res.json({ order: shipment.order, shipment })
  } catch (error) { next(error) }
}

exports.createShipment = async (req, res, next) => {
  let shipment
  try {
    if (!mongoose.isValidObjectId(req.params.orderId)) return res.status(400).json({ message: 'Invalid order id.' })
    const packageDetails = validatePackage(req.body)
    const pickupLocation = String(process.env.SHIPROCKET_PICKUP_LOCATION || '').trim()
    if (!pickupLocation) throw httpError('Set SHIPROCKET_PICKUP_LOCATION to an existing pickup name in backend/.env.', 503)
    const order = await Order.findById(req.params.orderId).populate('items.product', 'sku')
    if (!order) throw httpError('Order not found.', 404)
    if (!eligibleOrderStatuses.includes(order.status)) throw httpError('Only confirmed, unshipped orders can be sent to Shiprocket.', 409)
    if (order.paymentMethod === 'razorpay' && order.paymentStatus !== 'paid') throw httpError('Online payment must be verified before creating a shipment.', 409)
    if (order.paymentMethod === 'whatsapp') throw httpError('WhatsApp enquiries must be confirmed as an order before shipment.', 409)
    if (!Array.isArray(order.items) || !order.items.length) throw httpError('An order must contain at least one product.')
    const deliveryAddress = {
      name: order.shippingAddress.fullName || order.buyer.name,
      phone: order.shippingAddress.mobile || order.buyer.mobile,
      email: order.buyer.email,
      address: order.shippingAddress.address,
      address2: addressLine2(order.shippingAddress),
      city: order.shippingAddress.city,
      state: order.shippingAddress.state,
      country: 'India',
      pinCode: order.shippingAddress.pinCode,
    }
    const shiprocketPayload = buildShiprocketOrder(order, { ...packageDetails, pickupAddress: pickupLocation })

    shipment = await Shipment.create({
      order: order._id,
      pickupAddress: pickupLocation,
      deliveryAddress,
      ...packageDetails,
      shipmentStatus: 'creating',
    })

    try {
      const created = await shiprocket.createShiprocketOrder(shiprocketPayload)
      shipment.shiprocketOrderId = created.shiprocketOrderId
      shipment.shipmentId = created.shipmentId
      shipment.shipmentStatus = 'created'
      shipment.shiprocketCreatedAt = new Date()
      shipment.lastError = ''
      await shipment.save()
      console.info(`Shiprocket shipment created for VERDEL order ${order.orderNumber}: ${created.shipmentId}`)
      res.status(201).json({ order, shipment })
    } catch (error) {
      shipment.shipmentStatus = error.status === 502 ? 'creation_uncertain' : 'creation_failed'
      shipment.lastError = error.message
      await shipment.save()
      console.error(`Shiprocket shipment creation failed for VERDEL order ${order.orderNumber}:`, error.message)
      throw error
    }
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A shipment record already exists for this order. Refresh the shipping list before retrying.' })
    next(error)
  }
}

async function findShipment(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw httpError('Invalid shipment id.')
  const shipment = await Shipment.findById(req.params.id)
  if (!shipment) throw httpError('Shipment not found.', 404)
  return shipment
}

exports.listCouriers = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (!shipment.shiprocketOrderId) throw httpError('Shiprocket order has not been created for this shipment.', 409)
    res.json(await shiprocket.getCourierOptions(shipment.shiprocketOrderId))
  } catch (error) { next(error) }
}

async function assignCourierAndAwb(shipment, courierId) {
  if (shipment.shipmentStatus !== 'created' || shipment.awbCode) {
    throw httpError('This shipment is not waiting for courier assignment.', 409)
  }
  const courierOptions = await shiprocket.getCourierOptions(shipment.shiprocketOrderId)
  const selectedCourier = courierId
    ? courierOptions.find((courier) => courier.courierId === String(courierId))
    : null
  if (courierId && !selectedCourier) throw httpError('Select an available Shiprocket courier for this shipment.')
  const result = await shiprocket.assignAwb({ shipmentId: shipment.shipmentId, courierId: selectedCourier?.courierId })
  shipment.awbCode = result.awbCode
  shipment.courierId = result.courierId || selectedCourier?.courierId || ''
  shipment.courierName = result.courierName || selectedCourier?.courierName || ''
  shipment.shippingCharges = selectedCourier?.rate ?? 0
  shipment.shipmentStatus = 'awb_assigned'
  shipment.awbAssignedAt = new Date()
  shipment.lastError = ''
  await shipment.save()

  console.info(`AWB ${shipment.awbCode} assigned to VERDEL order ${shipment.order}`)
  try {
    const order = await Order.findById(shipment.order)
    if (order) await notifyTrackingMilestones(order, shipment, ['shipment_booked'])
  } catch (error) {
    console.error(`Shipment notification could not be prepared for ${shipment.order}:`, error.message)
  }
  return shipment
}

exports.assignCourier = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    res.json(await assignCourierAndAwb(shipment, req.body?.courierId))
  } catch (error) { next(error) }
}

exports.generateAwb = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (shipment.awbCode) return res.json(shipment)
    res.json(await assignCourierAndAwb(shipment, req.body?.courierId))
  } catch (error) { next(error) }
}

exports.generateLabel = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (!shipment.awbCode) throw httpError('Assign a courier and generate the AWB before printing a label.', 409)
    if (shipment.labelUrl) return res.json({ labelUrl: shipment.labelUrl, shipment })
    const response = await shiprocket.generateLabel(shipment.shipmentId)
    const labelUrl = extractUrl(response, ['label_url', 'label'])
    if (!labelUrl) throw httpError(response?.message || 'Shiprocket did not return a label URL.', 502)
    shipment.labelUrl = labelUrl
    await shipment.save()
    res.json({ labelUrl, shipment })
  } catch (error) { next(error) }
}

exports.requestPickup = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (!shipment.awbCode) throw httpError('Generate an AWB before scheduling a pickup.', 409)
    if (!['awb_assigned', 'pickup_scheduled'].includes(shipment.shipmentStatus)) throw httpError('Pickup cannot be scheduled for this shipment status.', 409)
    let response = null
    if (shipment.shipmentStatus === 'awb_assigned') {
      response = await shiprocket.requestPickup(shipment.shipmentId)
      shipment.shipmentStatus = 'pickup_scheduled'
      shipment.pickupScheduledAt = new Date()
      shipment.lastError = ''
      await shipment.save()
    }
    res.json({ response, shipment })
  } catch (error) { next(error) }
}

exports.generateManifest = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (shipment.shipmentStatus !== 'pickup_scheduled') throw httpError('Request pickup before generating the manifest.', 409)
    const response = await shiprocket.generateManifest(shipment.shipmentId)
    const manifestUrl = extractUrl(response, ['manifest_url', 'url'])
    if (!manifestUrl) throw httpError(response?.message || 'Shiprocket did not return a manifest URL.', 502)
    shipment.manifestUrl = manifestUrl
    shipment.shipmentStatus = 'manifest_ready'
    await shipment.save()
    res.json({ manifestUrl, shipment })
  } catch (error) { next(error) }
}

function trackingNotificationMilestones(update, shipment) {
  const milestones = update.newEvents
    .map((event) => getNotificationMilestone(`${event.status} ${event.activity}`))
  if (update.currentTrackingStatusChanged) {
    milestones.push(getNotificationMilestone(shipment.currentTrackingStatus))
  }
  return milestones
}

exports.getShipmentTracking = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (!shipment.awbCode) throw httpError('Generate an AWB before tracking this shipment.', 409)
    res.json({
      shipment: {
        _id: shipment._id,
        shipmentStatus: shipment.shipmentStatus,
        currentTrackingStatus: shipment.currentTrackingStatus,
        courierName: shipment.courierName,
        awbCode: shipment.awbCode,
        trackingUrl: shipment.trackingUrl,
        estimatedDeliveryAt: shipment.estimatedDeliveryAt,
        lastTrackingAt: shipment.lastTrackingAt,
        lastTrackingEventAt: shipment.lastTrackingEventAt,
        trackingEvents: shipment.trackingEvents,
      },
    })
  } catch (error) { next(error) }
}

exports.refreshShipmentTracking = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (!shipment.awbCode) throw httpError('Generate an AWB before tracking this shipment.', 409)
    const response = await shiprocket.trackByAwb(shipment.awbCode)
    const update = applyTrackingUpdate(shipment, response)
    shipment.trackingUrl = extractUrl(response, ['track_url', 'tracking_url']) || shipment.trackingUrl
    await shipment.save()
    const order = await Order.findById(shipment.order)
    if (order) {
      await syncOrderAfterCourierHandoff(order, shipment)
      await notifyTrackingMilestones(order, shipment, trackingNotificationMilestones(update, shipment))
    }
    res.json({ shipment })
  } catch (error) { next(error) }
}

exports.getCustomerOrderTracking = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.orderId)) throw httpError('Invalid order id.')
    const order = await Order.findOne({ _id: req.params.orderId, user: req.user.id })
      .select('orderNumber createdAt status statusHistory deliveredAt')
      .lean()
    if (!order) throw httpError('Order not found.', 404)
    const shipment = await Shipment.findOne({ order: order._id })
      .select('shipmentStatus currentTrackingStatus courierName awbCode trackingUrl estimatedDeliveryAt lastTrackingAt lastTrackingEventAt shiprocketCreatedAt awbAssignedAt pickupScheduledAt trackingEvents')
      .lean()
    if (!shipment) throw httpError('Shipment tracking is available after your order is booked for shipping.', 404)
    res.json({ order, shipment })
  } catch (error) { next(error) }
}

function webhookText(value, field, maximum) {
  if (value == null || value === '') return ''
  if (typeof value !== 'string' && typeof value !== 'number') throw httpError(`Invalid Shiprocket ${field}.`)
  const normalized = String(value).trim()
  if (!normalized || normalized.length > maximum || /[\u0000-\u001f\u007f]/.test(normalized)) {
    throw httpError(`Invalid Shiprocket ${field}.`)
  }
  return normalized
}

function webhookIdentifier(value, field) {
  if (value == null || value === '') return null
  const identifier = Number(value)
  if (!Number.isSafeInteger(identifier) || identifier <= 0) throw httpError(`Invalid Shiprocket ${field}.`)
  return identifier
}

exports.receiveShiprocketWebhook = async (req, res, next) => {
  const expectedKey = String(process.env.SHIPROCKET_WEBHOOK_TOKEN || '')
  if (!expectedKey) return res.status(503).json({ message: 'Shiprocket webhook authentication is not configured.' })
  if (!isValidWebhookKey(req.get('x-api-key'), expectedKey)) {
    return res.status(401).json({ message: 'Shiprocket webhook authentication failed.' })
  }

  try {
    const payload = req.body
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw httpError('Invalid Shiprocket webhook payload.')
    }
    const awbCode = webhookText(payload.awb, 'AWB', 80)
    const shipmentId = webhookIdentifier(payload.shipment_id, 'shipment id')
    const shiprocketOrderId = webhookIdentifier(payload.sr_order_id, 'order id')
    const orderNumber = webhookText(payload.order_id, 'order reference', 50)
    const data = payload.tracking_data || payload.data || payload
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw httpError('Invalid Shiprocket tracking data.')
    }
    for (const field of ['current_status', 'current_status_desc', 'shipment_status']) {
      webhookText(data[field], field, 120)
    }
    for (const field of ['current_timestamp', 'last_updated', 'etd', 'estimated_delivery_date', 'estimated_delivery', 'edd', 'awb_assigned_date']) {
      if (data[field] != null && data[field] !== '') {
        if (typeof data[field] !== 'string') throw httpError(`Invalid Shiprocket ${field}.`)
        webhookText(data[field], field, 80)
        if (!parseTrackingDate(data[field])) throw httpError(`Invalid Shiprocket ${field}.`)
      }
    }
    if (payload.awb_assigned_date != null && payload.awb_assigned_date !== '') {
      if (typeof payload.awb_assigned_date !== 'string' || !parseTrackingDate(payload.awb_assigned_date)) {
        throw httpError('Invalid Shiprocket AWB assignment timestamp.')
      }
    }
    const hasTrackingStatus = ['current_status', 'current_status_desc', 'shipment_status']
      .some((key) => typeof data[key] === 'string' && data[key].trim())
    const scans = data.shipment_track_activities || data.scans || payload.scans
    if (scans !== undefined && !Array.isArray(scans)) throw httpError('Invalid Shiprocket tracking scan list.')
    if (Array.isArray(scans) && scans.length > 250) throw httpError('Shiprocket webhook contains too many tracking scans.')
    for (const [index, scan] of (scans || []).entries()) {
      if (!scan || typeof scan !== 'object' || Array.isArray(scan)) {
        throw httpError(`Invalid Shiprocket tracking scan at index ${index}.`)
      }
      const scanStatus = webhookText(scan['sr-status-label'] || scan.status || scan.current_status, 'scan status', 100)
      const scanActivity = webhookText(scan.activity || scan.description, 'scan activity', 500)
      if (!scanStatus && !scanActivity) throw httpError(`Shiprocket tracking scan at index ${index} has no status or activity.`)
      webhookText(scan.location, 'scan location', 200)
      const scanDate = scan.date || scan.timestamp || scan.created_at
      if (scanDate != null && (typeof scanDate !== 'string' || !parseTrackingDate(scanDate))) {
        throw httpError(`Invalid Shiprocket tracking timestamp at index ${index}.`)
      }
    }
    if (!awbCode && !shipmentId && !shiprocketOrderId && !orderNumber) {
      throw httpError('Shiprocket webhook is missing shipment identifiers.')
    }
    if (!hasTrackingStatus && (!Array.isArray(scans) || !scans.length)) {
      throw httpError('Shiprocket webhook is missing tracking events.')
    }

    const terms = []
    if (awbCode) terms.push({ awbCode })
    if (shipmentId) terms.push({ shipmentId })
    if (shiprocketOrderId) terms.push({ shiprocketOrderId })
    let orderReference
    if (orderNumber) {
      orderReference = await Order.findOne({ orderNumber }).select('_id').lean()
      if (!orderReference) return res.status(404).json({ message: 'VERDEL order reference was not found.' })
      terms.push({ order: orderReference._id })
    }

    const matches = await Shipment.find({ $or: terms }).limit(2)
    if (!matches.length) return res.status(404).json({ message: 'Shipment was not found.' })
    if (matches.length > 1) return res.status(409).json({ message: 'Webhook identifiers matched multiple shipments.' })
    const shipment = matches[0]
    if (awbCode && shipment.awbCode && shipment.awbCode !== awbCode) {
      throw httpError('Shiprocket webhook identifiers do not match this shipment.', 409)
    }
    if (shipmentId && Number(shipment.shipmentId) !== shipmentId) {
      throw httpError('Shiprocket webhook shipment id does not match.', 409)
    }
    if (shiprocketOrderId && Number(shipment.shiprocketOrderId) !== shiprocketOrderId) {
      throw httpError('Shiprocket webhook order id does not match.', 409)
    }
    if (orderReference && String(shipment.order) !== String(orderReference._id)) {
      throw httpError('Shiprocket webhook order reference does not match.', 409)
    }
    if (awbCode && !shipment.awbCode) {
      shipment.awbCode = awbCode
      shipment.awbAssignedAt = parseTrackingDate(payload.awb_assigned_date) || shipment.awbAssignedAt
    }
    const courierName = webhookText(payload.courier_name, 'courier name', 120)
    if (courierName) shipment.courierName = courierName

    const update = applyTrackingUpdate(shipment, payload)
    await shipment.save()
    console.info(`Shiprocket tracking webhook processed for shipment ${shipment._id}: ${update.newEvents.length} new event(s).`)
    const order = await Order.findById(shipment.order)
    if (order) await syncOrderAfterCourierHandoff(order, shipment)
    res.status(200).json({ received: true })
    if (order) {
      notifyTrackingMilestones(order, shipment, trackingNotificationMilestones(update, shipment))
        .catch((error) => console.error(`Shiprocket webhook notification failed for shipment ${shipment._id}:`, error.message))
    }
  } catch (error) {
    next(error)
  }
}

exports.cancelShipment = async (req, res, next) => {
  try {
    const shipment = await findShipment(req)
    if (!cancellableShipmentStatuses.includes(shipment.shipmentStatus)) {
      throw httpError('Shiprocket only allows cancellation before the shipment is handed to the courier.', 409)
    }
    const response = await shiprocket.cancelShiprocketShipment({
      shiprocketOrderId: shipment.shiprocketOrderId,
      awbCode: shipment.awbCode,
    })
    shipment.shipmentStatus = 'cancelled'
    shipment.lastError = ''
    await shipment.save()
    console.info(`Shiprocket shipment cancelled for VERDEL order ${shipment.order}`)
    res.json({ response, shipment })
  } catch (error) { next(error) }
}
