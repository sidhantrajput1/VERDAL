const { Order } = require('../models')

const MEMBERSHIP_PRODUCT_THRESHOLD = 15
const MEMBERSHIP_DURATION_MONTHS = 6

function shiftMonths(date, months) {
  const shifted = new Date(date)
  const originalDay = shifted.getUTCDate()
  shifted.setUTCDate(1)
  shifted.setUTCMonth(shifted.getUTCMonth() + months)
  const lastDay = new Date(Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    0,
  )).getUTCDate()
  shifted.setUTCDate(Math.min(originalDay, lastDay))
  return shifted
}

function membershipExpiryFor({ currentExpiry, qualifyingProductUnits, now }) {
  if (currentExpiry && currentExpiry > now) return currentExpiry
  if (qualifyingProductUnits >= MEMBERSHIP_PRODUCT_THRESHOLD) {
    return shiftMonths(now, MEMBERSHIP_DURATION_MONTHS)
  }
  return currentExpiry
}

async function getDeliveredProductUnits(userId, session, now = new Date()) {
  const windowStart = shiftMonths(now, -12)
  const query = Order.aggregate([
    {
      $match: {
        user: userId,
        status: 'delivered',
        paymentStatus: 'paid',
        $or: [
          { deliveredAt: { $gte: windowStart } },
          { deliveredAt: { $exists: false }, createdAt: { $gte: windowStart } },
        ],
      },
    },
    { $unwind: '$items' },
    { $group: { _id: null, productUnits: { $sum: { $ifNull: ['$items.quantity', 0] } } } },
  ])
  if (session) query.session(session)
  const [result] = await query
  return result?.productUnits || 0
}

async function refreshMembership(user, session, now = new Date()) {
  const qualifyingProductUnits = await getDeliveredProductUnits(user._id, session, now)
  let changed = false
  const nextExpiry = membershipExpiryFor({
    currentExpiry: user.membershipExpiresAt,
    qualifyingProductUnits,
    now,
  })
  if (nextExpiry !== user.membershipExpiresAt) {
    user.membershipExpiresAt = nextExpiry
    changed = true
  }
  if (user.membershipQualifyingUnits !== qualifyingProductUnits) {
    user.membershipQualifyingUnits = qualifyingProductUnits
    changed = true
  }
  if (changed) {
    if (session) await user.save({ session })
    else await user.save()
  }
  return {
    qualifyingProductUnits,
    membershipExpiresAt: user.membershipExpiresAt,
    membershipActive: Boolean(user.membershipExpiresAt && user.membershipExpiresAt > now),
  }
}

module.exports = {
  MEMBERSHIP_PRODUCT_THRESHOLD,
  MEMBERSHIP_DURATION_MONTHS,
  membershipExpiryFor,
  getDeliveredProductUnits,
  refreshMembership,
}
