require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const mongoose = require('mongoose')
const { Coupon } = require('../models')

const coupons = [
  { code: 'NEWUSER300', type: 'fixed', value: 300, minimumAmount: 0, firstOrderOnly: true, isActive: true },
  { code: 'ORDERABOVEON1099', type: 'fixed', value: 100, minimumAmount: 1100, firstOrderOnly: false, stackableWithFirstOrder: true, isActive: true },
  { code: 'ORDERABOVEON1500', type: 'fixed', value: 200, minimumAmount: 1501, firstOrderOnly: false, stackableWithFirstOrder: true, isActive: true },
]

async function seedCoupons() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/verdel'
  await mongoose.connect(mongoUri)
  try {
    for (const coupon of coupons) {
      const { stackableWithFirstOrder, ...insertFields } = coupon
      await Coupon.findOneAndUpdate(
        { code: coupon.code },
        { $setOnInsert: insertFields, $set: { stackableWithFirstOrder: Boolean(stackableWithFirstOrder) } },
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
      )
    }
    console.log(`Ensured ${coupons.length} default VERDEL coupons. Existing coupon settings were preserved.`)
  } finally {
    await mongoose.disconnect()
  }
}

seedCoupons().catch((error) => {
  console.error('Coupon seeding failed:', error.message)
  process.exitCode = 1
})
