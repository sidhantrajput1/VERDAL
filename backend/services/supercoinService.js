const COIN_VALUE_RUPEES = 2
const RUPEES_PER_EARNED_COIN = 100
const MAX_REDEMPTION_RATE = 0.1

const money = (amount) => Math.round(amount * 100) / 100

function calculateSupercoinQuote({ subtotal, couponDiscount = 0, balance = 0, redeem = false }) {
  const merchandiseAfterCoupons = money(Math.max(0, subtotal - couponDiscount))
  const maxRedeemableCoins = Math.floor((merchandiseAfterCoupons * MAX_REDEMPTION_RATE) / COIN_VALUE_RUPEES)
  const availableCoins = Math.max(0, Math.floor(Number(balance) || 0))
  const supercoinsRedeemed = redeem ? Math.min(availableCoins, maxRedeemableCoins) : 0
  const supercoinDiscount = supercoinsRedeemed * COIN_VALUE_RUPEES
  const merchandiseAfterAllDiscounts = money(Math.max(0, merchandiseAfterCoupons - supercoinDiscount))

  return {
    supercoinsAvailable: availableCoins,
    supercoinsRedeemed,
    supercoinDiscount,
    supercoinsEarned: Math.floor(merchandiseAfterAllDiscounts / RUPEES_PER_EARNED_COIN),
    merchandiseAfterAllDiscounts,
  }
}

module.exports = {
  COIN_VALUE_RUPEES,
  RUPEES_PER_EARNED_COIN,
  calculateSupercoinQuote,
}
