require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const mongoose = require('mongoose')
const { Category } = require('../models')
const categories = require('../data/categories')

async function seedCategories() {
  const mongoUri = process.env.MONGO_URL || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/verdel'
  await mongoose.connect(mongoUri)
  try {
    for (const category of categories) {
      const { name, slug, ...fields } = category
      await Category.findOneAndUpdate(
        { slug },
        { $setOnInsert: { name, slug, ...fields }, $set: { isActive: true } },
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
      )
    }
    console.log(`Seeded ${categories.length} categories without adding demo products.`)
  } finally {
    await mongoose.disconnect()
  }
}

seedCategories().catch((error) => {
  console.error('Category seeding failed:', error.message)
  process.exitCode = 1
})
