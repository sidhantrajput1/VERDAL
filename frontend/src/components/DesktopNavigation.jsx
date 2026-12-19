import { Link, NavLink, useLocation } from 'react-router-dom'
import MegaMenu from './MegaMenu'

export default function DesktopNavigation({ openMenu, setOpenMenu }) {
  const closeMenu = () => setOpenMenu(null)
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const onShopPage = location.pathname === '/shop'
  const audience = onShopPage ? params.get('audience') : null
  const isNewArrivalRoute = onShopPage && ['new', 'newest'].includes(params.get('sort'))

  return (
    <nav className="desktop-navigation" aria-label="Main navigation">
      <NavLink className="navigation-link" to="/" end>Home</NavLink>
      <MegaMenu label="Men" active={audience === 'men'} open={openMenu === 'Men'} onToggle={(open) => setOpenMenu(open ? 'Men' : null)} onClose={closeMenu} />
      <MegaMenu label="Women" active={audience === 'women'} open={openMenu === 'Women'} onToggle={(open) => setOpenMenu(open ? 'Women' : null)} onClose={closeMenu} />
      <Link className={`navigation-link${isNewArrivalRoute ? ' active' : ''}`} to="/shop?sort=new" aria-current={isNewArrivalRoute ? 'page' : undefined}>New Arrivals</Link>
      <NavLink className="navigation-link" to="/size-guide">Size Guide</NavLink>
      <NavLink className="navigation-link" to="/about">About</NavLink>
      <NavLink className="navigation-link" to="/contact">Contact</NavLink>
    </nav>
  )
}
