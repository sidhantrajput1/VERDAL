import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BadgePercent, Bell, ChevronDown, Gift, Heart, LogOut, MapPin, Package, PanelLeftClose, PanelLeftOpen, Sparkles, WalletCards, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'
import SEO from '../components/SEO'
import GoogleAddressPicker from '../components/GoogleAddressPicker'
import ProductCard from '../components/ProductCard'
import { useProducts } from '../hooks/useProducts'
import { useShop } from '../context/ShopContext'
import { businessDetails } from '../config/business'
import { accountOptions } from '../config/accountOptions'
import { clearAuthSession, getAuthToken } from '../auth/session'

const orderStatusLabels = {
  pending_payment: 'Payment pending',
  pending_confirmation: 'Awaiting confirmation',
  placed: 'Order confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
}

const orderStatusDescriptions = {
  pending_payment: 'Payment is awaiting confirmation.',
  pending_confirmation: 'Your order request is awaiting confirmation.',
  placed: 'Your order has been confirmed.',
  processing: 'Your order is being prepared.',
  shipped: 'VERDEL has marked your order as shipped.',
  delivered: 'VERDEL has marked your order as delivered.',
  cancelled: 'This order has been cancelled.',
  refunded: 'This order has been refunded.',
}

const formatOrderMoney = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`
const formatOrderDate = (value) => {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Date unavailable'
}

function getOrderTimeline(order) {
  const events = Array.isArray(order.statusHistory) ? [...order.statusHistory] : []
  if (!events.length) {
    events.push({
      status: order.status,
      occurredAt: order.status === 'delivered' && order.deliveredAt ? order.deliveredAt : order.updatedAt || order.createdAt,
    })
  } else if (events[events.length - 1].status !== order.status) {
    events.push({ status: order.status, occurredAt: order.updatedAt || order.createdAt })
  }
  return events
}

export function About() {
  return (
    <main>
      <SEO title="About VERDEL | Everyday Essentials" description="Learn about VERDEL's thoughtful design, everyday comfort, and honest value philosophy." />
      <section className="about-hero"><p className="eyebrow">The VERDEL Story</p><h1>Less, But Better.</h1><p>Rooted in Nature. Made for Everyday.</p></section>
      <section className="about-story">
        <img src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=85" alt="Clothing selected for everyday wear" loading="lazy" />
        <div><p className="eyebrow">Why VERDEL</p><h2>Made with intention.</h2><p>At VERDEL, we believe everyday clothing should be simple, comfortable, and timeless. Inspired by nature and minimalist design, we create versatile essentials that fit naturally into your everyday life.</p><p>We focus on thoughtful designs, honest fabric information, comfortable fits, and fair pricing. No unnecessary complexity. Just clothing made for everyday living.</p></div>
      </section>
      <section className="brand-principles">
        <article><span>01</span><h2>Thoughtful Design</h2><p>Simple pieces that never go out of style.</p></article>
        <article><span>02</span><h2>Everyday Comfort</h2><p>Clothing designed for regular use.</p></article>
        <article><span>03</span><h2>Honest Value</h2><p>Clear fabric details and transparent pricing.</p></article>
      </section>
      <div className="about-cta"><Link className="button primary" to="/shop">Explore Our Collection</Link></div>
    </main>
  )
}

export function Contact() {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    const formElement = event.currentTarget
    setSubmitting(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const { data } = await api.post('/contact', Object.fromEntries(form.entries()))
      setSent(true)
      toast.success(data.message)
      formElement.reset()
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Your message could not be sent.'
      setError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="content-page">
      <SEO title="Contact VERDEL | Customer Support" description="Contact VERDEL customer support or send a message using the contact form." />
      <p className="eyebrow">Customer Care</p><h1>We are here to help.</h1>
      <div className="contact-layout">
        <form className="contact-form" onSubmit={submit}>
          <label>Name<input name="name" required maxLength={120} autoComplete="name" placeholder="Your name" /></label>
          <label>Email<input name="email" required type="email" autoComplete="email" placeholder="you@example.com" /></label>
          <label>Message<textarea name="message" required minLength={10} maxLength={3000} rows="5" placeholder="How can we help?" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {sent && <p className="success-message" role="status">Your message was received.</p>}
          <button className="button primary" type="submit" disabled={submitting}>{submitting ? 'Sending…' : 'Send Message'}</button>
        </form>
        <aside><h3>Contact</h3>{businessDetails.email ? <p><a href={`mailto:${businessDetails.email}`}>{businessDetails.email}</a></p> : <p>Business email is not configured.</p>}{businessDetails.phone ? <p><a href={`tel:${businessDetails.phone}`}>{businessDetails.phone}</a></p> : <p>Support phone is not configured.</p>}{businessDetails.address && <p>{businessDetails.address}</p>}<h3>Policies</h3><Link to="/policies/shipping">Shipping</Link><Link to="/policies/exchanges">Returns & Exchanges</Link><Link to="/policies/grievance">Grievance Officer Details</Link></aside>
      </div>
    </main>
  )
}

export function Account() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const activeTab = accountOptions.some(({ id }) => id === requestedTab) ? requestedTab : 'profile'
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [profile, setProfile] = useState(null)
  const { token } = useShop()
  const [profileLoading, setProfileLoading] = useState(Boolean(token))
  const [profileError, setProfileError] = useState('')
  const [profileToken, setProfileToken] = useState(null)
  const [profileRequest, setProfileRequest] = useState(0)
  const [profileEditing, setProfileEditing] = useState('')
  const [profileDraft, setProfileDraft] = useState({ firstName: '', lastName: '', gender: '', email: '', mobile: '' })
  const [profileSaving, setProfileSaving] = useState(false)
  const [addressForm, setAddressForm] = useState(null)
  const [addressSaving, setAddressSaving] = useState(false)
  const [notificationSaving, setNotificationSaving] = useState(false)
  const [ordersResult, setOrdersResult] = useState(null)
  const [expandedOrderId, setExpandedOrderId] = useState(null)
  const navigate = useNavigate()
  const currentOrdersResult = ordersResult?.token === token ? ordersResult : null
  const orders = currentOrdersResult?.orders || []
  const ordersLoading = activeTab === 'orders' && !currentOrdersResult
  const ordersError = currentOrdersResult?.error || ''
  const activeAccountOption = accountOptions.find(({ id }) => id === activeTab) || accountOptions[0]
  const ActiveAccountIcon = activeAccountOption.Icon
  const selectAccountTab = (id) => {
    setSearchParams(id === 'profile' ? {} : { tab: id }, { replace: true })
    setMobileMenuOpen(false)
  }

  useEffect(() => {
    if (!token) return undefined
    let active = true
    api.get('/auth/me')
      .then(({ data }) => {
        if (!active) return
        setProfile(data)
        setProfileToken(token)
        localStorage.setItem('verdel-user', JSON.stringify(data))
        const savedChoice = localStorage.getItem('verdel-notification-choice')
        if (!data.notificationConsentAt && savedChoice) {
          api.patch('/auth/me/notifications', { allowed: savedChoice === 'allowed' })
            .then(({ data: preference }) => {
              if (!active) return
              setProfile((current) => ({ ...current, ...preference }))
              localStorage.setItem('verdel-user', JSON.stringify({ ...data, ...preference }))
            })
            .catch((requestError) => toast.error(requestError.response?.data?.message || 'Notification preference could not be saved to your account.'))
        }
      })
      .catch((requestError) => {
        if (!active) return
        setProfileError(requestError.response?.data?.message || 'Profile details could not be loaded.')
        if ([401, 404].includes(requestError.response?.status)) {
          clearAuthSession()
          setProfile(null)
          setProfileToken(null)
        }
      })
      .finally(() => { if (active) setProfileLoading(false) })
    return () => { active = false }
  }, [token, profileRequest])

  useEffect(() => {
    if (!token || activeTab !== 'orders') return undefined
    let active = true
    api.get('/orders/my')
      .then(({ data }) => { if (active) setOrdersResult({ token, orders: data, error: '' }) })
      .catch((requestError) => {
        if (active) setOrdersResult({ token, orders: [], error: requestError.response?.data?.message || 'Orders could not be loaded.' })
      })
    return () => { active = false }
  }, [token, activeTab])

  const signOut = () => {
    clearAuthSession()
    navigate('/')
    toast.success('You have been signed out.')
  }

  const editProfileSection = (section) => {
    const nameParts = (profile?.name || '').trim().split(/\s+/)
    setProfileDraft({
      firstName: profile?.firstName || nameParts[0] || '',
      lastName: profile?.lastName || nameParts.slice(1).join(' '),
      gender: profile?.gender || '',
      email: profile?.email || '',
      mobile: profile?.mobile || '',
    })
    setProfileEditing(section)
  }

  const saveProfile = async (event) => {
    event.preventDefault()
    setProfileSaving(true)
    try {
      const { data } = await api.put('/auth/me', profileDraft)
      setProfile(data)
      localStorage.setItem('verdel-user', JSON.stringify(data))
      setProfileEditing(false)
      toast.success('Profile details updated.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Profile details could not be updated.')
    } finally {
      setProfileSaving(false)
    }
  }

  const openAddressForm = (address) => setAddressForm(address ? {
    _id: address._id,
    label: address.label || 'Home',
    fullName: address.fullName || '',
    mobile: address.mobile || '',
    address: address.address || '',
    locality: address.locality || '',
    city: address.city || '',
    state: address.state || '',
    pinCode: address.pinCode || '',
    landmark: address.landmark || '',
    alternatePhone: address.alternatePhone || '',
    location: address.location ? { lat: address.location.lat, lng: address.location.lng } : null,
  } : {
    label: 'Home',
    fullName: profile?.name || '',
    mobile: profile?.mobile || '',
    address: '',
    locality: '',
    city: '',
    state: '',
    pinCode: '',
    landmark: '',
    alternatePhone: '',
    location: null,
  })

  const saveAddress = async (event) => {
    event.preventDefault()
    if (!addressForm) return
    setAddressSaving(true)
    try {
      const endpoint = addressForm._id ? `/auth/me/addresses/${addressForm._id}` : '/auth/me/addresses'
      const method = addressForm._id ? 'put' : 'post'
      const { data } = await api[method](endpoint, addressForm)
      setProfile(data)
      localStorage.setItem('verdel-user', JSON.stringify(data))
      setAddressForm(null)
      toast.success(addressForm._id ? 'Address updated.' : 'Address saved.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Address could not be saved.')
    } finally {
      setAddressSaving(false)
    }
  }

  const deleteAddress = async (address) => {
    if (!window.confirm(`Remove the saved address for ${address.fullName}?`)) return
    try {
      const { data } = await api.delete(`/auth/me/addresses/${address._id}`)
      setProfile(data)
      localStorage.setItem('verdel-user', JSON.stringify(data))
      toast.success('Saved address removed.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Address could not be removed.')
    }
  }

  const setNotificationPreference = async (enabled) => {
    setNotificationSaving(true)
    try {
      let allowed = enabled
      if (enabled) {
        if (!('Notification' in window)) {
          toast.error('Browser notifications are not supported here.')
          return
        }
        if (Notification.permission !== 'granted') {
          allowed = await Notification.requestPermission() === 'granted'
        }
      }
      const { data } = await api.patch('/auth/me/notifications', { allowed })
      setProfile((current) => ({ ...current, ...data }))
      localStorage.setItem('verdel-notification-choice', allowed ? 'allowed' : 'denied')
      localStorage.setItem('verdel-notifications-enabled', String(allowed))
      toast.success(allowed ? 'Browser notification permission enabled.' : 'Notifications turned off for this account.')
      if (enabled && !allowed) toast('To allow notifications, change this site’s permission in your browser settings.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Notification preference could not be saved.')
    } finally {
      setNotificationSaving(false)
    }
  }

  if (!token) return (
    <main className="account-page account-signed-out">
      <section><p className="eyebrow">My Account</p><h1>Sign in to view your profile.</h1><p>Your profile and order history are available after you sign in.</p><Link className="button primary" to="/auth">Sign In</Link></section>
    </main>
  )

  if (profileLoading || profileToken !== token) return (
    <main className="account-page account-signed-out">
      <section>
        <p className="eyebrow">My Account</p>
        <h1>{profileError ? 'We could not verify your account.' : 'Checking your account…'}</h1>
        {profileError && <><p className="form-error" role="alert">{profileError}</p><button className="button primary" type="button" onClick={() => { setProfileError(''); setProfileLoading(true); setProfileRequest((current) => current + 1) }}>Try Again</button></>}
        {!profileError && <p className="account-loading" role="status">Your account details will appear after sign-in is verified.</p>}
      </section>
    </main>
  )

  return (
    <main className={`account-page${sidebarCollapsed ? ' account-sidebar-collapsed' : ''}`}>
      <aside>
        <div className="account-sidebar-heading">
          <div>
            <h2>My Account</h2>
            <p className="account-sidebar-name">{profile?.name || 'VERDEL customer'}</p>
          </div>
          <button
            type="button"
            className="account-mobile-menu-toggle"
            aria-label={mobileMenuOpen ? 'Close account navigation' : `Open account navigation. ${activeAccountOption.label} selected`}
            aria-expanded={mobileMenuOpen}
            aria-controls="account-sidebar-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            <ActiveAccountIcon size={17} aria-hidden="true" />
            <span>{activeAccountOption.label}</span>
            <ChevronDown className={mobileMenuOpen ? 'is-open' : ''} size={16} aria-hidden="true" />
          </button>
        </div>
        <nav id="account-sidebar-navigation" className={`account-menu${mobileMenuOpen ? ' is-mobile-open' : ''}`} aria-label="Account options">
          {accountOptions.map(({ id, label, Icon }) => id === 'profile' ? (
            <div className="account-profile-menu-row" key={id}>
              <button
                type="button"
                className={`account-menu-item${activeTab === id ? ' active' : ''}`}
                aria-label={label}
                title={sidebarCollapsed ? label : undefined}
                onClick={() => selectAccountTab(id)}
              >
                <Icon size={18} aria-hidden="true" /><span>{label}</span>
              </button>
              <button
                type="button"
                className="account-sidebar-toggle"
                aria-label={sidebarCollapsed ? 'Expand account sidebar' : 'Collapse account sidebar'}
                aria-expanded={!sidebarCollapsed}
                aria-controls="account-sidebar-navigation"
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              </button>
            </div>
          ) : id === 'wishlist' ? (
            <Link className="account-sidebar-link account-menu-item" to="/wishlist" key={id} aria-label={label} title={sidebarCollapsed ? label : undefined} onClick={() => setMobileMenuOpen(false)}>
              <Icon size={18} aria-hidden="true" /><span>{label}</span>
            </Link>
          ) : (
            <button
              type="button"
              key={id}
              className={`account-menu-item${activeTab === id ? ' active' : ''}`}
              aria-label={label}
              title={sidebarCollapsed ? label : undefined}
              onClick={() => selectAccountTab(id)}
            >
              <Icon size={18} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
          <button type="button" className="account-sign-out account-menu-item" aria-label="Logout" title={sidebarCollapsed ? 'Logout' : undefined} onClick={signOut}>
            <LogOut size={18} aria-hidden="true" /><span>Logout</span>
          </button>
        </nav>
      </aside>
      <section>
        {activeTab === 'profile' ? (
          <>
            <p className="eyebrow">Your VERDEL Account</p><h1>Personal Details</h1>
            {profileLoading ? <p className="account-loading" role="status">Loading your profile…</p> : profileError ? <p className="form-error" role="alert">{profileError}</p> : profile && (
              <>
                <div className="account-profile-settings">
                <section className="account-settings-section">
                  <div className="account-settings-heading"><h2>Personal Information</h2><button type="button" className="account-text-button" onClick={() => editProfileSection('personal')} aria-label="Edit personal information">Edit</button></div>
                  {profileEditing === 'personal' ? (
                    <form className="account-settings-form" onSubmit={saveProfile}>
                      <div className="account-profile-name-fields">
                        <label>First Name<input required maxLength={60} autoComplete="given-name" value={profileDraft.firstName} onChange={(event) => setProfileDraft((current) => ({ ...current, firstName: event.target.value }))} /></label>
                        <label>Last Name<input maxLength={60} autoComplete="family-name" value={profileDraft.lastName} onChange={(event) => setProfileDraft((current) => ({ ...current, lastName: event.target.value }))} /></label>
                      </div>
                      <fieldset className="account-gender-fieldset">
                        <legend>Your Gender</legend>
                        {[
                          ['male', 'Male'],
                          ['female', 'Female'],
                          ['other', 'Other'],
                          ['prefer_not_to_say', 'Prefer not to say'],
                        ].map(([value, label]) => <label key={value}><input type="radio" name="profileGender" value={value} checked={profileDraft.gender === value} onChange={() => setProfileDraft((current) => ({ ...current, gender: value }))} />{label}</label>)}
                      </fieldset>
                      <div className="account-settings-actions"><button type="button" className="account-text-button" onClick={() => setProfileEditing('')} disabled={profileSaving}>Cancel</button><button type="submit" className="button primary" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save'}</button></div>
                    </form>
                  ) : (
                    <>
                      <div className="account-profile-name-fields">
                        <input aria-label="First name" readOnly value={profile.firstName || profile.name.split(/\s+/)[0] || ''} />
                        <input aria-label="Last name" readOnly value={profile.lastName || profile.name.split(/\s+/).slice(1).join(' ')} />
                      </div>
                      <div className="account-gender-display"><span>Your Gender</span><strong>{profile.gender ? profile.gender.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Not specified'}</strong></div>
                    </>
                  )}
                </section>
                <section className="account-settings-section">
                  <div className="account-settings-heading"><h2>Email Address</h2><button type="button" className="account-text-button" onClick={() => editProfileSection('email')} aria-label="Edit email address">Edit</button></div>
                  {profileEditing === 'email' ? (
                    <form className="account-settings-form" onSubmit={saveProfile}>
                      <label>Email Address<input type="email" required maxLength={254} autoComplete="email" value={profileDraft.email} onChange={(event) => setProfileDraft((current) => ({ ...current, email: event.target.value }))} /></label>
                      <div className="account-settings-actions"><button type="button" className="account-text-button" onClick={() => setProfileEditing('')} disabled={profileSaving}>Cancel</button><button type="submit" className="button primary" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save'}</button></div>
                    </form>
                  ) : <input className="account-readonly-field" aria-label="Email address" readOnly value={profile.email} />}
                </section>
                <section className="account-settings-section">
                  <div className="account-settings-heading"><h2>Mobile Number</h2><button type="button" className="account-text-button" onClick={() => editProfileSection('mobile')} aria-label="Edit mobile number">Edit</button></div>
                  {profileEditing === 'mobile' ? (
                    <form className="account-settings-form" onSubmit={saveProfile}>
                      <label>Mobile Number<input type="tel" inputMode="tel" pattern="(\+91)?[6-9][0-9]{9}" autoComplete="tel" maxLength={13} value={profileDraft.mobile} onChange={(event) => setProfileDraft((current) => ({ ...current, mobile: event.target.value }))} placeholder="+91 98765 43210" /></label>
                      <div className="account-settings-actions"><button type="button" className="account-text-button" onClick={() => setProfileEditing('')} disabled={profileSaving}>Cancel</button><button type="submit" className="button primary" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save'}</button></div>
                    </form>
                  ) : <input className="account-readonly-field" aria-label="Mobile number" readOnly value={profile.mobile || 'Not added'} />}
                </section>
                <section className="account-faqs">
                  <h2>FAQs</h2>
                  <h3>What happens when I update my email address or mobile number?</h3>
                  <p>Your updated email address becomes your login email. Your mobile number is saved to your profile; delivery messages use the number entered for each order. Existing orders are not changed.</p>
                </section>
                </div>
              </>
            )}
          </>
        ) : activeTab === 'addresses' ? (
          <>
            <div className="account-section-title"><div><p className="eyebrow">Your VERDEL Account</p><h1>Saved Addresses</h1></div><button type="button" className="button primary" onClick={() => openAddressForm(null)}>Add Address</button></div>
            {profileLoading ? <p className="account-loading" role="status">Loading your saved addresses…</p> : profileError ? <p className="form-error" role="alert">{profileError}</p> : profile?.addresses?.length ? (
              <div className="account-address-grid">{profile.addresses.map((address) => (
                <article key={address._id}><h3><MapPin size={16} /> {address.label || 'Delivery Address'}</h3><p>{address.fullName}</p><p>{address.mobile}{address.alternatePhone ? ` · Alt: ${address.alternatePhone}` : ''}</p><p>{[address.address, address.locality, address.landmark && `Landmark: ${address.landmark}`, address.city, address.state, address.pinCode].filter(Boolean).join(', ')}</p>{address.location && <a className="account-map-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address.location.lat},${address.location.lng}`)}`} target="_blank" rel="noreferrer">View on map</a>}<div className="account-address-actions"><button type="button" className="admin-secondary-button" onClick={() => openAddressForm(address)}>Edit</button><button type="button" className="admin-secondary-button" onClick={() => deleteAddress(address)}>Remove</button></div></article>
              ))}</div>
            ) : <div className="account-empty"><MapPin size={30} /><h3>No saved addresses</h3><p>Add an address here to keep it on your profile for later.</p><button className="button primary" type="button" onClick={() => openAddressForm(null)}>Add Address</button></div>}
            {addressForm && <form className="account-address-form" onSubmit={saveAddress}>
              <h2>{addressForm._id ? 'Edit Address' : 'Add Address'}</h2>
              <GoogleAddressPicker
                key={addressForm._id || 'new'}
                initialLocation={addressForm.location}
                onAddressSelected={(selected) => setAddressForm((current) => ({ ...current, ...selected }))}
              />
              <fieldset className="address-type-options">
                <legend>Save address as</legend>
                {['Home', 'Work'].map((label) => <label key={label}><input type="radio" name="address-label" value={label} checked={addressForm.label === label} onChange={() => setAddressForm((current) => ({ ...current, label }))} /> {label}</label>)}
              </fieldset>
              <div className="account-address-fields">
                <label>Full Name<input required maxLength={120} value={addressForm.fullName} onChange={(event) => setAddressForm((current) => ({ ...current, fullName: event.target.value }))} /></label>
                <label>Mobile Number<input required type="tel" inputMode="tel" pattern="(\+91)?[6-9][0-9]{9}" value={addressForm.mobile} onChange={(event) => setAddressForm((current) => ({ ...current, mobile: event.target.value }))} /></label>
                <label>PIN Code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={addressForm.pinCode} onChange={(event) => setAddressForm((current) => ({ ...current, pinCode: event.target.value }))} /></label>
                <label>Locality / Area<input maxLength={100} value={addressForm.locality} onChange={(event) => setAddressForm((current) => ({ ...current, locality: event.target.value }))} /></label>
                <label className="account-address-wide">House No., Building, Street<input required maxLength={500} value={addressForm.address} onChange={(event) => setAddressForm((current) => ({ ...current, address: event.target.value }))} /></label>
                <label>City<input required maxLength={100} value={addressForm.city} onChange={(event) => setAddressForm((current) => ({ ...current, city: event.target.value }))} /></label>
                <label>State<input required maxLength={100} value={addressForm.state} onChange={(event) => setAddressForm((current) => ({ ...current, state: event.target.value }))} /></label>
                <label>Landmark<input maxLength={200} value={addressForm.landmark} onChange={(event) => setAddressForm((current) => ({ ...current, landmark: event.target.value }))} /></label>
                <label>Alternate Phone Number<input type="tel" inputMode="tel" pattern="(\+91)?[6-9][0-9]{9}" value={addressForm.alternatePhone} onChange={(event) => setAddressForm((current) => ({ ...current, alternatePhone: event.target.value }))} /></label>
              </div>
              <div className="account-address-form-actions"><button type="button" className="admin-secondary-button" onClick={() => setAddressForm(null)} disabled={addressSaving}>Cancel</button><button type="submit" className="button primary" disabled={addressSaving}>{addressSaving ? 'Saving…' : 'Save Address'}</button></div>
            </form>}
          </>
        ) : activeTab === 'orders' ? (
          <>
            <p className="eyebrow">Welcome back{profile?.name ? `, ${profile.name}` : ''}</p><h1>My Orders</h1>
            {ordersLoading ? <p className="account-loading" role="status">Loading your orders…</p> : ordersError ? <p className="form-error" role="alert">{ordersError}</p> : orders.length ? (
              <div className="account-order-list">{orders.map((order) => {
                const isExpanded = expandedOrderId === order._id
                const isActive = !['delivered', 'cancelled', 'refunded'].includes(order.status)
                const timeline = getOrderTimeline(order)
                const couponCodes = order.couponCodes?.length ? order.couponCodes : order.couponCode ? [order.couponCode] : []
                return (
                  <article className={`account-order-card${isActive ? ' is-active' : ''}`} key={order._id}>
                    <div className="account-order-summary">
                      <div>
                        <span className="eyebrow">{order.orderNumber || 'VERDEL Order'}{isActive && <span className="account-current-order">Current order</span>}</span>
                        <p>Placed {formatOrderDate(order.createdAt)}</p>
                      </div>
                      <span className={`admin-status status-${order.status}`}>{orderStatusLabels[order.status] || order.status?.replaceAll('_', ' ')}</span>
                      <strong>{formatOrderMoney(order.total)}</strong>
                    </div>
                    <button
                      className="account-order-toggle"
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedOrderId(isExpanded ? null : order._id)}
                    >
                      {isExpanded ? 'Hide order details' : isActive ? 'Track order & view details' : 'View order details'}
                      <ChevronDown size={16} aria-hidden="true" />
                    </button>
                    {isExpanded && (
                      <div className="account-order-details" id={`order-details-${order._id}`}>
                        <section className="account-order-timeline" aria-label={`Tracking timeline for ${order.orderNumber || 'order'}`}>
                          <h2>Order journey</h2>
                          <ol>
                            {timeline.map((event, index) => (
                              <li className={index === timeline.length - 1 ? 'is-latest' : ''} key={`${event.status}-${event.occurredAt || index}-${index}`}>
                                <span className="account-timeline-marker" aria-hidden="true" />
                                <div>
                                  <strong>{orderStatusLabels[event.status] || event.status?.replaceAll('_', ' ')}</strong>
                                  <p>{orderStatusDescriptions[event.status] || 'Your order status was updated.'}</p>
                                  <time>{formatOrderDate(event.occurredAt)}</time>
                                </div>
                              </li>
                            ))}
                          </ol>
                          {order.hasShipment && <Link className="account-tracking-link" to={`/account/orders/${order._id}/tracking`}>View live shipment tracking</Link>}
                        </section>
                        <div className="account-order-details-grid">
                          <section>
                            <h2>Items</h2>
                            <ul className="account-order-items">
                              {(order.items || []).map((item, index) => (
                                <li key={`${item.product || item.name}-${index}`}>
                                  <span>{item.name || 'VERDEL item'}<small>{[item.size, item.color].filter(Boolean).join(' · ') || 'Standard'} · Qty {item.quantity}</small></span>
                                  <strong>{formatOrderMoney(Number(item.price || 0) * Number(item.quantity || 0))}</strong>
                                </li>
                              ))}
                            </ul>
                          </section>
                          <section>
                            <h2>Delivery address</h2>
                            <p>{order.shippingAddress?.fullName || order.buyer?.name || 'Customer'}</p>
                            <p>{[order.shippingAddress?.address, order.shippingAddress?.locality, order.shippingAddress?.landmark].filter(Boolean).join(', ')}</p>
                            <p>{[order.shippingAddress?.city, order.shippingAddress?.state, order.shippingAddress?.pinCode].filter(Boolean).join(', ')}</p>
                            {(order.shippingAddress?.mobile || order.buyer?.mobile) && <p>Phone: {order.shippingAddress?.mobile || order.buyer?.mobile}</p>}
                          </section>
                          <section>
                            <h2>Payment</h2>
                            <p>{order.paymentMethod === 'cod' ? 'Cash on delivery' : order.paymentMethod === 'razorpay' ? 'Online payment' : 'WhatsApp order request'}</p>
                            <p>Payment status: <strong>{order.paymentStatus || 'pending'}</strong></p>
                            {couponCodes.length > 0 && <p>Coupon{couponCodes.length > 1 ? 's' : ''}: {couponCodes.join(' + ')}</p>}
                            {order.supercoinsRedeemed > 0 && <p>Supercoins used: {order.supercoinsRedeemed} ({formatOrderMoney(order.supercoinDiscount)})</p>}
                            {order.supercoinsEarned > 0 && <p>Supercoins earned: {order.supercoinsEarned}{order.supercoinsAwardedAt ? '' : ' (awarded after successful delivery)'}</p>}
                            {order.membershipFreeShipping && <p>VERDEL membership free shipping applied</p>}
                          </section>
                          <section className="account-order-total">
                            <h2>Price details</h2>
                            <p><span>Subtotal</span><strong>{formatOrderMoney(order.subtotal)}</strong></p>
                            <p><span>Shipping</span><strong>{formatOrderMoney(order.shippingCharge)}</strong></p>
                            <p><span>Discount</span><strong>−{formatOrderMoney(order.discount)}</strong></p>
                            {order.supercoinDiscount > 0 && <p><span>Supercoin discount</span><strong>−{formatOrderMoney(order.supercoinDiscount)}</strong></p>}
                            <p className="account-order-grand-total"><span>{order.paymentStatus === 'paid' ? 'Total paid' : 'Total due'}</span><strong>{formatOrderMoney(order.total)}</strong></p>
                          </section>
                        </div>
                      </div>
                    )}
                  </article>
                )
              })}</div>
            ) : (
              <div className="account-empty"><Package size={32} /><h3>No orders yet</h3><p>When you place an order, it will appear here.</p><Link className="button primary" to="/shop">Start Shopping</Link></div>
            )}
          </>
        ) : activeTab === 'notifications' ? (
          <>
            <p className="eyebrow">Your VERDEL Account</p><h1>Notifications</h1>
            {profileLoading ? <p className="account-loading" role="status">Loading notification preference…</p> : profileError ? <p className="form-error" role="alert">{profileError}</p> : (
              <section className="account-notification-setting">
                <div><h2>Browser notification permission</h2><p>Choose whether this account may request browser notifications. Your browser controls the final permission.</p></div>
                <label className="account-notification-toggle"><span>{profile?.notificationAllowed ? 'Allowed' : 'Not allowed'}</span><input type="checkbox" checked={Boolean(profile?.notificationAllowed)} disabled={notificationSaving} onChange={(event) => setNotificationPreference(event.target.checked)} /><i aria-hidden="true" /></label>
                {!('Notification' in window) && <p className="account-inline-note">This browser does not support web notifications.</p>}
                {('Notification' in window) && Notification.permission === 'denied' && <p className="account-inline-note">Notifications are blocked in browser settings. Change this site’s permission there before enabling them here.</p>}
                <p className="account-inline-note">This saves your consent preference. VERDEL has not configured push-alert delivery yet.</p>
              </section>
            )}
          </>
        ) : (
          <>
            <p className="eyebrow">Your VERDEL Account</p>
            <h1>{accountOptions.find((option) => option.id === activeTab)?.label}</h1>
            <div className="account-feature-note">
              {activeTab === 'coupons' && <><BadgePercent size={30} /><h2>Coupon codes at checkout</h2><p>Available VERDEL offers and festival promotions appear at checkout. Enter a code to check your savings.</p><Link className="button primary" to="/checkout">View Offers</Link></>}
              {activeTab === 'supercoin' && <><Zap size={30} /><p className="eyebrow">Your rewards balance</p><h2>{Number(profile?.supercoinBalance || 0)} Supercoins · ₹{Number(profile?.supercoinBalance || 0) * 2}</h2><p>Each Supercoin is worth ₹2 at checkout. Earn 1 coin for every complete ₹100 spent after discounts, excluding shipping.</p><p>Prepaid orders earn coins after payment is verified. Cash-on-delivery orders earn coins after delivery.</p><Link className="button primary" to="/shop">Shop Now</Link></>}
              {activeTab === 'membership' && <>
                <Sparkles size={30} />
                <p className="eyebrow">VERDEL Membership</p>
                <h2>{profile?.membershipActive ? 'Your membership is active' : 'Earn complimentary membership'}</h2>
                {profile?.membershipActive
                  ? <p>Free delivery and shipping on every order through {new Date(profile.membershipExpiresAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })}. No extra membership fee.</p>
                  : <p>{Math.min(15, profile?.membershipQualifyingUnits || 0)} of 15 delivered products completed in the last 12 months. Reach 15 to unlock six months of free delivery and shipping, with no extra cost.</p>}
                <Link className="button primary" to="/shop">{profile?.membershipActive ? 'Shop with free shipping' : 'Continue Shopping'}</Link>
              </>}
              {activeTab === 'wallet' && <><WalletCards size={30} /><h2>No saved payment methods</h2><p>Payment details are handled securely by the payment provider and are not saved in your VERDEL profile.</p></>}
              {activeTab === 'gift-cards' && <><Gift size={30} /><h2>Gift cards are not available yet</h2><p>Gift card purchases and balances are not configured for VERDEL.</p></>}
            </div>
          </>
        )}
      </section>
    </main>
  )
}

export function NotificationConsentPrompt() {
  const [visible, setVisible] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    let timer
    const showPrompt = () => {
      if (active && !localStorage.getItem('verdel-notification-choice')) {
        timer = window.setTimeout(() => setVisible(true), 900)
      }
    }

    if (localStorage.getItem('verdel-notification-choice')) return () => { active = false }
    if (!('Notification' in window) || Notification.permission === 'denied') {
      localStorage.setItem('verdel-notification-choice', 'denied')
      localStorage.setItem('verdel-notifications-enabled', 'false')
      return () => { active = false }
    }

    const token = getAuthToken()
    if (token) {
      api.get('/auth/me').then(({ data }) => {
        if (!active) return
        if (data.notificationConsentAt) {
          const choice = data.notificationAllowed ? 'allowed' : 'denied'
          localStorage.setItem('verdel-notification-choice', choice)
          localStorage.setItem('verdel-notifications-enabled', String(data.notificationAllowed))
        } else {
          showPrompt()
        }
      }).catch((error) => {
        if (active) {
          toast.error(error.response?.data?.message || 'Your notification preference could not be checked.')
          showPrompt()
        }
      })
    } else {
      showPrompt()
    }

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [])

  const choose = async (choice) => {
    setSaving(true)
    try {
      let allowed = choice === 'allowed'
      if (allowed && Notification.permission !== 'granted') {
        allowed = await Notification.requestPermission() === 'granted'
      }
      const selectedChoice = allowed ? 'allowed' : 'denied'
      localStorage.setItem('verdel-notification-choice', selectedChoice)
      localStorage.setItem('verdel-notifications-enabled', String(allowed))
      if (getAuthToken()) {
        await api.patch('/auth/me/notifications', { allowed })
      }
      setVisible(false)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Your notification preference could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  if (!visible) return null
  return (
    <div className="notification-consent-backdrop">
      <section className="notification-consent" role="dialog" aria-modal="true" aria-labelledby="notification-consent-title">
        <Bell size={24} aria-hidden="true" />
        <p className="eyebrow">Stay in the know</p>
        <h2 id="notification-consent-title">Allow browser notifications?</h2>
        <p>Choose whether VERDEL may ask your browser for notification permission. You can change this preference in your account later.</p>
        <div><button type="button" className="admin-secondary-button" onClick={() => choose('denied')} disabled={saving}>Not now</button><button type="button" className="button primary" onClick={() => choose('allowed')} disabled={saving}>{saving ? 'Saving…' : 'Allow notifications'}</button></div>
      </section>
    </div>
  )
}

export function Wishlist() {
  const { wishlist } = useShop()
  const { products, loading, error } = useProducts({ limit: 48, sort: 'newest' })
  const savedProducts = products.filter((product) => wishlist.includes(product.id))
  if (!savedProducts.length) {
    return <main className="empty-page"><SEO title="Wishlist | VERDEL India" description="View your saved VERDEL essentials." /><Heart size={32} /><p className="eyebrow">Saved Pieces</p><h1>Your Wishlist</h1>{loading ? <p>Loading saved products…</p> : <p>{error || 'Save the pieces you love for later.'}</p>}<Link className="button primary" to="/shop">Explore Collection</Link></main>
  }
  return <main className="section wishlist-page"><SEO title="Wishlist | VERDEL India" description="View your saved VERDEL essentials." /><div className="section-heading"><div><p className="eyebrow">Saved Pieces</p><h2>Your Wishlist</h2></div></div><div className="product-grid">{savedProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div></main>
}

export function SizeGuide() {
  return (
    <main className="content-page size-guide-page">
      <p className="eyebrow">Find Your Fit</p>
      <h1>Size Guide</h1>
      <p>Use this guide to find a comfortable fit. Measurements are in inches.</p>
      <div className="size-guide-table" role="table" aria-label="T-shirt size guide">
        <div role="row"><strong role="columnheader">Size</strong><strong role="columnheader">Chest</strong><strong role="columnheader">Shoulder</strong><strong role="columnheader">Length</strong></div>
        {[
          ['S', '38', '17', '26'],
          ['M', '40', '18', '27'],
          ['L', '42', '19', '28'],
          ['XL', '44', '20', '29'],
          ['XXL', '46', '21', '30'],
        ].map((row) => <div role="row" key={row[0]}>{row.map((value) => <span role="cell" key={value}>{value}</span>)}</div>)}
      </div>
      <p className="size-guide-note">For a relaxed fit, consider sizing up. Measurements may vary slightly by style.</p>
    </main>
  )
}
