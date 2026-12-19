import axios from 'axios'
import { clearAuthSession, getAuthToken } from '../auth/session'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 12000,
})

api.interceptors.request.use((config) => {
  const token = getAuthToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(undefined, (error) => {
  const authenticatedRequest = Boolean(error.config?.headers?.Authorization)
  const missingAccount = error.response?.status === 404 && String(error.config?.url || '').includes('/auth/me')
  if (authenticatedRequest && (error.response?.status === 401 || missingAccount)) clearAuthSession()
  return Promise.reject(error)
})

export function normalizeProduct(product) {
  const images = product.images?.length ? product.images : []
  const colorVariants = product.colorVariants?.length
    ? product.colorVariants
    : (product.colors || []).map((name) => ({ name, images, inventory: [] }))
  return {
    ...product,
    id: String(product._id || product.id || product.slug),
    categoryName: product.category?.name || product.categoryName || product.category || '',
    categorySlug: product.category?.slug || product.categorySlug || '',
    image: images[0] || product.image || '',
    images,
    colorVariants,
    colors: colorVariants.map((variant) => variant.name),
    sizes: product.sizes || [],
    stock: Number(product.stock || 0),
    fit: product.fitType || product.fit || '',
  }
}

export function getVariantStock(product, color, size) {
  const variant = product.colorVariants?.find((item) => item.name === color)
  if (!variant) return product.stock || 0
  return variant.inventory?.find((item) => item.size === size)?.stock || 0
}

export default api
