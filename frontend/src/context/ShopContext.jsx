import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api, { getVariantStock, normalizeProduct } from '../api/client'
import { clearAuthSession, getAuthSessionExpiry, getAuthToken } from '../auth/session'

const ShopContext = createContext(null)

export function ShopProvider({ children }) {
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('verdel-cart')) || []
    } catch {
      return []
    }
  })
  const [wishlist, setWishlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('verdel-wishlist')) || []
    } catch {
      return []
    }
  })
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false)
  const [token, setToken] = useState(() => getAuthToken())
  const [syncedCartToken, setSyncedCartToken] = useState(null)
  const accountCartReady = !token || syncedCartToken === token

  useEffect(() => {
    localStorage.setItem('verdel-cart', JSON.stringify(cart))
  }, [cart])

  useEffect(() => {
    localStorage.setItem('verdel-wishlist', JSON.stringify(wishlist))
  }, [wishlist])

  useEffect(() => {
    const refreshToken = () => {
      const nextToken = getAuthToken()
      setToken(nextToken)
      if (!nextToken) setWishlist([])
    }
    window.addEventListener('verdel-auth-changed', refreshToken)
    window.addEventListener('storage', refreshToken)
    return () => {
      window.removeEventListener('verdel-auth-changed', refreshToken)
      window.removeEventListener('storage', refreshToken)
    }
  }, [])

  useEffect(() => {
    if (!token) return undefined
    const expiresAt = getAuthSessionExpiry()
    if (!expiresAt) {
      clearAuthSession()
      return undefined
    }
    const timer = window.setTimeout(clearAuthSession, Math.max(0, expiresAt - Date.now()))
    const checkExpiry = () => {
      if (Date.now() >= expiresAt) clearAuthSession()
    }
    window.addEventListener('focus', checkExpiry)
    document.addEventListener('visibilitychange', checkExpiry)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', checkExpiry)
      document.removeEventListener('visibilitychange', checkExpiry)
    }
  }, [token])

  useEffect(() => {
    if (!token) return
    let active = true
    Promise.all([api.get('/cart'), api.get('/wishlist')])
      .then(([cartResponse, wishlistResponse]) => {
        if (!active) return
        setCart((localCart) => {
          const merged = new Map()
          const entries = [
            ...localCart,
            ...(cartResponse.data || []).map((entry) => {
              const product = normalizeProduct(entry.product)
              return { ...product, size: entry.size, color: entry.color, quantity: entry.quantity, stock: getVariantStock(product, entry.color, entry.size) }
            }),
          ]
          for (const item of entries) {
            const key = `${item.id}-${item.size}-${item.color}`
            const current = merged.get(key)
            const stock = getVariantStock(item, item.color, item.size)
            merged.set(key, { ...item, quantity: Math.min(stock, (current?.quantity || 0) + item.quantity), stock })
          }
          return [...merged.values()]
        })
        setWishlist((wishlistResponse.data || []).map((product) => String(product._id)))
        setSyncedCartToken(token)
      })
      .catch((error) => {
        if (!active) return
        toast.error(error.response?.data?.message || 'Could not sync your account shopping data.')
      })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!token || !accountCartReady) return
    const timer = window.setTimeout(() => {
      api.put('/cart', {
        items: cart.map((item) => ({ productId: item.id, size: item.size, color: item.color, quantity: item.quantity })),
      }).catch((error) => toast.error(error.response?.data?.message || 'Your cart could not be synced.'))
    }, 180)
    return () => window.clearTimeout(timer)
  }, [cart, token, accountCartReady])

  const addToCart = (product, size = 'M', color = product.colors?.[0], quantity = 1) => {
    const variant = product.colorVariants?.find((item) => item.name === color)
    const stock = variant?.inventory?.find((item) => item.size === size)?.stock ?? product.stock
    if (!Number.isInteger(quantity) || quantity < 1) {
      toast.error('Choose a valid quantity.')
      return
    }
    if (Number.isFinite(stock) && stock < quantity) {
      toast.error('This size is currently out of stock.')
      return
    }
    setCart((current) => {
      const match = current.find((item) => item.id === product.id && item.size === size && item.color === color)
      if (match) {
        if (Number.isFinite(stock) && match.quantity + quantity > stock) {
          toast.error('You have reached the available stock for this size.')
          return current
        }
        return current.map((item) => item === match ? { ...item, quantity: item.quantity + quantity } : item)
      }
      return [...current, { ...product, size, color, quantity, stock }]
    })
    setCartDrawerOpen(true)
  }

  const updateQuantity = (id, size, color, quantity) => {
    setCart((current) => current
      .map((item) => item.id === id && item.size === size && item.color === color
        ? { ...item, quantity: Math.min(item.stock || quantity, Math.max(1, quantity)) }
        : item))
  }

  const removeFromCart = (id, size, color) => {
    setCart((current) => current.filter((item) => !(item.id === id && item.size === size && item.color === color)))
  }

  const clearCart = () => {
    setCart([])
    setCartDrawerOpen(false)
  }

  const toggleWishlist = (id) => {
    const removing = wishlist.includes(id)
    setWishlist((current) => removing ? current.filter((item) => item !== id) : [...current, id])
    if (token) {
      const request = removing ? api.delete(`/wishlist/${id}`) : api.put(`/wishlist/${id}`)
      request.catch((error) => {
        setWishlist((current) => removing ? [...current, id] : current.filter((item) => item !== id))
        toast.error(error.response?.data?.message || 'Wishlist could not be synced.')
      })
    }
  }

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart])
  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.quantity, 0), [cart])

  return (
    <ShopContext.Provider value={{ cart, cartCount, subtotal, wishlist, token, cartDrawerOpen, setCartDrawerOpen, addToCart, updateQuantity, removeFromCart, clearCart, toggleWishlist }}>
      {children}
    </ShopContext.Provider>
  )
}

export const useShop = () => useContext(ShopContext)
