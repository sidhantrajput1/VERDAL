import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import MegaMenu from './MegaMenu'

export default function MobileNavigation({ open, onClose }) {
  const [expandedMenu, setExpandedMenu] = useState(null)
  const location = useLocation()
  const audience = location.pathname === '/shop' ? new URLSearchParams(location.search).get('audience') : null
  if (!open) return null

  const close = () => {
    setExpandedMenu(null)
    onClose()
  }

  return (
    <div className="mobile-navigation-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close()
    }}>
      <nav id="verdel-mobile-navigation-panel" className="mobile-navigation" aria-label="Mobile navigation" aria-modal="true" role="dialog">
        <div className="mobile-navigation-heading">
          <Link className="brand" to="/" onClick={close}>VERDEL</Link>
          <button className="header-icon-button" type="button" aria-label="Close menu" onClick={close}><X size={21} /></button>
        </div>
        <NavLink className="mobile-navigation-link" to="/" end onClick={close}>Home</NavLink>
        <MegaMenu label="Men" mobile active={audience === 'men'} open={expandedMenu === 'Men'} onToggle={(value) => setExpandedMenu(value ? 'Men' : null)} onClose={close} />
        <MegaMenu label="Women" mobile active={audience === 'women'} open={expandedMenu === 'Women'} onToggle={(value) => setExpandedMenu(value ? 'Women' : null)} onClose={close} />
        <NavLink className="mobile-navigation-link" to="/shop?sort=new" onClick={close}>New Arrivals</NavLink>
        <NavLink className="mobile-navigation-link" to="/size-guide" onClick={close}>Size Guide</NavLink>
        <NavLink className="mobile-navigation-link" to="/about" onClick={close}>About</NavLink>
        <NavLink className="mobile-navigation-link" to="/contact" onClick={close}>Contact</NavLink>
        <Link className="mobile-wishlist-link" to="/wishlist" onClick={close}>Wishlist</Link>
      </nav>
    </div>
  )
}
