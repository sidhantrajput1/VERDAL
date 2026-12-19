import { Link } from 'react-router-dom'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { useShop } from '../context/ShopContext'
import useOrderQuote from '../hooks/useOrderQuote'
import SEO from '../components/SEO'

const quoteLineFor = (quote, item) => quote?.items.find((line) => (
  String(line.product) === item.id && line.size === item.size && line.color === item.color
))

export default function Cart() {
  const { cart, updateQuantity, removeFromCart } = useShop()
  const { quote, loading, error } = useOrderQuote(cart)

  if (!cart.length) return (
    <main className="empty-page"><SEO title="Shopping Bag | VERDEL India" description="Review your VERDEL shopping bag." /><p className="eyebrow">Your Bag</p><h1>Your bag is empty</h1><Link className="button primary" to="/shop">Continue Shopping</Link></main>
  )

  return (
    <main className="cart-page">
      <SEO title="Shopping Bag | VERDEL India" description="Review your VERDEL shopping bag and server-verified order total." />
      <div className="page-banner"><p className="eyebrow">VERDEL</p><h1>Shopping Bag</h1></div>
      <div className="cart-layout">
        <section className="cart-items">
          {cart.map((item) => {
            const quoteLine = quoteLineFor(quote, item)
            return <article className="cart-item" key={`${item.id}-${item.size}-${item.color}`}>
              <img src={item.image} alt={item.name} />
              <div className="cart-item-copy">
                <h3>{item.name}</h3>
                <p>{item.color} / {item.size}</p>
                <strong>{quote ? quoteLine ? `₹${quoteLine.price}` : '—' : loading ? 'Verifying price…' : 'Price unavailable'}</strong>
                <div className="cart-controls">
                  <div className="quantity">
                    <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity - 1)}><Minus size={14} /></button>
                    <span>{item.quantity}</span>
                    <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={item.quantity >= item.stock} onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity + 1)}><Plus size={14} /></button>
                  </div>
                  <button type="button" className="remove" onClick={() => removeFromCart(item.id, item.size, item.color)}><Trash2 size={16} /> Remove</button>
                </div>
              </div>
              <strong className="line-total">{quote && quoteLine ? `₹${quoteLine.price * item.quantity}` : '—'}</strong>
            </article>
          })}
        </section>
        <aside className="order-summary">
          <h2>Order Summary</h2>
          {error && <p className="form-error" role="alert">{error}</p>}
          {loading && <p className="secure-note">Verifying current product prices and stock…</p>}
          <div><span>Subtotal</span><strong>{quote ? `₹${quote.subtotal}` : '—'}</strong></div>
          <div><span>Shipping</span><strong>{quote ? quote.shippingCharge ? `₹${quote.shippingCharge}` : 'Complimentary' : '—'}</strong></div>
          <div className="summary-total"><span>Total</span><strong>{quote ? `₹${quote.total}` : '—'}</strong></div>
          {quote ? <Link className="button primary checkout-button" to="/checkout">Proceed to Checkout</Link> : <button className="button primary checkout-button" type="button" disabled>{error ? 'Check your bag' : 'Verifying total…'}</button>}
          <p className="secure-note">Order totals are confirmed by the VERDEL server at checkout.</p>
        </aside>
      </div>
    </main>
  )
}
