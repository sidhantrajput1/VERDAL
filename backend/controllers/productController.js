const mongoose = require('mongoose')
const cloudinary = require('../config/cloudinary')
const { Product, Category, Order, User } = require('../models')
const {
  adminProductPayload,
  validateAdminProduct,
  validateCategory,
  listAdminProducts,
} = require('../services/productService')

function duplicateProductError(error, res, next) {
  if (error.code === 11000) {
    const message = error.keyPattern?.sku ? 'A product with this SKU already exists' : 'A product with this slug already exists'
    return res.status(409).json({ message })
  }
  return next(error)
}

exports.listPublicProducts = async (req, res, next) => {
  try {
    const filter = { isActive: true, isDeleted: { $ne: true } }
    const categoryValue = String(req.query.category || '')
    if (categoryValue && categoryValue !== 'All') {
      const category = await Category.findOne({
        $or: [{ slug: categoryValue.toLowerCase() }, { name: new RegExp(categoryValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }],
        isActive: true,
      }).select('_id')
      if (!category) return res.json({ products: [], pagination: { page: 1, limit: 12, total: 0, pages: 0 } })
      filter.category = category._id
    }
    if (req.query.search) filter.$text = { $search: String(req.query.search).slice(0, 100) }
    if (req.query.drop) filter.drop = String(req.query.drop).slice(0, 30)
    if (req.query.size) filter.sizes = { $in: String(req.query.size).split(',').slice(0, 10) }
    if (req.query.color) filter.colors = { $in: String(req.query.color).split(',').slice(0, 10) }
    if (req.query.audience && ['men', 'women', 'unisex'].includes(String(req.query.audience))) filter.gender = String(req.query.audience)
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
      oldest: { createdAt: 1 },
      'price-asc': { price: 1, _id: 1 },
      'price-desc': { price: -1, _id: 1 },
      featured: { isFeatured: -1, createdAt: -1 },
    }
    const [total, items] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter).select('-costPrice -imageAssets').populate('category', 'name slug').sort(sortMap[req.query.sort] || sortMap.newest).skip((page - 1) * limit).limit(limit).lean(),
    ])
    res.json({ products: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error) { next(error) }
}

exports.getPublicProduct = async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, isActive: true, isDeleted: { $ne: true } })
      .select('-costPrice -imageAssets')
      .populate('category', 'name slug')
      .lean()
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json(product)
  } catch (error) { next(error) }
}

exports.listAdminProducts = async (req, res, next) => {
  try { res.json(await listAdminProducts(req.query)) } catch (error) { next(error) }
}

exports.getAdminProduct = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } }).populate('category', 'name slug')
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json(product)
  } catch (error) { next(error) }
}

exports.createProduct = async (req, res, next) => {
  try {
    const payload = adminProductPayload(req.body)
    const status = req.body.status || (req.body.isActive === false ? 'draft' : 'active')
    const validationMessage = validateAdminProduct(payload, status)
    if (validationMessage) return res.status(400).json({ message: validationMessage })
    if (!await validateCategory(payload.category)) return res.status(400).json({ message: 'Select an active product category' })
    res.status(201).json(await Product.create(payload))
  } catch (error) { duplicateProductError(error, res, next) }
}

exports.updateProduct = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product id' })
    const payload = adminProductPayload(req.body)
    const status = req.body.status || (req.body.isActive === false ? 'draft' : 'active')
    const validationMessage = validateAdminProduct(payload, status)
    if (validationMessage) return res.status(400).json({ message: validationMessage })
    if (!await validateCategory(payload.category)) return res.status(400).json({ message: 'Select an active product category' })
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, isDeleted: { $ne: true } },
      payload,
      { returnDocument: 'after', runValidators: true },
    )
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json(product)
  } catch (error) { duplicateProductError(error, res, next) }
}

exports.deleteProduct = async (req, res, next) => {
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
}

exports.updateStatus = async (req, res, next) => {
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
}

exports.updateStock = async (req, res, next) => {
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
}

exports.uploadImages = async (req, res, next) => {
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
        (error, result) => error ? reject(error) : resolve({ url: result.secure_url, publicId: result.public_id }),
      )
      upload.end(file.buffer)
    })))
    product.images.push(...uploadedAssets.map((asset) => asset.url))
    product.imageAssets.push(...uploadedAssets)
    await product.save()
    res.status(201).json({ images: product.images, imageAssets: product.imageAssets, uploaded: uploadedAssets })
  } catch (error) {
    if (error.http_code) {
      console.error('Cloudinary product image upload failed:', error.message)
      return res.status(502).json({ message: 'Cloudinary rejected the image upload. Check the cloud name, API key, and API secret in backend/.env.' })
    }
    next(error)
  }
}

exports.dashboardStats = async (req, res, next) => {
  try {
    const [totalProducts, lowStockProducts, totalOrders, totalCustomers, revenue] = await Promise.all([
      Product.countDocuments({ isDeleted: { $ne: true } }),
      Product.countDocuments({
        isActive: true,
        isDeleted: { $ne: true },
        $expr: { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] }] },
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
}
