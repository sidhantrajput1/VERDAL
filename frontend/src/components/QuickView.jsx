import { useEffect, useState } from 'react'
import { ShoppingBag, X } from 'lucide-react'
import { useShop } from '../context/ShopContext'
import { getVariantStock } from '../api/client'

export default function QuickView({ product, onClose }) {
  const [size, setSize] = useState('')
  const [color, setColor] = useState(product.colors[0] || '')
  const [error, setError] = useState('')
  const { addToCart } = useShop()
  const variant = product.colorVariants.find((item) => item.name === color)
  const stockForSize = (value) => getVariantStock(product, color, value)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [onClose])

  const add = () => {
    if (!size) {
      setError('Choose a size to continue.')
      return
    }
    if (stockForSize(size) < 1) {
      setError('This size is currently out of stock.')
      return
    }
    addToCart(product, size, color)
    onClose()
  }

  return (
    <div className="quick-view-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="quick-view-modal" role="dialog" aria-modal="true" aria-labelledby="quick-view-title">
        <button className="quick-view-close" type="button" aria-label="Close quick view" onClick={onClose}><X size={20} /></button>
        <img className="quick-view-image" src={variant?.images?.[0] || product.image} alt={product.name} />
        <div className="quick-view-copy">
          <p className="eyebrow">Quick View</p>
          <h2 id="quick-view-title">{product.name}</h2>
          <p className="quick-view-fit">{product.fit || 'Everyday fit'}</p>
          <div className="detail-price"><strong>₹{product.price}</strong>{product.originalPrice > product.price && <span>₹{product.originalPrice}</span>}</div>
          <div className="option-block">
            <strong>Color: {color}</strong>
            <div className="variant-swatches">{product.colorVariants.map((item) => (
              <button
                type="button"
                key={item.name}
                className={`variant-swatch${color === item.name ? ' selected' : ''}`}
                style={{ '--swatch': item.swatch || '#e8dfd1' }}
                aria-label={`Select ${item.name}`}
                aria-pressed={color === item.name}
                onClick={() => setColor(item.name)}
              />
            ))}</div>
          </div>
          <div className="option-block">
            <strong>Select Size</strong>
            <div className="size-options">{product.sizes.map((item) => {
              const unavailable = stockForSize(item) < 1
              return <button type="button" key={item} disabled={unavailable}               className={size === item ? 'selected' : ''} onClick={() => { setSize(item); setError('') }}>{item}</button>
            })}</div>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="button" className="button primary quick-view-add" onClick={add}><ShoppingBag size={17} /> Add to Cart</button>
        </div>
      </section>
    </div>
  )
}
