const assert = require('node:assert/strict')
const { test } = require('node:test')
const { Order } = require('../models')
const { getDeliveredProductUnits, membershipExpiryFor } = require('../services/membershipService')

test('grants six months when the rolling delivered-product threshold is reached', () => {
  const now = new Date('2026-01-31T12:00:00.000Z')
  assert.equal(membershipExpiryFor({
    currentExpiry: undefined,
    qualifyingProductUnits: 14,
    now,
  }), undefined)
  assert.equal(membershipExpiryFor({
    currentExpiry: undefined,
    qualifyingProductUnits: 15,
    now,
  }).toISOString(), '2026-07-31T12:00:00.000Z')
})

test('does not extend an active membership and requalifies after expiry', () => {
  const now = new Date('2026-07-01T12:00:00.000Z')
  const currentExpiry = new Date('2026-08-01T12:00:00.000Z')
  assert.equal(membershipExpiryFor({
    currentExpiry,
    qualifyingProductUnits: 30,
    now,
  }), currentExpiry)
  assert.equal(membershipExpiryFor({
    currentExpiry: new Date('2026-06-30T12:00:00.000Z'),
    qualifyingProductUnits: 15,
    now,
  }).toISOString(), '2027-01-01T12:00:00.000Z')
})

test('counts delivered, paid item quantities within the rolling 12-month window', async () => {
  const originalAggregate = Order.aggregate
  let pipeline
  Order.aggregate = (stages) => {
    pipeline = stages
    return Promise.resolve([{ productUnits: 17 }])
  }
  try {
    assert.equal(await getDeliveredProductUnits('customer-id', undefined, new Date('2026-07-01T00:00:00.000Z')), 17)
    assert.equal(pipeline[0].$match.status, 'delivered')
    assert.equal(pipeline[0].$match.paymentStatus, 'paid')
    assert.ok(pipeline[0].$match.$or.some((condition) => condition.deliveredAt))
    assert.equal(pipeline[1].$unwind, '$items')
  } finally {
    Order.aggregate = originalAggregate
  }
})
