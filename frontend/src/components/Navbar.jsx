import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Leaf, Menu, Search, ShoppingBag, X } from 'lucide-react'
import AnnouncementBar from './AnnouncementBar'
import AccountDropdown from './AccountDropdown'
import CartDrawer from './CartDrawer'
import DesktopNavigation from './DesktopNavigation'
import MobileNavigation from './MobileNavigation'
import SearchOverlay from './SearchOverlay'
import { useShop } from '../context/ShopContext'

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [openMenu, setOpenMenu] = useState(null)
  const [scrolled, setScrolled] = useState(false)
  const { cartCount, wishlist, token, cartDrawerOpen, setCartDrawerOpen } = useShop()
  const overlayOpen = mobileOpen || searchOpen || cartDrawerOpen

  useEffect(() => {
    const updateScroll = () => setScrolled(window.scrollY > 4)
    updateScroll()
    window.addEventListener('scroll', updateScroll, { passive: true })
    return () => window.removeEventListener('scroll', updateScroll)
  }, [])

  useEffect(() => {
    const desktopViewport = window.matchMedia('(min-width: 769px)')
    const closeMobileMenu = () => {
      if (desktopViewport.matches) setMobileOpen(false)
    }
    desktopViewport.addEventListener('change', closeMobileMenu)
    return () => desktopViewport.removeEventListener('change', closeMobileMenu)
  }, [])

  useEffect(() => {
    if (!overlayOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        setSearchOpen(false)
        setCartDrawerOpen(false)
        return
      }
      if (event.key !== 'Tab') return
      const dialog = document.querySelector('[role="dialog"]')
      if (!dialog) return
      const focusable = [...dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      } else if (!dialog.contains(document.activeElement)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [overlayOpen, setCartDrawerOpen])

  const closeMobile = () => setMobileOpen(false)
  const toggleMobile = () => {
    setSearchOpen(false)
    setCartDrawerOpen(false)
    setOpenMenu(null)
    setMobileOpen((open) => !open)
  }
  const openSearch = () => {
    setMobileOpen(false)
    setCartDrawerOpen(false)
    setOpenMenu(null)
    setSearchOpen(true)
  }
  const openCart = () => {
    setMobileOpen(false)
    setSearchOpen(false)
    setOpenMenu(null)
    setCartDrawerOpen(true)
  }

  return (
    <>
      <AnnouncementBar />
      <header className={`navbar verdel-navbar${scrolled ? ' is-scrolled' : ''}`}>
        <Link className="brand verdel-brand" to="/" aria-label="VERDEL home">
          <Leaf size={22} strokeWidth={1.6} aria-hidden="true" />
          <span>VERDEL</span>
        </Link>
        <DesktopNavigation openMenu={openMenu} setOpenMenu={setOpenMenu} />
        <div className="header-actions">
          <button className="header-icon-button" type="button" aria-label="Search products" title="Search" onClick={openSearch}>
            <Search size={20} strokeWidth={1.7} />
          </button>
          <AccountDropdown token={token} />
          <Link className="header-icon-button desktop-wishlist-button" to="/wishlist" aria-label={`Wishlist${wishlist.length ? `, ${wishlist.length} items` : ''}`} title="Wishlist">
            <Heart size={20} strokeWidth={1.7} />
            {wishlist.length > 0 && <span className="header-count-badge">{wishlist.length}</span>}
          </Link>
          <button className="header-icon-button cart-icon-button" type="button" aria-label={`Open cart, ${cartCount} items`} title="Shopping bag" onClick={openCart}>
            <ShoppingBag size={20} strokeWidth={1.7} />
            <span className="header-count-badge">{cartCount}</span>
          </button>
          <button
            className="header-icon-button mobile-menu-toggle"
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="verdel-mobile-navigation-panel"
            onClick={toggleMobile}
          >
            {mobileOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </header>
      <MobileNavigation open={mobileOpen} onClose={closeMobile} />
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
      {cartDrawerOpen && <CartDrawer open onClose={() => setCartDrawerOpen(false)} />}
    </>
  )
}
