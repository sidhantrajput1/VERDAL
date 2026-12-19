const assert = require('node:assert/strict')
const { test } = require('node:test')
const { calculateSupercoinQuote } = require('../services/supercoinService')

test('earns one coin per complete ₹100 after coupons and coin redemption', () => {
  assert.equal(calculateSupercoinQuote({ subtotal: 1000 }).supercoinsEarned, 10)
  assert.equal(calculateSupercoinQuote({ subtotal: 199 }).supercoinsEarned, 1)
  assert.equal(calculateSupercoinQuote({ subtotal: 1000, couponDiscount: 250 }).supercoinsEarned, 7)
})

test('limits redemption to 10% of post-coupon merchandise at ₹2 per coin', () => {
  assert.deepEqual(calculateSupercoinQuote({
    subtotal: 1000,
    couponDiscount: 100,
    balance: 100,
    redeem: true,
  }), {
    supercoinsAvailable: 100,
    supercoinsRedeemed: 45,
    supercoinDiscount: 90,
    supercoinsEarned: 8,
    merchandiseAfterAllDiscounts: 810,
  })
})

test('caps redemption to the available wallet and never returns negative merchandise', () => {
  const quote = calculateSupercoinQuote({
    subtotal: 1000,
    balance: 3,
    redeem: true,
  })
  assert.equal(quote.supercoinsRedeemed, 3)
  assert.equal(quote.supercoinDiscount, 6)
  assert.equal(quote.merchandiseAfterAllDiscounts, 994)
})
