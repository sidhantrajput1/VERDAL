require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const mongoose = require('mongoose')
const { Product, Category } = require('../models')
const categories = require('../data/categories')

const inventory = [
  {
    name: 'Essential Oversized Tee', slug: 'essential-oversized-tee', category: 't-shirts', gender: 'unisex',
    fitType: 'Oversized', price: 599, badge: 'Bestseller', drop: '001',
    description: 'A clean everyday tee with an easy oversized silhouette.',
    images: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1503341504253-dff4815485f1?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Forest Green', swatch: '#1b3b2b' }, { name: 'Off-White', swatch: '#faf9f6' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: 'Classic Everyday Tee', slug: 'classic-everyday-tee', category: 't-shirts', gender: 'unisex',
    fitType: 'Regular', price: 449, badge: 'New Arrival', drop: '001',
    description: 'A versatile regular-fit tee made for repeat wear.',
    images: ['https://images.unsplash.com/photo-1583743814966-8936f37f4ec0?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1562157873-818bc0726f68?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Black', swatch: '#171717' }, { name: 'Off-White', swatch: '#faf9f6' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: 'Forest Green Essential Tee', slug: 'forest-green-essential-tee', category: 't-shirts', gender: 'men',
    fitType: 'Relaxed', price: 549, drop: '001',
    description: 'A relaxed silhouette in a considered forest-green tone.',
    images: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Forest Green', swatch: '#1b3b2b' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: 'Premium Cotton Shirt', slug: 'premium-cotton-shirt', category: 'shirts', gender: 'men',
    fitType: 'Relaxed', price: 799, badge: 'Bestseller', drop: '001',
    description: 'A considered button-front shirt with a relaxed shape.',
    images: ['https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1603252109303-2751441dd157?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Beige', swatch: '#e8dfd1' }, { name: 'Forest Green', swatch: '#1b3b2b' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: 'Everyday Casual Shirt', slug: 'everyday-casual-shirt', category: 'shirts', gender: 'unisex',
    fitType: 'Regular', price: 699, drop: '001',
    description: 'An easy-to-style shirt for everyday plans.',
    images: ['https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Off-White', swatch: '#faf9f6' }, { name: 'Black', swatch: '#171717' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: 'Classic Straight Jeans', slug: 'classic-straight-jeans', category: 'jeans', gender: 'unisex',
    fitType: 'Straight Fit', price: 799, drop: '001',
    description: 'A straight-fit denim silhouette designed for everyday outfits.',
    images: ['https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Indigo', swatch: '#34445c' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: "Women's Essential Top", slug: 'womens-essential-top', category: 'womens-wear', gender: 'women',
    fitType: 'Regular', price: 499, badge: 'New Arrival', drop: '001',
    description: 'A simple, versatile top with a clean everyday shape.',
    images: ['https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1485968579580-b6d095142e6e?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Off-White', swatch: '#faf9f6' }, { name: 'Forest Green', swatch: '#1b3b2b' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: "Women's Relaxed Tee", slug: 'womens-relaxed-tee', category: 'womens-wear', gender: 'women',
    fitType: 'Relaxed', price: 599, drop: '001',
    description: 'A relaxed tee designed to work across the week.',
    images: ['https://images.unsplash.com/photo-1503341504253-dff4815485f1?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Black', swatch: '#171717' }, { name: 'Beige', swatch: '#e8dfd1' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: 'Relaxed Everyday Trousers', slug: 'relaxed-everyday-trousers', category: 'trousers', gender: 'unisex',
    fitType: 'Relaxed', price: 999,
    description: 'Relaxed everyday trousers in a clean, versatile silhouette.',
    images: ['https://images.unsplash.com/photo-1506629082955-511b1aa562c8?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Black', swatch: '#171717' }, { name: 'Beige', swatch: '#e8dfd1' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    name: 'Minimalist Pullover Hoodie', slug: 'minimalist-pullover-hoodie', category: 'hoodies', gender: 'unisex',
    fitType: 'Relaxed', price: 1299,
    description: 'A relaxed pullover layer for cooler everyday weather.',
    images: ['https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=1000&q=85', 'https://images.unsplash.com/photo-1578681994506-b8f463449011?auto=format&fit=crop&w=1000&q=85'],
    colors: [{ name: 'Forest Green', swatch: '#1b3b2b' }, { name: 'Off-White', swatch: '#faf9f6' }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
]

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/verdel')
  const categoryIds = new Map()
  for (const category of categories) {
    const saved = await Category.findOneAndUpdate(
      { slug: category.slug },
      { $set: { ...category, isActive: true, isFeatured: Boolean(category.isFeatured) } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    )
    categoryIds.set(category.slug, saved._id)
  }
  for (const product of inventory) {
    const { category, colors, sizes, ...fields } = product
    const colorVariants = colors.map((color) => ({
      ...color,
      images: fields.images,
      inventory: sizes.map((size) => ({ size, stock: 25 })),
    }))
    await Product.updateOne(
      { slug: fields.slug },
      {
        $set: {
          ...fields,
          category: categoryIds.get(category),
          colors: colors.map((color) => color.name),
          sizes,
          colorVariants,
          stock: 25 * sizes.length * colors.length,
          isDemo: true,
          isActive: true,
        },
      },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    )
  }
  console.log(`Seeded ${inventory.length} demo products without deleting existing inventory.`)
  await mongoose.disconnect()
}

seed().catch((error) => { console.error(error); process.exit(1) })
