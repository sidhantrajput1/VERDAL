import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Eye, ShoppingBag } from 'lucide-react'
import { useShop } from '../context/ShopContext'
import QuickView from './QuickView'

export default function ProductCard({ product }) {
  const { addToCart, toggleWishlist, wishlist } = useShop()
  const [quickViewOpen, setQuickViewOpen] = useState(false)
  const secondImage = product.images?.[1]

  return (
    <>
    <article className="product-card">
      <div className="product-image-wrap">
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <button type="button" className={wishlist.includes(product.id) ? 'wishlist active' : 'wishlist'} onClick={() => toggleWishlist(product.id)} aria-label={wishlist.includes(product.id) ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={wishlist.includes(product.id)}>
          <Heart size={18} fill={wishlist.includes(product.id) ? 'currentColor' : 'none'} />
        </button>
        <Link to={`/product/${product.slug || product.id}`}>
          <img className="product-card-image" src={product.image} alt={product.name} loading="lazy" />
          {secondImage && <img className="product-card-image product-card-image-alt" src={secondImage} alt={`${product.name}, alternate view`} loading="lazy" />}
        </Link>
        <button type="button" className="quick-view-trigger" onClick={() => setQuickViewOpen(true)}><Eye size={16} /> Quick View</button>
      </div>
      <div className="product-info">
        <Link to={`/product/${product.slug || product.id}`}><h3>{product.name}</h3></Link>
        {product.fit && <p className="product-fit">{product.fit} fit</p>}
        <div className="price-row">
          <strong>₹{product.price}</strong>
          {product.originalPrice > product.price && <span>₹{product.originalPrice}</span>}
        </div>
        <div className="product-swatches" aria-label="Available colors">{product.colorVariants.slice(0, 5).map((color) => (
          <span key={color.name} style={{ '--swatch': color.swatch || '#e8dfd1' }} title={color.name} aria-label={color.name} />
        ))}</div>
        <div className="size-list">{product.sizes.slice(0, 5).map((size) => <span key={size}>{size}</span>)}</div>
        <button type="button" className="add-button" onClick={() => addToCart(product)}>
          <ShoppingBag size={17} /> Add to Cart
        </button>
      </div>
    </article>
    {quickViewOpen && <QuickView product={product} onClose={() => setQuickViewOpen(false)} />}
    </>
  )
}
