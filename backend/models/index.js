const mongoose = require('mongoose')

const addressSchema = new mongoose.Schema({
  label: String,
  fullName: { type: String, required: true },
  mobile: { type: String, required: true },
  address: { type: String, required: true },
  locality: String,
  city: { type: String, required: true },
  state: { type: String, required: true },
  pinCode: { type: String, required: true },
  landmark: String,
  alternatePhone: String,
  location: {
    lat: Number,
    lng: Number,
  },
}, { _id: true })

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  firstName: { type: String, trim: true, maxlength: 60 },
  lastName: { type: String, trim: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  mobile: { type: String, trim: true },
  gender: { type: String, enum: ['male', 'female', 'other', 'prefer_not_to_say'], default: undefined },
  supercoinBalance: { type: Number, min: 0, default: 0 },
  membershipExpiresAt: Date,
  membershipQualifyingUnits: { type: Number, min: 0, default: 0 },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  addresses: [addressSchema],
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  notificationAllowed: { type: Boolean, default: false },
  notificationConsentAt: Date,
}, { timestamps: true })

const sizeInventorySchema = new mongoose.Schema({
  size: { type: String, required: true },
  stock: { type: Number, min: 0, default: 0 },
  sku: { type: String, trim: true, uppercase: true },
}, { _id: false })

const colorVariantSchema = new mongoose.Schema({
  name: { type: String, required: true },
  swatch: String,
  images: [String],
  inventory: [sizeInventorySchema],
}, { _id: false })

const measurementSchema = new mongoose.Schema({
  chest: [Number],
  length: [Number],
  shoulder: [Number],
  sleeve: [Number],
}, { _id: false })

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  sku: { type: String, trim: true, uppercase: true },
  shortDescription: { type: String, trim: true, maxlength: 300 },
  description: String,
  price: { type: Number, required: true, min: 0 },
  originalPrice: { type: Number, min: 0 },
  costPrice: { type: Number, min: 0 },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
  gender: { type: String, enum: ['men', 'women', 'unisex'], default: 'unisex' },
  fitType: String,
  images: [String],
  imageAssets: [{
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  }],
  sizes: [{ type: String }],
  colors: [{ type: String }],
  colorVariants: [colorVariantSchema],
  measurements: measurementSchema,
  fabricComposition: String,
  fabricGsm: Number,
  fabricType: String,
  fitDescription: String,
  modelInfo: String,
  careInstructions: [String],
  tags: [String],
  isFeatured: { type: Boolean, default: false },
  isNewArrival: { type: Boolean, default: false },
  lowStockThreshold: { type: Number, min: 0, default: 5 },
  stock: { type: Number, default: 0, min: 0 },
  badge: String,
  drop: String,
  isDemo: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  isDeleted: { type: Boolean, default: false },
}, { timestamps: true })
productSchema.index({ sku: 1 }, { unique: true, sparse: true })
productSchema.index({ category: 1, price: 1, createdAt: -1 })
productSchema.index({ name: 'text', description: 'text' })

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  idempotencyKey: { type: String, unique: true, sparse: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  buyer: {
    name: { type: String, required: true },
    mobile: { type: String, required: true },
    email: String,
  },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: String,
    price: Number,
    quantity: { type: Number, required: true, min: 1 },
    size: String,
    color: String,
  }],
  shippingAddress: addressSchema,
  subtotal: Number,
  shippingCharge: Number,
  discount: { type: Number, default: 0 },
  total: Number,
  couponCode: String,
  couponCodes: [String],
  supercoinsRedeemed: { type: Number, min: 0, default: 0 },
  supercoinDiscount: { type: Number, min: 0, default: 0 },
  supercoinsEarned: { type: Number, min: 0, default: 0 },
  supercoinsAwardedAt: Date,
  supercoinsRefundedAt: Date,
  deliveredAt: Date,
  membershipFreeShipping: { type: Boolean, default: false },
  paymentMethod: { type: String, enum: ['razorpay', 'whatsapp', 'cod'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  status: { type: String, enum: ['pending_payment', 'pending_confirmation', 'placed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'], default: 'pending_payment' },
  statusHistory: [{
    status: { type: String, enum: ['pending_payment', 'pending_confirmation', 'placed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'], required: true },
    occurredAt: { type: Date, required: true },
  }],
  codNotifications: {
    emailSentAt: Date,
    smsSentAt: Date,
  },
  merchantNotifications: {
    emailSentAt: Date,
    smsSentAt: Date,
  },
  razorpayOrderId: String,
  razorpayPaymentId: String,
}, { timestamps: true })
orderSchema.pre('save', function recordOrderStatus() {
  if (!this.isNew && !this.isModified('status')) return
  const lastStatus = this.statusHistory?.[this.statusHistory.length - 1]?.status
  if (lastStatus !== this.status) this.statusHistory.push({ status: this.status, occurredAt: new Date() })
})
orderSchema.index({ user: 1, status: 1, paymentStatus: 1, deliveredAt: 1, createdAt: 1 })

const shipmentAddressSchema = new mongoose.Schema({
  name: String,
  phone: String,
  email: String,
  address: String,
  address2: String,
  city: String,
  state: String,
  country: { type: String, default: 'India' },
  pinCode: String,
}, { _id: false })

const shipmentSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  shiprocketOrderId: Number,
  shipmentId: { type: Number, unique: true, sparse: true },
  awbCode: String,
  courierName: String,
  courierId: String,
  pickupAddress: String,
  deliveryAddress: { type: shipmentAddressSchema, required: true },
  packageWeight: { type: Number, required: true, min: 0.01 },
  packageLength: { type: Number, required: true, min: 0.5 },
  packageBreadth: { type: Number, required: true, min: 0.5 },
  packageHeight: { type: Number, required: true, min: 0.5 },
  shippingCharges: { type: Number, min: 0, default: 0 },
  labelUrl: String,
  manifestUrl: String,
  trackingUrl: String,
  shiprocketCreatedAt: Date,
  awbAssignedAt: Date,
  pickupScheduledAt: Date,
  estimatedDeliveryAt: Date,
  lastTrackingAt: Date,
  lastTrackingEventAt: Date,
  currentTrackingStatus: String,
  trackingNotificationMilestones: [String],
  shipmentStatus: {
    type: String,
    enum: ['creating', 'creation_failed', 'creation_uncertain', 'created', 'awb_assigned', 'pickup_scheduled', 'manifest_ready', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'],
    default: 'creating',
  },
  trackingEvents: [{
    eventId: String,
    status: String,
    activity: String,
    location: String,
    occurredAt: Date,
  }],
  lastError: String,
}, { timestamps: true })
shipmentSchema.index({ shipmentStatus: 1, createdAt: -1 })
shipmentSchema.index({ awbCode: 1 }, { sparse: true })

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  image: String,
  sortOrder: { type: Number, default: 0 },
  isFeatured: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
}, { timestamps: true })
const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true },
  type: { type: String, enum: ['percentage', 'fixed'], required: true },
  value: { type: Number, required: true, min: 0 },
  minimumAmount: { type: Number, default: 0 },
  firstOrderOnly: { type: Boolean, default: false },
  stackableWithFirstOrder: { type: Boolean, default: false },
  expiresAt: Date,
  isActive: { type: Boolean, default: true },
}, { timestamps: true })

const reviewSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  body: { type: String, required: true, trim: true, maxlength: 1200 },
  status: { type: String, enum: ['pending', 'published', 'rejected'], default: 'pending' },
}, { timestamps: true })
reviewSchema.index({ product: 1, user: 1, order: 1 }, { unique: true })

const cartSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    size: String,
    color: String,
    quantity: { type: Number, min: 1, required: true },
  }],
}, { timestamps: true })

const newsletterSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  active: { type: Boolean, default: true },
}, { timestamps: true })

const contactMessageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true },
  message: { type: String, required: true, trim: true, maxlength: 3000 },
  status: { type: String, enum: ['new', 'processed'], default: 'new' },
}, { timestamps: true })

module.exports = {
  User: mongoose.model('User', userSchema),
  Product: mongoose.model('Product', productSchema),
  Order: mongoose.model('Order', orderSchema),
  Shipment: mongoose.model('Shipment', shipmentSchema),
  Category: mongoose.model('Category', categorySchema),
  Coupon: mongoose.model('Coupon', couponSchema),
  Review: mongoose.model('Review', reviewSchema),
  Cart: mongoose.model('Cart', cartSchema),
  Newsletter: mongoose.model('Newsletter', newsletterSchema),
  ContactMessage: mongoose.model('ContactMessage', contactMessageSchema),
}
