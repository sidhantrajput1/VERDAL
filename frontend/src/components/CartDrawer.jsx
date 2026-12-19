import { Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useShop } from '../context/ShopContext'
import useOrderQuote from '../hooks/useOrderQuote'

const quoteLineFor = (quote, item) => quote?.items.find((line) => (
  String(line.product) === item.id && line.size === item.size && line.color === item.color
))

export default function CartDrawer({ open, onClose }) {
  const { cart, updateQuantity, removeFromCart } = useShop()
  const { quote, loading, error } = useOrderQuote(cart)
  if (!open) return null
  const shipping = quote?.shippingCharge

  return (
    <div className="header-overlay cart-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
        <div className="cart-drawer-heading">
          <h2 id="cart-drawer-title">Your Shopping Bag <span>({cart.reduce((sum, item) => sum + item.quantity, 0)})</span></h2>
          <button className="header-icon-button" type="button" aria-label="Close cart" onClick={onClose}><X size={21} /></button>
        </div>
        {cart.length === 0 ? (
          <div className="drawer-empty"><ShoppingBag size={28} /><p>Your everyday essentials are waiting.</p><Link className="button primary" to="/shop" onClick={onClose}>Explore Collection</Link></div>
        ) : (
          <>
            <div className="cart-drawer-items">
              {cart.map((item) => {
                const quoteLine = quoteLineFor(quote, item)
                return <article className="cart-drawer-item" key={`${item.id}-${item.size}-${item.color}`}>
                  <Link to={`/product/${item.slug || item.id}`} onClick={onClose}><img src={item.image} alt={item.name} /></Link>
                  <div className="cart-drawer-item-info">
                    <Link to={`/product/${item.slug || item.id}`} onClick={onClose}>{item.name}</Link>
                    <p>{item.color} · Size {item.size}</p>
                    <strong>{quote ? quoteLine ? `₹${quoteLine.price}` : '—' : loading ? 'Verifying price…' : 'Price unavailable'}</strong>
                    <div className="drawer-item-controls">
                      <div className="quantity">
                        <button type="button" aria-label={`Decrease quantity of ${item.name}`} onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity - 1)}><Minus size={13} /></button>
                        <span>{item.quantity}</span>
                        <button type="button" aria-label={`Increase quantity of ${item.name}`} disabled={item.quantity >= item.stock} onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity + 1)}><Plus size={13} /></button>
                      </div>
                      <button className="drawer-remove" type="button" onClick={() => removeFromCart(item.id, item.size, item.color)}>Remove</button>
                    </div>
                  </div>
                  <strong className="drawer-line-total">{quote && quoteLine ? `₹${quoteLine.price * item.quantity}` : '—'}</strong>
                </article>
              })}
            </div>
            <div className="cart-drawer-summary">
              {error && <p className="form-error" role="alert">{error}</p>}
              {loading && <p className="secure-note">Verifying current product prices and stock…</p>}
              <div><span>Subtotal</span><strong>{quote ? `₹${quote.subtotal}` : '—'}</strong></div>
              <div><span>Estimated shipping</span><strong>{shipping == null ? '—' : shipping ? `₹${shipping}` : 'Complimentary'}</strong></div>
              <div className="drawer-total"><span>Total</span><strong>{quote ? `₹${quote.total}` : '—'}</strong></div>
              {quote ? <Link className="button primary" to="/checkout" onClick={onClose}>Proceed to Checkout</Link> : <button className="button primary" type="button" disabled>{error ? 'Check your bag' : 'Verifying total…'}</button>}
              <Link className="drawer-view-cart" to="/cart" onClick={onClose}>View bag</Link>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
