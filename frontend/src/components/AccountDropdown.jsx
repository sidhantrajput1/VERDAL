import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { accountOptions } from '../config/accountOptions'
import { clearAuthSession } from '../auth/session'

export default function AccountDropdown({ token }) {
  const [open, setOpen] = useState(false)
  const wrapper = useRef(null)
  const trigger = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return undefined
    const closeOutside = (event) => {
      if (!wrapper.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  if (!token) {
    return (
      <Link className="header-icon-button profile-icon-button" to="/auth" aria-label="Sign in" title="Sign in">
        <UserRound size={20} strokeWidth={1.7} />
      </Link>
    )
  }

  const closeMenu = () => setOpen(false)
  const signOut = () => {
    closeMenu()
    clearAuthSession()
    navigate('/')
    toast.success('You have been signed out.')
  }

  return (
    <div
      className={`profile-menu-wrap${open ? ' is-open' : ''}`}
      ref={wrapper}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setOpen(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setOpen(false)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={trigger}
        className="header-icon-button profile-icon-button"
        type="button"
        aria-label="Account options"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="header-account-menu"
        title="My account"
        onClick={() => setOpen(true)}
      >
        <UserRound size={20} strokeWidth={1.7} />
      </button>
      <div className="profile-dropdown">
        <nav id="header-account-menu" className="profile-dropdown-panel" aria-label="Account options">
          {accountOptions.map(({ id, label, Icon }) => (
            <Link
              key={id}
              to={id === 'wishlist' ? '/wishlist' : `/account?tab=${encodeURIComponent(id)}`}
              onClick={closeMenu}
            >
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
          <button type="button" className="profile-dropdown-logout" onClick={signOut}>
            <LogOut size={17} strokeWidth={1.8} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </nav>
      </div>
    </div>
  )
}
