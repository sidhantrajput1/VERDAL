const SHIPROCKET_API = 'https://apiv2.shiprocket.in/v1/external'
const TOKEN_TTL_MS = 9 * 24 * 60 * 60 * 1000
let tokenCache = { value: '', expiresAt: 0 }

function shippingError(message, status = 503) {
  const error = new Error(message)
  error.status = status
  return error
}

function getConfiguration() {
  const email = String(process.env.SHIPROCKET_EMAIL || '').trim()
  const password = process.env.SHIPROCKET_PASSWORD
  const pickupPostcode = String(process.env.SHIPROCKET_PICKUP_PINCODE || '').trim()
  const weight = Number(process.env.SHIPROCKET_DEFAULT_WEIGHT_KG || 0.5)

  if (!email || !password) {
    throw shippingError('Shiprocket is not configured. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in backend/.env.')
  }
  if (!/^\d{6}$/.test(pickupPostcode)) {
    throw shippingError('Set a valid six-digit SHIPROCKET_PICKUP_PINCODE in backend/.env.')
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    throw shippingError('SHIPROCKET_DEFAULT_WEIGHT_KG must be a positive number.')
  }

  return { email, password, pickupPostcode, weight }
}

async function fetchJson(url, options, failureMessage) {
  let response
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) })
  } catch {
    throw shippingError('Shiprocket could not be reached. Try again shortly.', 502)
  }

  let body
  try {
    body = await response.json()
  } catch {
    body = null
  }
  if (!response.ok) {
    if (response.status === 401) {
      throw shippingError('Shiprocket rejected the API-user credentials. Check SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD.', 503)
    }
    if (response.status === 429) {
      throw shippingError('Shiprocket is receiving too many requests. Try again shortly.', 503)
    }
    throw shippingError(failureMessage, 502)
  }
  return body
}

async function getToken({ email, password }) {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) return tokenCache.value

  const body = await fetchJson(
    `${SHIPROCKET_API}/auth/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    },
    'Shiprocket authentication failed.',
  )
  if (typeof body?.token !== 'string' || !body.token) {
    throw shippingError('Shiprocket did not return an authentication token.', 502)
  }

  tokenCache = { value: body.token, expiresAt: Date.now() + TOKEN_TTL_MS }
  return tokenCache.value
}

function summarizeCouriers(companies) {
  const isFlagged = (value) => value === true || value === 1 || String(value).toLowerCase() === 'true' || String(value) === '1'
  const available = companies.filter((company) => company && !isFlagged(company.blocked) && !isFlagged(company.odablock))
  const deliveryDays = available
    .map((company) => Number(company.estimated_delivery_days))
    .filter((days) => Number.isFinite(days) && days > 0)

  return {
    serviceable: available.length > 0,
    courierCount: available.length,
    fastestEstimatedDays: deliveryDays.length ? Math.min(...deliveryDays) : null,
  }
}

async function checkServiceability(pinCode) {
  if (!/^\d{6}$/.test(pinCode)) {
    throw shippingError('Enter a valid six-digit Indian PIN code.', 400)
  }

  const { email, password, pickupPostcode, weight } = getConfiguration()
  let token = await getToken({ email, password })

  const makeRequest = (authToken) => {
    const query = new URLSearchParams({
      pickup_postcode: pickupPostcode,
      delivery_postcode: pinCode,
      weight: String(weight),
      cod: '0',
    })
    return fetchJson(
      `${SHIPROCKET_API}/courier/serviceability/?${query.toString()}`,
      { headers: { Authorization: `Bearer ${authToken}` } },
      'Shiprocket could not check delivery availability.',
    )
  }

  let response
  try {
    response = await makeRequest(token)
  } catch (error) {
    if (error.status !== 503 || !error.message.includes('API-user credentials')) throw error
    tokenCache = { value: '', expiresAt: 0 }
    token = await getToken({ email, password })
    response = await makeRequest(token)
  }

  const couriers = response?.data?.available_courier_companies
  if (!Array.isArray(couriers)) {
    throw shippingError('Shiprocket returned an unexpected serviceability response.', 502)
  }
  return { pinCode, ...summarizeCouriers(couriers) }
}

async function authenticatedRequest(path, { method = 'GET', body } = {}) {
  const { email, password } = getConfiguration()
  let token = await getToken({ email, password })
  const request = (authToken) => fetchJson(
    `${SHIPROCKET_API}${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${authToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
    `Shiprocket request failed (${path}).`,
  )

  try {
    return await request(token)
  } catch (error) {
    if (error.status !== 503 || !error.message.includes('API-user credentials')) throw error
    tokenCache = { value: '', expiresAt: 0 }
    token = await getToken({ email, password })
    return request(token)
  }
}

function positiveIdentifier(value, field) {
  const identifier = Number(value)
  if (!Number.isSafeInteger(identifier) || identifier <= 0) {
    throw shippingError(`Shiprocket returned an invalid ${field}.`, 502)
  }
  return identifier
}

function confirmShiprocketAction(response, action) {
  const status = String(response?.status ?? '').toLowerCase()
  const statusCode = Number(response?.status_code)
  if (
    !response
    || response.success === false
    || status === 'false'
    || status === '0'
    || (Number.isFinite(statusCode) && statusCode >= 400)
  ) {
    throw shippingError(response?.message || `Shiprocket did not confirm ${action}.`, 502)
  }
  return response
}

async function createShiprocketOrder(payload) {
  const response = await authenticatedRequest('/orders/create/adhoc', { method: 'POST', body: payload })
  return {
    shiprocketOrderId: positiveIdentifier(response?.order_id, 'order id'),
    shipmentId: positiveIdentifier(response?.shipment_id, 'shipment id'),
    response,
  }
}

async function getCourierOptions(shiprocketOrderId) {
  const orderId = positiveIdentifier(shiprocketOrderId, 'order id')
  const query = new URLSearchParams({ order_id: String(orderId) })
  const response = await authenticatedRequest(`/courier/serviceability/?${query.toString()}`)
  const couriers = response?.data?.available_courier_companies
  if (!Array.isArray(couriers)) throw shippingError('Shiprocket returned an unexpected courier response.', 502)
  return couriers.filter((courier) => courier && !courier.blocked && !courier.odablock).map((courier) => ({
    courierId: String(courier.courier_company_id || ''),
    courierName: String(courier.courier_name || ''),
    rate: Number(courier.rate ?? courier.freight_charge ?? courier.freight_charges ?? 0),
    estimatedDeliveryDays: Number(courier.estimated_delivery_days) || null,
    etd: courier.etd || null,
  })).filter((courier) => courier.courierId && courier.courierName && Number.isFinite(courier.rate) && courier.rate >= 0)
}

async function assignAwb({ shipmentId, courierId, reassign = false }) {
  const body = { shipment_id: positiveIdentifier(shipmentId, 'shipment id') }
  if (courierId != null && String(courierId).trim()) body.courier_id = String(courierId).trim()
  if (reassign) body.status = 'reassign'
  const response = await authenticatedRequest('/courier/assign/awb', { method: 'POST', body })
  const data = response?.response?.data || response?.data || response
  const awbCode = String(data?.awb_code || response?.awb_code || '').trim()
  if (!awbCode) {
    throw shippingError(response?.message || data?.message || 'Shiprocket did not assign an AWB to this shipment.', 502)
  }
  return {
    awbCode,
    courierId: String(data?.courier_company_id || response?.courier_company_id || courierId || ''),
    courierName: String(data?.courier_name || response?.courier_name || ''),
    response,
  }
}

async function generateLabel(shipmentId) {
  return authenticatedRequest('/courier/generate/label', {
    method: 'POST',
    body: { shipment_id: [positiveIdentifier(shipmentId, 'shipment id')] },
  })
}

async function requestPickup(shipmentId) {
  const response = await authenticatedRequest('/courier/generate/pickup', {
    method: 'POST',
    body: { shipment_id: [positiveIdentifier(shipmentId, 'shipment id')] },
  })
  return confirmShiprocketAction(response, 'the pickup request')
}

async function generateManifest(shipmentId) {
  return authenticatedRequest('/manifests/generate', {
    method: 'POST',
    body: { shipment_id: [positiveIdentifier(shipmentId, 'shipment id')] },
  })
}

async function cancelShiprocketShipment({ shiprocketOrderId, awbCode }) {
  if (awbCode) {
    const response = await authenticatedRequest('/orders/cancel/shipment/awbs', {
      method: 'POST',
      body: { awbs: [String(awbCode)] },
    })
    return confirmShiprocketAction(response, 'shipment cancellation')
  }
  const response = await authenticatedRequest('/orders/cancel', {
    method: 'POST',
    body: { ids: [positiveIdentifier(shiprocketOrderId, 'order id')] },
  })
  return confirmShiprocketAction(response, 'shipment cancellation')
}

async function trackByAwb(awbCode) {
  if (!String(awbCode || '').trim()) throw shippingError('An AWB is required to track a shipment.', 400)
  const response = await authenticatedRequest(`/courier/track/awb/${encodeURIComponent(String(awbCode).trim())}`)
  confirmShiprocketAction(response, 'tracking lookup')
  const data = response?.tracking_data || response?.data || response
  const track = Array.isArray(data?.shipment_track) ? data.shipment_track : []
  const hasTrackingDetails = Array.isArray(data?.shipment_track_activities)
    || Array.isArray(data?.scans)
    || track.length > 0
    || data?.track_status != null
    || [data?.current_status, data?.current_status_desc, data?.shipment_status, data?.etd]
      .some((value) => typeof value === 'string' && value.trim())
  if (!response || typeof response !== 'object' || Array.isArray(response) || !hasTrackingDetails) {
    throw shippingError(response?.message || 'Shiprocket returned an unexpected tracking response.', 502)
  }
  return response
}

module.exports = {
  assignAwb,
  cancelShiprocketShipment,
  checkServiceability,
  createShiprocketOrder,
  generateLabel,
  generateManifest,
  getCourierOptions,
  requestPickup,
  trackByAwb,
}
