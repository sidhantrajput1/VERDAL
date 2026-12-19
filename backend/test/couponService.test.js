const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  calculateCombinedCouponDiscount,
  calculateCouponDiscount,
  chooseBestThresholdCoupon,
  validateCouponCombination,
} = require('../services/couponService')

const firstOrderCoupon = {
  code: 'NEWUSER300',
  type: 'fixed',
  value: 300,
  minimumAmount: 0,
  firstOrderOnly: true,
}

test('requires a signed-in customer with no previous qualifying order for a first-order coupon', () => {
  assert.throws(
    () => calculateCouponDiscount({ coupon: firstOrderCoupon, subtotal: 1200 }),
    (error) => error.status === 401,
  )
  assert.throws(
    () => calculateCouponDiscount({
      coupon: firstOrderCoupon,
      subtotal: 1200,
      userId: 'customer-id',
      hasPreviousOrder: true,
    }),
    (error) => error.status === 400 && /first order/.test(error.message),
  )
  assert.equal(calculateCouponDiscount({
    coupon: firstOrderCoupon,
    subtotal: 1200,
    userId: 'customer-id',
  }), 300)
})

test('applies threshold offers only at their minimum and caps discounts at the subtotal', () => {
  const orderThresholdCoupon = {
    type: 'fixed',
    value: 100,
    minimumAmount: 1100,
    firstOrderOnly: false,
  }
  assert.throws(
    () => calculateCouponDiscount({ coupon: orderThresholdCoupon, subtotal: 1099, userId: 'customer-id' }),
    (error) => error.status === 400,
  )
  assert.equal(calculateCouponDiscount({ coupon: orderThresholdCoupon, subtotal: 1100 }), 100)
  assert.equal(calculateCouponDiscount({ coupon: { ...orderThresholdCoupon, value: 1500 }, subtotal: 1100 }), 1100)
  assert.equal(calculateCouponDiscount({
    coupon: { ...orderThresholdCoupon, value: 1500, minimumAmount: 0 },
    subtotal: 1000,
  }), 1000)
})

test('allows one first-order coupon with only the best eligible threshold offer', () => {
  const firstOrder = { ...firstOrderCoupon, code: 'NEWUSER300' }
  const smallOrder = { code: 'ORDERABOVEON1099', type: 'fixed', value: 100, minimumAmount: 1100, stackableWithFirstOrder: true }
  const largeOrder = { code: 'ORDERABOVEON1500', type: 'fixed', value: 200, minimumAmount: 1501, stackableWithFirstOrder: true }

  validateCouponCombination([firstOrder, largeOrder])
  assert.equal(chooseBestThresholdCoupon([smallOrder, largeOrder], 1600), largeOrder)
  assert.equal(chooseBestThresholdCoupon([smallOrder, largeOrder], 1300), smallOrder)
  assert.equal(calculateCombinedCouponDiscount({
    coupons: [firstOrder, largeOrder],
    subtotal: 1600,
    userId: 'customer-id',
  }), 500)
  assert.throws(() => validateCouponCombination([smallOrder, largeOrder]), (error) => error.status === 400)
})
