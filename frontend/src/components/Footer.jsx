import { Link } from 'react-router-dom'
import NewsletterForm from './NewsletterForm'
import { businessDetails } from '../config/business'

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer">
        <div className="footer-brand">
          <Link className="brand footer-logo" to="/">VERDEL</Link>
          <p>Rooted in Nature. Made for Everyday.</p>
          <p>Thoughtful everyday clothing inspired by nature, comfort, and timeless design.</p>
        </div>
        <div>
          <h4>Shop</h4>
          <Link to="/shop">All Products</Link>
          <Link to="/shop?category=t-shirts">T-Shirts</Link>
          <Link to="/shop?category=shirts">Shirts</Link>
          <Link to="/shop?category=jeans">Jeans</Link>
          <Link to="/shop?category=womens-wear">Women&apos;s Wear</Link>
          <Link to="/shop?sort=newest">New Arrivals</Link>
        </div>
        <div>
          <h4>Information</h4>
          <Link to="/about">About Us</Link>
          <Link to="/size-guide">Size Guide</Link>
          <Link to="/policies/shipping">Shipping Policy</Link>
          <Link to="/policies/exchanges">Returns & Exchanges</Link>
          <Link to="/policies/privacy">Privacy Policy</Link>
          <Link to="/policies/terms">Terms & Conditions</Link>
          <Link to="/policies/grievance">Grievance Details</Link>
          <Link to="/contact">Contact Us</Link>
        </div>
        <div>
          <h4>Connect</h4>
          {businessDetails.instagram && <a href={businessDetails.instagram} target="_blank" rel="noreferrer">Instagram</a>}
          {businessDetails.facebook && <a href={businessDetails.facebook} target="_blank" rel="noreferrer">Facebook</a>}
          {businessDetails.whatsappNumber && <a href={`https://wa.me/${businessDetails.whatsappNumber}`} target="_blank" rel="noreferrer">WhatsApp Business</a>}
          {businessDetails.email ? <a href={`mailto:${businessDetails.email}`}>{businessDetails.email}</a> : <p>Business contact links are not configured.</p>}
        </div>
      </div>
      <section className="footer-newsletter">
        <div><p className="eyebrow">VERDEL Journal</p><h2>Stay Rooted.</h2><p>Be the first to know about new drops, everyday essentials, and exclusive updates.</p></div>
        <NewsletterForm compact />
      </section>
      <div className="footer-copyright">© 2026 VERDEL. All Rights Reserved.</div>
    </footer>
  )
}
