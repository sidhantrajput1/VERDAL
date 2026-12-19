import { useEffect, useState } from 'react'
import api, { normalizeProduct } from '../api/client'

export function useProducts(params = {}) {
  const [result, setResult] = useState(null)
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null)).toString()
  const currentResult = result?.query === query ? result : null
  const products = currentResult?.products || []
  const pagination = currentResult?.pagination || { page: 1, limit: 12, total: 0, pages: 0 }
  const loading = !currentResult
  const error = currentResult?.error || ''

  useEffect(() => {
    const controller = new AbortController()
    api.get(`/products${query ? `?${query}` : ''}`, { signal: controller.signal })
      .then(({ data }) => {
        setResult({
          query,
          products: (data.products || []).map(normalizeProduct),
          pagination: data.pagination || { page: 1, limit: data.products?.length || 0, total: data.products?.length || 0, pages: 1 },
          error: '',
        })
      })
      .catch((requestError) => {
        if (requestError.name !== 'CanceledError') {
          setResult({ query, products: [], pagination: { page: 1, limit: 12, total: 0, pages: 0 }, error: requestError.response?.data?.message || 'Unable to load products. Please try again.' })
        }
      })
    return () => controller.abort()
  }, [query])

  return { products, pagination, loading, error }
}
