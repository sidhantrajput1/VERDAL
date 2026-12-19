import { useEffect, useState } from 'react'
import api from '../api/client'

export default function useOrderQuote(cart, couponCode = '', redeemSupercoins = false, token = '') {
  const items = cart.map((item) => ({
    productId: item.id,
    size: item.size,
    color: item.color,
    quantity: item.quantity,
  }))
  const itemsKey = JSON.stringify(items)
  const normalizedCoupon = couponCode.trim()
  const requestKey = JSON.stringify([itemsKey, normalizedCoupon, redeemSupercoins, token])
  const [quoteResult, setQuoteResult] = useState(null)
  const currentResult = quoteResult?.requestKey === requestKey ? quoteResult : null
  const quote = currentResult?.status === 'success' ? currentResult.data : null
  const error = currentResult?.status === 'error' ? currentResult.error : ''
  const loading = Boolean(items.length) && !currentResult

  useEffect(() => {
    if (itemsKey === '[]') return undefined
    const controller = new AbortController()
    api.post('/orders/quote', {
      items: JSON.parse(itemsKey),
      couponCode: normalizedCoupon || undefined,
      redeemSupercoins,
    }, { signal: controller.signal })
      .then(({ data }) => setQuoteResult({ requestKey, status: 'success', data }))
      .catch((requestError) => {
        if (requestError.name !== 'CanceledError') {
          setQuoteResult({
            requestKey,
            status: 'error',
            error: requestError.response?.data?.message || 'Order total could not be verified.',
          })
        }
      })
    return () => controller.abort()
  }, [itemsKey, normalizedCoupon, redeemSupercoins, requestKey, token])

  return { quote, loading, error }
}
