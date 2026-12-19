function couponError(message, status) {
  const error = new Error(message)
  error.status = status
  return error
}

function calculateCouponDiscount({ coupon, subtotal, userId, hasPreviousOrder = false }) {
  if (!coupon || subtotal < coupon.minimumAmount) {
    throw couponError('Coupon is invalid, expired, or the minimum order amount has not been met', 400)
  }
  if (coupon.firstOrderOnly && !userId) {
    throw couponError('Sign in to use this first-order coupon.', 401)
  }
  if (coupon.firstOrderOnly && hasPreviousOrder) {
    throw couponError('This coupon is only available on your first order.', 400)
  }

  const discount = coupon.type === 'percentage' ? subtotal * coupon.value / 100 : coupon.value
  return Math.round(Math.min(discount, subtotal) * 100) / 100
}

function validateCouponCombination(coupons) {
  if (coupons.length > 2) throw couponError('At most two coupons can be applied to an order.', 400)
  if (coupons.length < 2) return

  const firstOrderCoupons = coupons.filter((coupon) => coupon.firstOrderOnly)
  const stackableOffers = coupons.filter((coupon) => coupon.stackableWithFirstOrder && !coupon.firstOrderOnly)
  if (firstOrderCoupons.length !== 1 || stackableOffers.length !== 1) {
    throw couponError('Only a first-order coupon and one eligible threshold offer can be combined.', 400)
  }
}

function chooseBestThresholdCoupon(coupons, subtotal) {
  return coupons
    .filter((coupon) => !coupon.firstOrderOnly && coupon.stackableWithFirstOrder && subtotal >= coupon.minimumAmount)
    .map((coupon) => ({
      coupon,
      discount: calculateCouponDiscount({ coupon, subtotal }),
    }))
    .sort((left, right) => right.discount - left.discount || right.coupon.minimumAmount - left.coupon.minimumAmount)[0]?.coupon || null
}

function calculateCombinedCouponDiscount({ coupons, subtotal, userId, hasPreviousOrder = false }) {
  const discount = coupons.reduce((total, coupon) => (
    total + calculateCouponDiscount({ coupon, subtotal, userId, hasPreviousOrder })
  ), 0)
  return Math.round(Math.min(subtotal, discount) * 100) / 100
}

module.exports = {
  calculateCombinedCouponDiscount,
  calculateCouponDiscount,
  chooseBestThresholdCoupon,
  validateCouponCombination,
}
