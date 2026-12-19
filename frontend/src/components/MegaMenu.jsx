import { ChevronDown } from 'lucide-react'
import { Link } from 'react-router-dom'

const categories = [
  ['T-Shirts', 't-shirts'],
  ['Shirts', 'shirts'],
  ['Trousers', 'trousers'],
  ['Hoodies', 'hoodies'],
  ['Essentials', 'All'],
]

export default function MegaMenu({ label, open, onToggle, onClose, mobile = false, active = false }) {
  return (
    <div
      className={`mega-menu${mobile ? ' mega-menu-mobile' : ''}${open ? ' is-open' : ''}`}
      onMouseEnter={() => !mobile && onToggle(true)}
      onMouseLeave={() => !mobile && onToggle(false)}
      onBlur={(event) => {
        if (!mobile && !event.currentTarget.contains(event.relatedTarget)) onToggle(false)
      }}
    >
      <button
        className={`navigation-link mega-menu-trigger${active ? ' active' : ''}`}
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => onToggle(!open)}
        onFocus={() => !mobile && onToggle(true)}
      >
        {label}<ChevronDown size={14} aria-hidden="true" />
      </button>
      <div className="mega-menu-panel">
        <p className="mega-menu-title">{label}&apos;s Collection</p>
        {categories.map(([name, category]) => (
          <Link
            key={name}
            to={`/shop?audience=${label.toLowerCase()}&category=${encodeURIComponent(category)}`}
            onClick={onClose}
          >
            {name}
          </Link>
        ))}
      </div>
    </div>
  )
}
