const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const Razorpay = require('razorpay')
const mongoose = require('mongoose')
const multer = require('multer')
const cloudinary = require('../config/cloudinary')
const { User, Product, Order, Shipment, Category, Coupon, Review, Cart, Newsletter, ContactMessage } = require('../models')
const { protect, optionalProtect, admin } = require('../middleware/authMiddleware')
const { checkServiceability } = require('../services/shippingService')
const {
  sendCodOrderNotifications,
  sendMerchantOrderNotifications,
  sendTrackingNotifications,
} = require('../services/orderNotificationService')
const { calculateSupercoinQuote } = require('../services/supercoinService')
const { refreshMembership } = require('../services/membershipService')
const {
  calculateCombinedCouponDiscount,
  calculateCouponDiscount,
  chooseBestThresholdCoupon,
  validateCouponCombination,
} = require('../services/couponService')

const router = express.Router()
const orderStatuses = ['pending_payment', 'pending_confirmation', 'placed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']
const firstOrderQualifyingStatuses = ['placed', 'processing', 'shipped', 'delivered', 'refunded']
const paymentStatuses = ['pending', 'paid', 'failed', 'refunded']
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, done) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      const error = new Error('Upload JPG, PNG, WebP, or AVIF product images')
      error.status = 400
      return done(error)
    }
    done(null, true)
  },
})
const signToken = (user) => jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '5d' })
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const money = (value) => Math.round(value * 100) / 100
const slugify = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const shippingChargeFor = (subtotal) => subtotal >= Number(process.env.FREE_SHIPPING_THRESHOLD || 999)
  ? 0
  : Number(process.env.STANDARD_SHIPPING_CHARGE || 99)

function httpError(message, status = 400) {
  const error = new Error(message)
  error.status = status
  return error
}

async function hasPreviousQualifyingOrder(userId, session) {
  let query = Order.exists({
    user: userId,
    $or: [
      { paymentStatus: 'paid' },
      { status: { $in: firstOrderQualifyingStatuses } },
    ],
  })
  if (session) query = query.session(session)
  return Boolean(await query)
}

function couponPayload(body = {}) {
  const code = String(body.code || '').trim().toUpperCase()
  const type = String(body.type || '')
  const value = Number(body.value)
  const minimumAmount = Number(body.minimumAmount ?? 0)
  const firstOrderOnly = body.firstOrderOnly === undefined ? false : body.firstOrderOnly
  const stackableWithFirstOrder = body.stackableWithFirstOrder === undefined ? false : body.stackableWithFirstOrder
  const expiresAtInput = String(body.expiresAt || '').trim()
  const isActive = body.isActive === undefined ? true : body.isActive

  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw httpError('Coupon code must be 3-30 letters, numbers, hyphens, or underscores.')
  if (!['percentage', 'fixed'].includes(type)) throw httpError('Select a percentage or fixed-amount coupon.')
  if (!Number.isFinite(value) || value <= 0 || (type === 'percentage' && value > 100)) {
    throw httpError(type === 'percentage' ? 'Percentage discount must be greater than 0 and no more than 100.' : 'Discount amount must be greater than 0.')
  }
  if (!Number.isFinite(minimumAmount) || minimumAmount < 0) throw httpError('Minimum order amount must be zero or more.')
  if (typeof firstOrderOnly !== 'boolean') throw httpError('First-order eligibility must be enabled or disabled.')
  if (typeof stackableWithFirstOrder !== 'boolean') throw httpError('First-order stacking must be enabled or disabled.')
  if (typeof isActive !== 'boolean') throw httpError('Coupon status must be active or inactive.')

  let expiresAt = null
  if (expiresAtInput) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAtInput)) throw httpError('Enter a valid coupon expiry date.')
    expiresAt = new Date(`${expiresAtInput}T23:59:59.999+05:30`)
    if (Number.isNaN(expiresAt.getTime())) throw httpError('Enter a valid coupon expiry date.')
  }

  return { code, type, value, minimumAmount, firstOrderOnly, stackableWithFirstOrder, expiresAt, isActive }
}

function adminProductPayload(body) {
  const name = String(body.name || '').trim()
  const colorVariants = Array.isArray(body.colorVariants)
    ? body.colorVariants.map((variant) => ({
      name: String(variant.name || '').trim(),
      swatch: String(variant.swatch || ''),
      images: Array.isArray(variant.images) ? variant.images : [],
      inventory: Array.isArray(variant.inventory) ? variant.inventory.map((item) => ({
        size: String(item.size || '').trim(),
        stock: Number(item.stock),
        sku: String(item.sku || '').trim().toUpperCase(),
      })) : [],
    })).filter((variant) => variant.name)
    : []
  const variantsHaveStock = colorVariants.length > 0
  const stock = variantsHaveStock
    ? colorVariants.reduce((sum, variant) => sum + variant.inventory.reduce((total, item) => total + (Number.isFinite(item.stock) ? item.stock : 0), 0), 0)
    : Number(body.stock ?? 0)
  const sizes = Array.isArray(body.sizes) ? [...new Set(body.sizes.map((size) => String(size).trim()).filter(Boolean))] : []
  const regularPrice = Number(body.regularPrice ?? body.originalPrice ?? body.price)
  const salePrice = body.salePrice == null || body.salePrice === '' ? regularPrice : Number(body.salePrice)
  const status = body.status || (body.isActive === false ? 'draft' : 'active')
  const images = Array.isArray(body.images) ? body.images.map((image) => String(image).trim()).filter(Boolean) : []

  return {
    name,
    slug: slugify(body.slug || name),
    sku: String(body.sku || '').trim().toUpperCase(),
    shortDescription: String(body.shortDescription || '').trim(),
    description: String(body.description || '').trim(),
    price: salePrice,
    originalPrice: regularPrice,
    costPrice: body.costPrice == null || body.costPrice === '' ? null : Number(body.costPrice),
    category: body.category,
    gender: ['men', 'women', 'unisex'].includes(body.gender) ? body.gender : 'unisex',
    images,
    imageAssets: Array.isArray(body.imageAssets) ? body.imageAssets : [],
    sizes,
    colors: colorVariants.map((variant) => variant.name),
    colorVariants,
    stock,
    lowStockThreshold: Number(body.lowStockThreshold ?? 5),
    fabricType: String(body.material ?? body.fabricType ?? '').trim(),
    fabricComposition: String(body.fabricComposition || '').trim(),
    fitType: String(body.fitType ?? body.fit ?? '').trim(),
    careInstructions: Array.isArray(body.careInstructions)
      ? body.careInstructions.map((instruction) => String(instruction).trim()).filter(Boolean)
      : String(body.careInstructions || '').split(/\r?\n/).map((instruction) => instruction.trim()).filter(Boolean),
    tags: Array.isArray(body.tags)
      ? body.tags.map((tag) => String(tag).trim()).filter(Boolean)
      : String(body.tags || '').split(',').map((tag) => tag.trim()).filter(Boolean),
    isFeatured: Boolean(body.isFeatured),
    isNewArrival: Boolean(body.isNewArrival),
    isActive: status === 'active',
    isDemo: false,
  }
}

function validateAdminProduct(product, requestedStatus) {
  if (!product.name) return 'Product name is required'
  if (!product.sku) return 'SKU is required'
  if (!['active', 'draft'].includes(requestedStatus)) return 'Product status must be Active or Draft'
  if (!mongoose.isValidObjectId(product.category)) return 'Select a valid product category'
  if (!Number.isFinite(product.price) || product.price <= 0) return 'Price must be greater than zero'
  if (!Number.isFinite(product.originalPrice) || product.originalPrice <= 0) return 'Regular price must be greater than zero'
  if (product.price > product.originalPrice) return 'Sale price cannot exceed regular price'
  if (!Number.isFinite(product.stock) || product.stock < 0) return 'Stock quantity cannot be negative'
  if (!Number.isFinite(product.lowStockThreshold) || product.lowStockThreshold < 0) return 'Low stock alert cannot be negative'
  if (product.isActive && product.images.length === 0) return 'Add at least one product image before publishing'
  if (product.isActive && (!product.sizes.length || !product.colorVariants.length)) return 'Select at least one size and one color before publishing'
  if (product.isActive && product.colorVariants.some((variant) => product.sizes.some((size) => !variant.inventory.some((item) => item.size === size)))) {
    return 'Add inventory for every selected size and color combination'
  }
  if (product.colorVariants.some((variant) => variant.inventory.some((item) => !item.size || !Number.isInteger(item.stock) || item.stock < 0))) {
    return 'Variant stock must be a non-negative whole number'
  }
  return ''
}

function handleAdminProductError(error, res, next) {
  if (error.code === 11000) {
    const message = error.keyPattern?.sku ? 'A product with this SKU already exists' : 'A product with this slug already exists'
    return res.status(409).json({ message })
  }
  next(error)
}

async function priceCart(items, session) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    const error = new Error('Cart must contain between 1 and 50 items')
    error.status = 400
    throw error
  }
  const lines = []
  for (const item of items) {
    const quantity = Number(item.quantity)
    if (!mongoose.isValidObjectId(item.productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      const error = new Error('Each item needs a valid product, size, color, and quantity from 1 to 10')
      error.status = 400
      throw error
    }
    const productQuery = Product.findOne({ _id: item.productId, isActive: true })
    if (session) productQuery.session(session)
    const product = await productQuery
    if (!product) {
      const error = new Error('A product in your cart is no longer available')
      error.status = 409
      throw error
    }
    if (!product.sizes.includes(item.size) || !product.colors.includes(item.color)) {
      const error = new Error(`Selected size or color is no longer available for ${product.name}`)
      error.status = 409
      throw error
    }
    const variant = product.colorVariants.find((entry) => entry.name === item.color)
    const sizeInventory = variant?.inventory.find((entry) => entry.size === item.size)
    const stock = variant ? (sizeInventory?.stock ?? 0) : product.stock
    if (quantity > stock) {
      const error = new Error(`Only ${stock} ${product.name} item(s) are currently available`)
      error.status = 409
      throw error
    }
    lines.push({
      product: product._id,
      name: product.name,
      price: product.price,
      quantity,
      size: item.size,
      color: item.color,
      stock,
      variantName: variant?.name,
    })
  }
  return lines
}

async function getQuote(items, couponInput, session, userId, redeemSupercoins = false) {
  if (redeemSupercoins && !userId) throw httpError('Sign in to redeem Supercoins.', 401)
  const lines = await priceCart(items, session)
  const subtotal = money(lines.reduce((total, item) => total + item.price * item.quantity, 0))
  let discount = 0
  let couponCodes = []
  if (couponInput && (Array.isArray(couponInput) ? couponInput.length : String(couponInput).trim())) {
    const inputCodes = Array.isArray(couponInput) ? couponInput : String(couponInput).split(',')
    const requestedCodes = [...new Set(inputCodes.map((code) => String(code).trim().toUpperCase()).filter(Boolean))]
    if (requestedCodes.length > 2 || requestedCodes.some((code) => !/^[A-Z0-9_-]{3,30}$/.test(code))) {
      throw httpError('Enter one valid coupon code; first-order offers may combine with one threshold offer.')
    }

    const couponQuery = Coupon.find({
      code: { $in: requestedCodes },
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    })
    if (session) couponQuery.session(session)
    const requestedCoupons = await couponQuery
    if (requestedCoupons.length !== requestedCodes.length) {
      throw httpError('Coupon is invalid, expired, or the minimum order amount has not been met.')
    }
    validateCouponCombination(requestedCoupons)

    const firstOrderCoupon = requestedCoupons.find((coupon) => coupon.firstOrderOnly)
    const hasPreviousOrder = firstOrderCoupon && userId
      ? await hasPreviousQualifyingOrder(userId, session)
      : false

    for (const coupon of requestedCoupons) {
      calculateCouponDiscount({ coupon, subtotal, userId, hasPreviousOrder })
    }

    let appliedCoupons = requestedCoupons
    if (firstOrderCoupon) {
      const candidatesQuery = Coupon.find({
        isActive: true,
        firstOrderOnly: false,
        stackableWithFirstOrder: true,
        minimumAmount: { $lte: subtotal },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      })
      if (session) candidatesQuery.session(session)
      const bestThresholdCoupon = chooseBestThresholdCoupon(await candidatesQuery, subtotal)
      appliedCoupons = bestThresholdCoupon ? [firstOrderCoupon, bestThresholdCoupon] : [firstOrderCoupon]
    }

    validateCouponCombination(appliedCoupons)
    couponCodes = appliedCoupons.map((coupon) => coupon.code)
    discount = calculateCombinedCouponDiscount({ coupons: appliedCoupons, subtotal, userId, hasPreviousOrder })
  }
  let supercoinBalance = 0
  let membershipActive = false
  let membershipExpiresAt
  if (userId) {
    let userQuery = User.findById(userId).select('supercoinBalance membershipExpiresAt membershipQualifyingUnits')
    if (session) userQuery = userQuery.session(session)
    const user = await userQuery
    if (!user) throw httpError('Account not found.', 404)
    supercoinBalance = user.supercoinBalance || 0
    const membership = await refreshMembership(user, session)
    membershipActive = membership.membershipActive
    membershipExpiresAt = membership.membershipExpiresAt
  }
  const supercoinQuote = calculateSupercoinQuote({
    subtotal,
    couponDiscount: discount,
    balance: supercoinBalance,
    redeem: redeemSupercoins,
  })
  const shippingCharge = membershipActive ? 0 : shippingChargeFor(supercoinQuote.merchandiseAfterAllDiscounts)
  return {
    lines,
    subtotal,
    discount,
    supercoinsAvailable: supercoinQuote.supercoinsAvailable,
    supercoinsRedeemed: supercoinQuote.supercoinsRedeemed,
    supercoinDiscount: supercoinQuote.supercoinDiscount,
    supercoinsEarned: userId ? supercoinQuote.supercoinsEarned : 0,
    membershipActive,
    membershipExpiresAt,
    shippingCharge,
    total: money(supercoinQuote.merchandiseAfterAllDiscounts + shippingCharge),
    couponCode: couponCodes.join(', '),
    couponCodes,
  }
}

function validateBuyer(buyer, shippingAddress) {
  const mobile = String(buyer?.mobile || '').replace(/\s+/g, '')
  if (!buyer?.name?.trim() || !/^(?:\+91)?[6-9]\d{9}$/.test(mobile)) {
    const error = new Error('Enter a name and a valid Indian mobile number')
    error.status = 400
    throw error
  }
  if (!/^\d{6}$/.test(String(shippingAddress?.pinCode || ''))) {
    const error = new Error('Enter a valid six-digit PIN code')
    error.status = 400
    throw error
  }
  for (const field of ['address', 'city', 'state']) {
    if (!shippingAddress?.[field]?.trim()) {
      const error = new Error(`Delivery ${field} is required`)
      error.status = 400
      throw error
    }
  }
  for (const field of ['locality', 'landmark']) {
    if (shippingAddress[field] != null && (typeof shippingAddress[field] !== 'string' || shippingAddress[field].length > (field === 'landmark' ? 200 : 100))) {
      const error = new Error(`Delivery ${field} is invalid`)
      error.status = 400
      throw error
    }
    if (typeof shippingAddress[field] === 'string') shippingAddress[field] = shippingAddress[field].trim()
  }
  if (shippingAddress.alternatePhone) {
    const alternatePhone = String(shippingAddress.alternatePhone).replace(/\s+/g, '')
    if (!/^(?:\+91)?[6-9]\d{9}$/.test(alternatePhone)) {
      const error = new Error('Enter a valid alternate Indian mobile number')
      error.status = 400
      throw error
    }
    shippingAddress.alternatePhone = alternatePhone
  }
  if (shippingAddress.location != null) {
    const rawLat = shippingAddress.location.lat
    const rawLng = shippingAddress.location.lng
    const lat = Number(rawLat)
    const lng = Number(rawLng)
    if (rawLat == null || String(rawLat).trim() === '' || !Number.isFinite(lat) || lat < -90 || lat > 90
      || rawLng == null || String(rawLng).trim() === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      const error = new Error('Select a valid delivery location')
      error.status = 400
      throw error
    }
    shippingAddress.location = { lat, lng }
  }
}

async function reserveOrderInventory(order, session) {
  for (const line of order.items) {
    const product = await Product.findById(line.product).session(session)
    const variant = product?.colorVariants.find((entry) => entry.name === line.color)
    const inventory = variant?.inventory.find((entry) => entry.size === line.size)
    const update = inventory
      ? await Product.updateOne(
        { _id: line.product, colorVariants: { $elemMatch: { name: line.color, inventory: { $elemMatch: { size: line.size, stock: { $gte: line.quantity } } } } } },
        { $inc: { 'colorVariants.$[color].inventory.$[size].stock': -line.quantity, stock: -line.quantity } },
        { arrayFilters: [{ 'color.name': line.color }, { 'size.size': line.size }], session },
      )
      : await Product.updateOne({ _id: line.product, stock: { $gte: line.quantity } }, { $inc: { stock: -line.quantity } }, { session })
    if (update.modifiedCount !== 1) {
      const error = new Error(`Stock changed before order confirmation for ${line.name}`)
      error.status = 409
      throw error
    }
  }
}

async function redeemSupercoinsForOrder(order, session) {
  if (!order.supercoinsRedeemed) return
  if (!order.user) throw httpError('Sign in to redeem Supercoins.', 401)
  const result = await User.updateOne(
    { _id: order.user, supercoinBalance: { $gte: order.supercoinsRedeemed } },
    { $inc: { supercoinBalance: -order.supercoinsRedeemed } },
    { session },
  )
  if (result.modifiedCount !== 1) {
    throw httpError('Your Supercoin balance changed. Refresh your order summary and try again.', 409)
  }
}

async function awardSupercoinsForOrder(order, session) {
  if (!order.user || order.supercoinsAwardedAt) return 0
  const earned = Math.max(0, Math.floor(Number(order.supercoinsEarned) || 0))
  if (earned > 0) {
    const result = await User.updateOne(
      { _id: order.user },
      { $inc: { supercoinBalance: earned } },
      { session },
    )
    if (result.modifiedCount !== 1) throw httpError('Customer account was not found while awarding Supercoins.', 409)
  }
  order.supercoinsAwardedAt = new Date()
  return earned
}

async function refundSupercoinsForOrder(order, session) {
  if (!order.user || !order.supercoinsRedeemed || order.supercoinsRefundedAt) return
  const result = await User.updateOne(
    { _id: order.user },
    { $inc: { supercoinBalance: order.supercoinsRedeemed } },
    { session },
  )
  if (result.modifiedCount !== 1) throw httpError('Customer account was not found while returning Supercoins.', 409)
  order.supercoinsRefundedAt = new Date()
}

async function persistNotificationResults(order, statusField, notifications) {
  const updates = {}
  for (const channel of ['email', 'sms']) {
    if (notifications[channel].sent && !order[statusField]?.[`${channel}SentAt`]) {
      updates[`${statusField}.${channel}SentAt`] = new Date()
    }
  }
  if (Object.keys(updates).length) {
    try {
      await Order.updateOne({ _id: order._id }, { $set: updates })
      const currentStatus = order[statusField]?.toObject?.() || order[statusField] || {}
      order[statusField] = { ...currentStatus, ...Object.fromEntries(
        Object.entries(updates).map(([key, value]) => [key.split('.').pop(), value]),
      ) }
    } catch (error) {
      console.error(`Order ${statusField} could not be saved for ${order.orderNumber}:`, error.message)
    }
  }
}

async function alertMerchantOfOrder(order) {
  const notifications = await sendMerchantOrderNotifications(order)
  await persistNotificationResults(order, 'merchantNotifications', notifications)
  return notifications
}

async function confirmCodOrder(order) {
  const [notifications] = await Promise.all([
    sendCodOrderNotifications(order),
    alertMerchantOfOrder(order),
  ])
  await persistNotificationResults(order, 'codNotifications', notifications)
  return { type: 'cod', order, notifications }
}

function whatsappOrderUrl(order) {
  const number = String(process.env.WHATSAPP_BUSINESS_NUMBER || '').replace(/\D/g, '')
  if (!number) return ''
  const message = [
    `VERDEL order enquiry ${order.orderNumber}`,
    `Name: ${order.buyer.name}`,
    `Mobile: ${order.buyer.mobile}`,
    `Email: ${order.buyer.email || 'Not provided'}`,
    `Delivery address: ${order.shippingAddress.address}, ${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.pinCode}`,
    ...order.items.map((item) => `${item.name} — ${item.quantity} × ₹${item.price}, size ${item.size}, color ${item.color}`),
    `Subtotal: ₹${order.subtotal}`,
    `Shipping: ₹${order.shippingCharge}`,
    `Total: ₹${order.total}`,
    'Awaiting manual order confirmation.',
  ].join('\n')
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

router.post('/auth/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body
    if (!name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') || !password || password.length < 8) {
      return res.status(400).json({ message: 'Enter a name, valid email, and password with at least 8 characters' })
    }
    if (await User.findOne({ email: email.toLowerCase() })) return res.status(409).json({ message: 'Email already registered' })
    const user = await User.create({ name: name.trim(), email: email.toLowerCase(), password: await bcrypt.hash(password, 12) })
    res.status(201).json({ token: signToken(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } })
  } catch (error) { next(error) }
})

router.post('/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body
    const user = await User.findOne({ email: String(email || '').toLowerCase() }).select('+password')
    if (!user || !(await bcrypt.compare(password || '', user.password))) return res.status(401).json({ message: 'Invalid email or password' })
    res.json({ token: signToken(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } })
  } catch (error) { next(error) }
})

router.get('/categories', async (req, res, next) => {
  try {
    const filter = { isActive: true }
    if (req.query.featured === 'true') filter.isFeatured = true
    res.json(await Category.find(filter).sort({ sortOrder: 1, name: 1 }).select('name slug image'))
  } catch (error) { next(error) }
})

router.get('/products', async (req, res, next) => {
  try {
    const filter = { isActive: true, isDeleted: { $ne: true } }
    const categoryValue = String(req.query.category || '')
    if (categoryValue && categoryValue !== 'All') {
      const category = await Category.findOne({
        $or: [{ slug: categoryValue.toLowerCase() }, { name: new RegExp(`^${escapeRegex(categoryValue)}$`, 'i') }],
        isActive: true,
      }).select('_id')
      if (!category) return res.json({ products: [], pagination: { page: 1, limit: 12, total: 0, pages: 0 } })
      filter.category = category._id
    }
    if (req.query.search) filter.$text = { $search: String(req.query.search).slice(0, 100) }
    if (req.query.drop) filter.drop = String(req.query.drop).slice(0, 30)
    if (req.query.size) filter.sizes = { $in: String(req.query.size).split(',').slice(0, 10) }
    if (req.query.color) filter.colors = { $in: String(req.query.color).split(',').slice(0, 10) }
    if (req.query.audience && ['men', 'women', 'unisex'].includes(String(req.query.audience))) {
      filter.gender = String(req.query.audience)
    }
    const minPrice = Number(req.query.minPrice)
    const maxPrice = Number(req.query.maxPrice)
    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
      filter.price = {}
      if (Number.isFinite(minPrice)) filter.price.$gte = Math.max(0, minPrice)
      if (Number.isFinite(maxPrice)) filter.price.$lte = Math.max(0, maxPrice)
    }
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1))
    const limit = Math.max(1, Math.min(48, Number.parseInt(req.query.limit, 10) || 12))
    const sortMap = {
      newest: { createdAt: -1 },
      'price-asc': { price: 1, _id: 1 },
      'price-desc': { price: -1, _id: 1 },
      featured: { isFeatured: -1, createdAt: -1 },
    }
    const sort = sortMap[req.query.sort] || sortMap.newest
    const [total, items] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter).select('-costPrice -imageAssets -sku -colorVariants.inventory.sku').populate('category', 'name slug').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    ])
    res.json({
      products: items,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  } catch (error) { next(error) }
})

router.get('/products/:slug', async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, isActive: true, isDeleted: { $ne: true } }).select('-costPrice -imageAssets -sku -colorVariants.inventory.sku').populate('category', 'name slug').lean()
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json(product)
  } catch (error) { next(error) }
})

router.get('/admin/products', protect, admin, async (req, res, next) => {
  try {
    const filter = { isDeleted: { $ne: true } }
    const search = String(req.query.search || '').trim().slice(0, 100)
    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i')
      filter.$or = [{ name: expression }, { sku: expression }]
    }
    if (req.query.category && mongoose.isValidObjectId(req.query.category)) filter.category = req.query.category
    if (req.query.status === 'active') filter.isActive = true
    if (req.query.status === 'draft') filter.isActive = false
    if (req.query.stockStatus === 'out') filter.stock = { $lte: 0 }
    if (req.query.stockStatus === 'low') {
      filter.$expr = { $and: [
        { $gt: ['$stock', 0] },
        { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] },
      ] }
    }
    if (req.query.stockStatus === 'in') {
      filter.$expr = { $gt: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] }
    }
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const limit = Math.max(1, Math.min(50, Number.parseInt(req.query.limit, 10) || 12))
    const sortMap = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      priceAsc: { price: 1, _id: 1 },
      priceDesc: { price: -1, _id: 1 },
      nameAsc: { name: 1, _id: 1 },
      nameDesc: { name: -1, _id: 1 },
    }
    const sort = sortMap[req.query.sort] || sortMap.newest
    const [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter).populate('category', 'name slug').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    ])
    res.json({ products, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error) { next(error) }
})

router.get('/admin/products/:id', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } }).populate('category', 'name slug')
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json(product)
  } catch (error) { next(error) }
})

router.get('/admin/dashboard/stats', protect, admin, async (req, res, next) => {
  try {
    const [totalProducts, lowStockProducts, totalOrders, totalCustomers, revenue] = await Promise.all([
      Product.countDocuments({ isDeleted: { $ne: true } }),
      Product.countDocuments({
        isActive: true,
        isDeleted: { $ne: true },
        $expr: { $and: [
          { $gt: ['$stock', 0] },
          { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] },
        ] },
      }),
      Order.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      Order.aggregate([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
    ])
    res.json({ totalProducts, lowStockProducts, totalOrders, totalCustomers, revenue: revenue[0]?.total || 0 })
  } catch (error) { next(error) }
})

router.post('/products', protect, admin, async (req, res, next) => {
  try {
    const payload = adminProductPayload(req.body)
    const validationMessage = validateAdminProduct(payload, req.body.status || (req.body.isActive === false ? 'draft' : 'active'))
    if (validationMessage) return res.status(400).json({ message: validationMessage })
    const category = await Category.findOne({ _id: payload.category, isActive: true }).select('_id')
    if (!category) return res.status(400).json({ message: 'Select an active product category' })
    const product = await Product.create(payload)
    res.status(201).json(product)
  } catch (error) { handleAdminProductError(error, res, next) }
})

router.put('/products/:id', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    const payload = adminProductPayload(req.body)
    const validationMessage = validateAdminProduct(payload, req.body.status || (req.body.isActive === false ? 'draft' : 'active'))
    if (validationMessage) return res.status(400).json({ message: validationMessage })
    const category = await Category.findOne({ _id: payload.category, isActive: true }).select('_id')
    if (!category) return res.status(400).json({ message: 'Select an active product category' })
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, isDeleted: { $ne: true } },
      payload,
      { returnDocument: 'after', runValidators: true },
    )
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json(product)
  } catch (error) { handleAdminProductError(error, res, next) }
})

router.delete('/products/:id', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, isDeleted: { $ne: true } },
      { isActive: false, isDeleted: true },
      { returnDocument: 'after' },
    )
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.status(204).send()
  } catch (error) { next(error) }
})

router.patch('/admin/products/:id/status', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    if (!['active', 'draft'].includes(req.body.status)) return res.status(400).json({ message: 'Product status must be Active or Draft' })
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } })
    if (!product) return res.status(404).json({ message: 'Product not found' })
    if (req.body.status === 'active') {
      if (!product.images.length) return res.status(400).json({ message: 'Add at least one product image before publishing' })
      if (!product.sizes.length || !product.colorVariants.length) return res.status(400).json({ message: 'Select at least one size and one color before publishing' })
      if (product.colorVariants.some((variant) => product.sizes.some((size) => !variant.inventory.some((item) => item.size === size)))) {
        return res.status(400).json({ message: 'Add inventory for every selected size and color combination' })
      }
    }
    product.isActive = req.body.status === 'active'
    await product.save()
    res.json(product)
  } catch (error) { next(error) }
})

router.patch('/admin/products/:id/stock', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    const stock = Number(req.body.stock)
    if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ message: 'Stock must be a non-negative whole number' })
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } })
    if (!product) return res.status(404).json({ message: 'Product not found' })
    if (product.colorVariants.length) {
      const variant = product.colorVariants.find((item) => item.name === req.body.color)
      const inventory = variant?.inventory.find((item) => item.size === req.body.size)
      if (!inventory) return res.status(400).json({ message: 'Select a valid product color and size' })
      inventory.stock = stock
      product.stock = product.colorVariants.reduce((sum, item) => sum + item.inventory.reduce((total, entry) => total + entry.stock, 0), 0)
    } else {
      product.stock = stock
    }
    await product.save()
    res.json(product)
  } catch (error) { next(error) }
})

router.post('/products/:id/images', protect, admin, imageUpload.array('images', 8), async (req, res, next) => {
  try {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return res.status(503).json({ message: 'Cloudinary image storage is not configured' })
    }
    if (!req.files?.length) return res.status(400).json({ message: 'Select at least one product image' })
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } })
    if (!product) return res.status(404).json({ message: 'Product not found' })
    if (product.images.length + req.files.length > 8) return res.status(400).json({ message: 'A product can have up to 8 images' })
    const uploadedAssets = await Promise.all(req.files.map((file) => new Promise((resolve, reject) => {
      const upload = cloudinary.uploader.upload_stream(
        { folder: 'verdel/products', resource_type: 'image', allowed_formats: ['jpg', 'png', 'webp', 'avif'] },
        (error, result) => {
          if (error) return reject(error)
          resolve({ url: result.secure_url, publicId: result.public_id })
        },
      )
      upload.end(file.buffer)
    })))
    product.images.push(...uploadedAssets.map((asset) => asset.url))
    product.imageAssets.push(...uploadedAssets)
    await product.save()
    res.status(201).json({ images: product.images, imageAssets: product.imageAssets, uploaded: uploadedAssets })
  } catch (error) { next(error) }
})

router.post('/orders/quote', optionalProtect, async (req, res, next) => {
  try {
    const redeemSupercoins = req.body.redeemSupercoins ?? false
    if (typeof redeemSupercoins !== 'boolean') return res.status(400).json({ message: 'Supercoin redemption must be selected or cleared' })
    const quote = await getQuote(req.body.items, req.body.couponCode, undefined, req.user?.id, redeemSupercoins)
    res.json({
      items: quote.lines.map(({ stock, variantName, ...item }) => item),
      subtotal: quote.subtotal,
      discount: quote.discount,
      shippingCharge: quote.shippingCharge,
      total: quote.total,
      couponCode: quote.couponCode,
      couponCodes: quote.couponCodes,
      supercoinsAvailable: quote.supercoinsAvailable,
      supercoinsRedeemed: quote.supercoinsRedeemed,
      supercoinDiscount: quote.supercoinDiscount,
      supercoinsEarned: quote.supercoinsEarned,
      membershipActive: quote.membershipActive,
      membershipExpiresAt: quote.membershipExpiresAt,
    })
  } catch (error) { next(error) }
})

router.post('/orders', optionalProtect, async (req, res, next) => {
  try {
    const { buyer, shippingAddress, paymentMethod, couponCode, couponCodes } = req.body
    if (!['razorpay', 'whatsapp', 'cod'].includes(paymentMethod)) return res.status(400).json({ message: 'Select a supported payment method' })
    const redeemSupercoins = req.body.redeemSupercoins ?? false
    if (typeof redeemSupercoins !== 'boolean') return res.status(400).json({ message: 'Supercoin redemption must be selected or cleared' })
    validateBuyer(buyer, shippingAddress)
    if (buyer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email)) return res.status(400).json({ message: 'Enter a valid email address' })
    if (paymentMethod === 'cod' && !buyer.email) return res.status(400).json({ message: 'Enter an email address for your order confirmation' })
    const idempotencyKey = String(req.get('Idempotency-Key') || '').slice(0, 100)
    if (idempotencyKey) {
      const existing = await Order.findOne({ idempotencyKey })
      if (existing?.paymentStatus === 'paid') return res.status(200).json({ type: 'paid', order: existing, duplicate: true })
      if (existing?.paymentMethod === 'cod') {
        return res.status(200).json({ ...await confirmCodOrder(existing), duplicate: true })
      }
      if (existing?.paymentMethod === 'whatsapp') {
        return res.status(200).json({ type: 'whatsapp_enquiry', order: existing, whatsappUrl: whatsappOrderUrl(existing), duplicate: true })
      }
      if (existing?.razorpayOrderId && process.env.RAZORPAY_KEY_ID) {
        return res.status(200).json({
          type: 'razorpay_order',
          order: {
            id: existing._id,
            orderNumber: existing.orderNumber,
            status: existing.status,
            total: existing.total,
            supercoinsRedeemed: existing.supercoinsRedeemed,
            supercoinDiscount: existing.supercoinDiscount,
          },
          razorpay: { orderId: existing.razorpayOrderId, amount: Math.round(existing.total * 100), currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID },
          duplicate: true,
        })
      }
    }
    const serviceability = await checkServiceability(String(shippingAddress.pinCode))
    if (!serviceability.serviceable) return res.status(422).json({ message: 'Delivery is not currently available for this PIN code' })
    const quote = await getQuote(req.body.items, couponCodes || couponCode, undefined, req.user?.id, redeemSupercoins)
    const orderNumber = `VR-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
    const orderData = {
      orderNumber,
      idempotencyKey: idempotencyKey || undefined,
      user: req.user?.id,
      buyer: { name: buyer.name.trim(), mobile: buyer.mobile.replace(/\s+/g, ''), email: buyer.email?.trim().toLowerCase() },
      items: quote.lines.map(({ product, name, price, quantity, size, color }) => ({ product, name, price, quantity, size, color })),
      shippingAddress: { ...shippingAddress, fullName: buyer.name.trim(), mobile: buyer.mobile.replace(/\s+/g, '') },
      subtotal: quote.subtotal,
      discount: quote.discount,
      shippingCharge: quote.shippingCharge,
      total: quote.total,
      couponCode: quote.couponCode,
      couponCodes: quote.couponCodes,
      supercoinsRedeemed: quote.supercoinsRedeemed,
      supercoinDiscount: quote.supercoinDiscount,
      supercoinsEarned: req.user?.id ? quote.supercoinsEarned : 0,
      membershipFreeShipping: quote.membershipActive,
      paymentMethod,
    }

    if (paymentMethod === 'whatsapp') {
      if (redeemSupercoins) return res.status(400).json({ message: 'Supercoins can only be used with COD or prepaid orders' })
      if (!process.env.WHATSAPP_BUSINESS_NUMBER) return res.status(503).json({ message: 'WhatsApp ordering is not configured yet' })
      orderData.status = 'pending_confirmation'
      const order = await Order.create(orderData)
      return res.status(201).json({
        type: 'whatsapp_enquiry',
        order,
        whatsappUrl: whatsappOrderUrl(order),
      })
    }

    if (paymentMethod === 'cod') {
      orderData.status = 'placed'
      const session = await mongoose.startSession()
      let order
      try {
        await session.withTransaction(async () => {
          const [createdOrder] = await Order.create([orderData], { session })
          await redeemSupercoinsForOrder(createdOrder, session)
          await reserveOrderInventory(createdOrder, session)
          order = createdOrder
        })
      } finally {
        await session.endSession()
      }
      return res.status(201).json(await confirmCodOrder(order))
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ message: 'Online payment is not configured yet' })
    }
    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
    const gatewayOrder = await razorpay.orders.create({
      amount: Math.round(quote.total * 100),
      currency: 'INR',
      receipt: orderNumber,
      notes: { orderNumber },
    })
    orderData.razorpayOrderId = gatewayOrder.id
    orderData.status = 'pending_payment'
    const session = await mongoose.startSession()
    let order
    try {
      await session.withTransaction(async () => {
        const [createdOrder] = await Order.create([orderData], { session })
        await redeemSupercoinsForOrder(createdOrder, session)
        order = createdOrder
      })
    } finally {
      await session.endSession()
    }
    res.status(201).json({
      type: 'razorpay_order',
      order: {
        id: order._id,
        orderNumber,
        status: order.status,
        total: order.total,
        supercoinsRedeemed: order.supercoinsRedeemed,
        supercoinDiscount: order.supercoinDiscount,
      },
      razorpay: { orderId: gatewayOrder.id, amount: gatewayOrder.amount, currency: gatewayOrder.currency, keyId: process.env.RAZORPAY_KEY_ID },
    })
  } catch (error) { next(error) }
})

router.post('/payments/verify', async (req, res, next) => {
  const { razorpay_order_id: gatewayId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body
  if (!gatewayId || !paymentId || !signature || !process.env.RAZORPAY_KEY_SECRET) {
    return res.status(400).json({ message: 'Payment verification details are incomplete' })
  }
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${gatewayId}|${paymentId}`).digest('hex')
  const receivedBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)
  if (receivedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)) {
    return res.status(400).json({ message: 'Payment verification failed' })
  }
  const session = await mongoose.startSession()
  let newlyConfirmed = false
  try {
    let order
    await session.withTransaction(async () => {
      order = await Order.findOne({ razorpayOrderId: gatewayId }).session(session)
      if (!order) {
        const error = new Error('Order not found for this payment')
        error.status = 404
        throw error
      }
      if (order.status === 'cancelled') throw httpError('This order was cancelled before payment confirmation.', 409)
      if (order.paymentStatus === 'paid') return
      await reserveOrderInventory(order, session)
      order.paymentStatus = 'paid'
      order.status = 'placed'
      order.razorpayPaymentId = paymentId
      await awardSupercoinsForOrder(order, session)
      await order.save({ session })
      newlyConfirmed = true
    })
    const [notifications] = await Promise.all([
      alertMerchantOfOrder(order),
      newlyConfirmed ? sendTrackingNotifications(order, null, 'order_confirmed') : Promise.resolve(null),
    ])
    res.json({ verified: true, order, notifications })
  } catch (error) { next(error) } finally {
    await session.endSession()
  }
})

router.post('/payments/cancel', protect, async (req, res, next) => {
  const { orderId } = req.body
  if (!mongoose.isValidObjectId(orderId)) return res.status(400).json({ message: 'Invalid order id.' })
  const session = await mongoose.startSession()
  try {
    let order
    await session.withTransaction(async () => {
      order = await Order.findOne({ _id: orderId, user: req.user.id, paymentMethod: 'razorpay' }).session(session)
      if (!order) throw httpError('Order not found.', 404)
      if (order.paymentStatus === 'paid') throw httpError('A paid order cannot be cancelled from checkout.', 409)
      if (order.status === 'cancelled') return
      order.status = 'cancelled'
      await refundSupercoinsForOrder(order, session)
      await order.save({ session })
    })
    res.json({ cancelled: true, supercoinsReturned: order.supercoinsRefundedAt ? order.supercoinsRedeemed : 0 })
  } catch (error) { next(error) } finally {
    await session.endSession()
  }
})

router.get('/orders/my', protect, async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user.id }).sort({ createdAt: -1 }).lean()
    const shipmentOrders = await Shipment.distinct('order', { order: { $in: orders.map((order) => order._id) } })
    const shipmentOrderIds = new Set(shipmentOrders.map(String))
    res.json(orders.map((order) => ({ ...order, hasShipment: shipmentOrderIds.has(String(order._id)) })))
  } catch (error) { next(error) }
})

router.get('/admin/orders', protect, admin, async (req, res, next) => {
  try { res.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 })) } catch (error) { next(error) }
})

router.get('/admin/orders/manage', protect, admin, async (req, res, next) => {
  try {
    const requestedPage = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12))
    const search = String(req.query.search || '').trim().slice(0, 100)
    const filter = {}
    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i')
      filter.$or = [
        { orderNumber: expression },
        { 'buyer.name': expression },
        { 'buyer.email': expression },
        { 'buyer.mobile': expression },
      ]
    }
    if (req.query.status) {
      if (!orderStatuses.includes(req.query.status)) return res.status(400).json({ message: 'Select a valid order status.' })
      filter.status = req.query.status
    }
    if (req.query.paymentStatus) {
      if (!paymentStatuses.includes(req.query.paymentStatus)) return res.status(400).json({ message: 'Select a valid payment status.' })
      filter.paymentStatus = req.query.paymentStatus
    }

    const total = await Order.countDocuments(filter)
    const pages = Math.ceil(total / limit)
    const page = Math.min(requestedPage, Math.max(1, pages))
    const orders = await Order.find(filter)
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
    res.json({ orders, pagination: { page, limit, total, pages } })
  } catch (error) { next(error) }
})

router.patch('/admin/orders/:id/status', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order id.' })
    if (!orderStatuses.includes(req.body?.status)) return res.status(400).json({ message: 'Select a valid order status.' })
    const session = await mongoose.startSession()
    let order
    let newlyConfirmed = false
    try {
      await session.withTransaction(async () => {
        order = await Order.findById(req.params.id).session(session)
        if (!order) throw httpError('Order not found', 404)
        newlyConfirmed = order.status === 'pending_confirmation' && ['placed', 'processing'].includes(req.body.status)
        if (req.body.status === 'cancelled' && order.paymentStatus === 'pending') {
          await refundSupercoinsForOrder(order, session)
        }
        if (req.body.status === 'delivered' && order.status !== 'delivered') {
          order.deliveredAt = new Date()
        }
        order.status = req.body.status
        if (order.paymentMethod === 'cod' && req.body.status === 'delivered') {
          order.paymentStatus = 'paid'
          await awardSupercoinsForOrder(order, session)
        }
        await order.save({ session })
        if (req.body.status === 'delivered' && order.paymentStatus === 'paid' && order.user) {
          const user = await User.findById(order.user).select('membershipExpiresAt membershipQualifyingUnits').session(session)
          if (user) await refreshMembership(user, session)
        }
      })
    } finally {
      await session.endSession()
    }
    if (newlyConfirmed) await sendTrackingNotifications(order, null, 'order_confirmed')
    res.json(order)
  } catch (error) { next(error) }
})

router.get('/wishlist', protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).populate({ path: 'wishlist', select: '-costPrice -imageAssets -sku -colorVariants.inventory.sku' }).select('wishlist')
    res.json(user?.wishlist || [])
  } catch (error) { next(error) }
})

router.put('/wishlist/:productId', protect, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.productId)) return res.status(400).json({ message: 'Invalid product id' })
    const product = await Product.findOne({ _id: req.params.productId, isActive: true })
    if (!product) return res.status(404).json({ message: 'Product not found' })
    const user = await User.findByIdAndUpdate(req.user.id, { $addToSet: { wishlist: product._id } }, { returnDocument: 'after' }).populate({ path: 'wishlist', select: '-costPrice -imageAssets -sku -colorVariants.inventory.sku' })
    res.json(user.wishlist)
  } catch (error) { next(error) }
})

router.delete('/wishlist/:productId', protect, async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(req.user.id, { $pull: { wishlist: req.params.productId } }, { returnDocument: 'after' }).populate('wishlist')
    if (!user) return res.status(404).json({ message: 'User not found' })
    res.json(user.wishlist)
  } catch (error) { next(error) }
})

router.get('/cart', protect, async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ user: req.user.id }).populate({ path: 'items.product', select: '-costPrice -imageAssets -sku -colorVariants.inventory.sku' })
    res.json(cart?.items || [])
  } catch (error) { next(error) }
})

router.put('/cart', protect, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body.items)) return res.status(400).json({ message: 'Cart items must be an array' })
    if (req.body.items.length === 0) {
      const emptyCart = await Cart.findOneAndUpdate({ user: req.user.id }, { user: req.user.id, items: [] }, { upsert: true, returnDocument: 'after' })
      return res.json(emptyCart.items)
    }
    const lines = await priceCart(req.body.items, null)
    const items = lines.map((item) => ({ product: item.product, size: item.size, color: item.color, quantity: item.quantity }))
    const cart = await Cart.findOneAndUpdate({ user: req.user.id }, { user: req.user.id, items }, { upsert: true, returnDocument: 'after', runValidators: true })
      .populate({ path: 'items.product', select: '-costPrice -imageAssets -sku -colorVariants.inventory.sku' })
    res.json(cart.items)
  } catch (error) { next(error) }
})

router.get('/products/:slug/reviews', async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, isActive: true }).select('_id')
    if (!product) return res.status(404).json({ message: 'Product not found' })
    const [reviews, summary] = await Promise.all([
      Review.find({ product: product._id, status: 'published' }).populate('user', 'name').sort({ createdAt: -1 }).limit(50),
      Review.aggregate([
        { $match: { product: product._id, status: 'published' } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
    ])
    res.json({ reviews, averageRating: summary[0]?.average || 0, total: summary[0]?.count || 0 })
  } catch (error) { next(error) }
})

router.post('/products/:slug/reviews', protect, async (req, res, next) => {
  try {
    const rating = Number(req.body.rating)
    const body = String(req.body.body || '').trim()
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || body.length < 10 || body.length > 1200) {
      return res.status(400).json({ message: 'Choose a rating and write a review between 10 and 1200 characters' })
    }
    const product = await Product.findOne({ slug: req.params.slug, isActive: true })
    if (!product) return res.status(404).json({ message: 'Product not found' })
    const order = await Order.findOne({
      user: req.user.id,
      status: 'delivered',
      'items.product': product._id,
    }).select('_id')
    if (!order) return res.status(403).json({ message: 'A delivered order containing this product is required to review it' })
    const review = await Review.create({ product: product._id, user: req.user.id, order: order._id, rating, body })
    res.status(201).json({ review, message: 'Review submitted for moderation' })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'You have already reviewed this purchase' })
    next(error)
  }
})

router.get('/admin/reviews', protect, admin, async (req, res, next) => {
  try {
    const reviews = await Review.find({ status: 'pending' }).populate('product', 'name slug').populate('user', 'name email').sort({ createdAt: 1 })
    res.json(reviews)
  } catch (error) { next(error) }
})

router.patch('/admin/reviews/:id', protect, admin, async (req, res, next) => {
  try {
    if (!['published', 'rejected'].includes(req.body.status)) return res.status(400).json({ message: 'Review status must be published or rejected' })
    const review = await Review.findByIdAndUpdate(req.params.id, { status: req.body.status }, { returnDocument: 'after', runValidators: true })
    if (!review) return res.status(404).json({ message: 'Review not found' })
    res.json(review)
  } catch (error) { next(error) }
})

router.post('/newsletter', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email address' })
    try {
      await Newsletter.create({ email })
      res.status(201).json({ subscribed: true, message: 'Thanks for subscribing.' })
    } catch (error) {
      if (error.code !== 11000) throw error
      const existing = await Newsletter.findOne({ email })
      if (!existing.active) await Newsletter.updateOne({ _id: existing._id }, { active: true })
      res.status(200).json({ subscribed: true, alreadySubscribed: true, message: 'This email is already subscribed.' })
    }
  } catch (error) { next(error) }
})

router.post('/contact', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim()
    const email = String(req.body.email || '').trim().toLowerCase()
    const message = String(req.body.message || '').trim()
    if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10 || message.length > 3000) {
      return res.status(400).json({ message: 'Provide your name, a valid email address, and a message between 10 and 3000 characters' })
    }
    await ContactMessage.create({ name, email, message })
    res.status(201).json({ received: true, message: 'Your message has been received.' })
  } catch (error) { next(error) }
})

router.get('/admin/contact-messages', protect, admin, async (req, res, next) => {
  try {
    const messages = await ContactMessage.find().sort({ createdAt: -1 }).limit(100)
    res.json(messages)
  } catch (error) { next(error) }
})

router.get('/admin/customers', protect, admin, async (req, res, next) => {
  try {
    const requestedPage = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12))
    const search = String(req.query.search || '').trim().slice(0, 100)
    const filter = { role: 'customer' }
    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i')
      filter.$or = [{ name: expression }, { email: expression }]
    }

    const total = await User.countDocuments(filter)
    const pages = Math.ceil(total / limit)
    const page = Math.min(requestedPage, Math.max(1, pages))
    const customers = await User.find(filter)
      .select('name email createdAt')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
    const summaries = customers.length
      ? await Order.aggregate([
        { $match: { user: { $in: customers.map((customer) => customer._id) } } },
        { $group: {
          _id: '$user',
          orderCount: { $sum: 1 },
          paidOrderCount: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] } },
          totalSpent: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, { $ifNull: ['$total', 0] }, 0] } },
        } },
      ])
      : []
    const summaryByCustomer = new Map(summaries.map((summary) => [String(summary._id), summary]))

    res.json({
      customers: customers.map((customer) => {
        const summary = summaryByCustomer.get(String(customer._id))
        return {
          ...customer,
          orderCount: summary?.orderCount || 0,
          paidOrderCount: summary?.paidOrderCount || 0,
          totalSpent: summary?.totalSpent || 0,
        }
      }),
      pagination: { page, limit, total, pages },
    })
  } catch (error) { next(error) }
})

router.get('/coupons/available', optionalProtect, async (req, res, next) => {
  try {
    let coupons = await Coupon.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    }).select('code type value minimumAmount firstOrderOnly stackableWithFirstOrder').sort({ minimumAmount: 1, code: 1 }).lean()
    if (req.user?.id && await hasPreviousQualifyingOrder(req.user.id)) {
      coupons = coupons.filter((coupon) => !coupon.firstOrderOnly)
    }
    res.json(coupons)
  } catch (error) { next(error) }
})

router.get('/coupons', protect, admin, async (req, res, next) => {
  try { res.json(await Coupon.find().sort({ createdAt: -1 })) } catch (error) { next(error) }
})

router.post('/coupons', protect, admin, async (req, res, next) => {
  try {
    const coupon = await Coupon.create(couponPayload(req.body))
    res.status(201).json(coupon)
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A coupon with this code already exists.' })
    next(error)
  }
})

router.put('/coupons/:id', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid coupon id.' })
    const coupon = await Coupon.findByIdAndUpdate(
      req.params.id,
      couponPayload(req.body),
      { returnDocument: 'after', runValidators: true },
    )
    if (!coupon) return res.status(404).json({ message: 'Coupon not found.' })
    res.json(coupon)
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A coupon with this code already exists.' })
    next(error)
  }
})

router.delete('/coupons/:id', protect, admin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid coupon id.' })
    const coupon = await Coupon.findByIdAndDelete(req.params.id)
    if (!coupon) return res.status(404).json({ message: 'Coupon not found.' })
    res.json({ deleted: true })
  } catch (error) { next(error) }
})

module.exports = router
