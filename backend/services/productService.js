const mongoose = require('mongoose')
const { Product, Category } = require('../models')

const slugify = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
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
  const sizes = Array.isArray(body.sizes) ? [...new Set(body.sizes.map((size) => String(size).trim()).filter(Boolean))] : []
  const regularPrice = Number(body.regularPrice ?? body.originalPrice ?? body.price)
  const salePrice = body.salePrice == null || body.salePrice === '' ? regularPrice : Number(body.salePrice)
  const status = body.status || (body.isActive === false ? 'draft' : 'active')
  const stock = colorVariants.length
    ? colorVariants.reduce((sum, variant) => sum + variant.inventory.reduce((total, item) => total + (Number.isFinite(item.stock) ? item.stock : 0), 0), 0)
    : Number(body.stock ?? 0)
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
      ? body.careInstructions.map((item) => String(item).trim()).filter(Boolean)
      : String(body.careInstructions || '').split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
    tags: Array.isArray(body.tags)
      ? body.tags.map((item) => String(item).trim()).filter(Boolean)
      : String(body.tags || '').split(',').map((item) => item.trim()).filter(Boolean),
    isFeatured: Boolean(body.isFeatured),
    isNewArrival: Boolean(body.isNewArrival),
    isActive: status === 'active',
    isDemo: false,
  }
}

function validateAdminProduct(product, status) {
  if (!product.name) return 'Product name is required'
  if (!product.sku) return 'SKU is required'
  if (!['active', 'draft'].includes(status)) return 'Product status must be Active or Draft'
  if (!mongoose.isValidObjectId(product.category)) return 'Select a valid product category'
  if (!Number.isFinite(product.price) || product.price <= 0) return 'Price must be greater than zero'
  if (!Number.isFinite(product.originalPrice) || product.originalPrice <= 0) return 'Regular price must be greater than zero'
  if (product.price > product.originalPrice) return 'Sale price cannot exceed regular price'
  if (!Number.isFinite(product.stock) || product.stock < 0) return 'Stock quantity cannot be negative'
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

async function validateCategory(categoryId) {
  return Category.findOne({ _id: categoryId, isActive: true }).select('_id')
}

async function listAdminProducts(query) {
  const filter = { isDeleted: { $ne: true } }
  const search = String(query.search || '').trim().slice(0, 100)
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ name: expression }, { sku: expression }]
  }
  if (query.category && mongoose.isValidObjectId(query.category)) filter.category = query.category
  if (query.status === 'active') filter.isActive = true
  if (query.status === 'draft') filter.isActive = false
  if (query.stockStatus === 'out') filter.stock = { $lte: 0 }
  if (query.stockStatus === 'low') filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] }] }
  if (query.stockStatus === 'in') filter.$expr = { $gt: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] }
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.max(1, Math.min(50, Number.parseInt(query.limit, 10) || 12))
  const sortMap = {
    newest: { createdAt: -1 }, oldest: { createdAt: 1 },
    priceAsc: { price: 1, _id: 1 }, priceDesc: { price: -1, _id: 1 },
    nameAsc: { name: 1, _id: 1 }, nameDesc: { name: -1, _id: 1 },
  }
  const sort = sortMap[query.sort] || sortMap.newest
  const [total, products] = await Promise.all([
    Product.countDocuments(filter),
    Product.find(filter).populate('category', 'name slug').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
  ])
  return { products, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
}

module.exports = { adminProductPayload, validateAdminProduct, validateCategory, listAdminProducts, slugify }
