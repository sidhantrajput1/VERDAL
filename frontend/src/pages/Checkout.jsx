import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useShop } from '../context/ShopContext'
import SEO from '../components/SEO'
import useOrderQuote from '../hooks/useOrderQuote'

const razorpayScript = 'https://checkout.razorpay.com/v1/checkout.js'
const quoteLineFor = (quote, item) => quote?.items.find((line) => (
  String(line.product) === item.id && line.size === item.size && line.color === item.color
))

function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve()
    const existing = document.querySelector(`script[src="${razorpayScript}"]`)
    if (existing) {
      existing.addEventListener('load', resolve, { once: true })
      existing.addEventListener('error', () => reject(new Error('Payment checkout could not be loaded.')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = razorpayScript
    script.async = true
    script.onload = resolve
    script.onerror = () => reject(new Error('Payment checkout could not be loaded.'))
    document.body.appendChild(script)
  })
}

export default function Checkout() {
  const { cart, clearCart, token } = useShop()
  const [paymentMethod, setPaymentMethod] = useState('razorpay')
  const [couponCode, setCouponCode] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [redeemSupercoins, setRedeemSupercoins] = useState(false)
  const [availableCoupons, setAvailableCoupons] = useState([])
  const [couponOffersError, setCouponOffersError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [completedOrder, setCompletedOrder] = useState(null)
  const [whatsappUrl, setWhatsappUrl] = useState('')
  const [error, setError] = useState('')
  const [serviceability, setServiceability] = useState({ pinCode: '', checking: false, value: null, message: '' })
  const [savedAddressResult, setSavedAddressResult] = useState(null)
  const [selectedSavedAddress, setSelectedSavedAddress] = useState({ token: null, id: '' })
  const [checkoutDetails, setCheckoutDetails] = useState({
    fullName: '', mobile: '', email: '', address: '', locality: '', city: '', state: '', pinCode: '', landmark: '', alternatePhone: '', location: null,
  })
  const currentSavedAddressResult = savedAddressResult?.token === token ? savedAddressResult : null
  const savedAddresses = currentSavedAddressResult?.addresses || []
  const savedAddressError = currentSavedAddressResult?.error || ''
  const selectedSavedAddressId = selectedSavedAddress.token === token ? selectedSavedAddress.id : ''
  const serviceabilityRequest = useRef(0)
  const orderRequestKey = useRef('')
  const orderItems = cart.map((item) => ({
    productId: item.id,
    size: item.size,
    color: item.color,
    quantity: item.quantity,
  }))
  const { quote, loading: quoteLoading, error: quoteError } = useOrderQuote(cart, couponCode, redeemSupercoins, token)

  useEffect(() => {
    let active = true
    api.get('/coupons/available')
      .then(({ data }) => { if (active) setAvailableCoupons(data || []) })
      .catch((requestError) => {
        if (!active) return
        setCouponOffersError(requestError.response?.data?.message || 'Available offers could not be loaded.')
      })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!token) return undefined
    let active = true
    api.get('/auth/me')
      .then(({ data }) => {
        if (!active) return
        setSavedAddressResult({ token, addresses: data.addresses || [], error: '' })
        setCheckoutDetails((current) => ({
          ...current,
          fullName: current.fullName || data.name || '',
          mobile: current.mobile || data.mobile || '',
          email: current.email || data.email || '',
        }))
      })
      .catch((requestError) => {
        if (active) setSavedAddressResult({
          token,
          addresses: [],
          error: requestError.response?.data?.message || 'Saved addresses could not be loaded. You can still enter an address manually.',
        })
      })
    return () => { active = false }
  }, [token])

  const createOrder = async (buyer, shippingAddress, method) => {
    const { data } = await api.post('/orders', {
      buyer,
      shippingAddress,
      paymentMethod: method,
      couponCode: couponCode.trim() || undefined,
      redeemSupercoins: method === 'whatsapp' ? false : redeemSupercoins,
      items: orderItems,
    }, { headers: { 'Idempotency-Key': orderRequestKey.current } })
    return data
  }

  const checkServiceability = async (pinCode) => {
    const normalizedPin = String(pinCode || '').trim()
    const requestId = ++serviceabilityRequest.current
    if (!/^\d{6}$/.test(normalizedPin)) {
      const message = 'Enter a valid six-digit PIN code.'
      setServiceability({ pinCode: normalizedPin, checking: false, value: null, message })
      return { serviceable: false, message }
    }
    setServiceability({ pinCode: normalizedPin, checking: true, value: null, message: 'Checking delivery availability…' })
    try {
      const { data } = await api.get(`/serviceability/${normalizedPin}`)
      const message = data.serviceable
        ? `Delivery is available for this PIN code.${data.fastestEstimatedDays ? ` Fastest courier estimate: ${data.fastestEstimatedDays} days.` : ''}`
        : 'Delivery is not available for this PIN code.'
      if (requestId === serviceabilityRequest.current) {
        setServiceability({ pinCode: normalizedPin, checking: false, value: Boolean(data.serviceable), message })
      }
      return { serviceable: Boolean(data.serviceable), message }
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'PIN-code serviceability could not be checked.'
      if (requestId === serviceabilityRequest.current) {
        setServiceability({ pinCode: normalizedPin, checking: false, value: null, message })
      }
      return { serviceable: false, message }
    }
  }

  const selectSavedAddress = (event) => {
    const addressId = event.target.value
    setSelectedSavedAddress({ token, id: addressId })
    const address = savedAddresses.find((savedAddress) => savedAddress._id === addressId)
    if (!address) {
      serviceabilityRequest.current += 1
      setServiceability({ pinCode: '', checking: false, value: null, message: '' })
      setCheckoutDetails((current) => ({
        ...current,
        address: '',
        locality: '',
        city: '',
        state: '',
        pinCode: '',
        landmark: '',
        alternatePhone: '',
        location: null,
      }))
      return
    }
    setCheckoutDetails((current) => ({
      ...current,
      fullName: address.fullName || current.fullName,
      mobile: address.mobile || current.mobile,
      address: address.address || '',
      locality: address.locality || '',
      city: address.city || '',
      state: address.state || '',
      pinCode: address.pinCode || '',
      landmark: address.landmark || '',
      alternatePhone: address.alternatePhone || '',
      location: address.location || null,
    }))
    checkServiceability(address.pinCode)
  }

  const updateCheckoutDetails = (event) => {
    const { name, value } = event.target
    setCheckoutDetails((current) => ({ ...current, [name]: value }))
    if (name === 'pinCode' && serviceability.pinCode !== value.trim()) {
      serviceabilityRequest.current += 1
      setServiceability({ pinCode: value.trim(), checking: false, value: null, message: '' })
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!quote || quoteLoading || quoteError) {
      setError(quoteError || 'Please wait while we confirm your order total.')
      return
    }
    setSubmitting(true)
    setError('')
    const buyer = {
      name: checkoutDetails.fullName.trim(),
      mobile: checkoutDetails.mobile.replace(/\s+/g, ''),
      email: checkoutDetails.email.trim(),
    }
    const shippingAddress = {
      fullName: buyer.name,
      mobile: buyer.mobile,
      address: checkoutDetails.address.trim(),
      locality: checkoutDetails.locality.trim(),
      city: checkoutDetails.city.trim(),
      state: checkoutDetails.state.trim(),
      pinCode: checkoutDetails.pinCode.trim(),
      landmark: checkoutDetails.landmark.trim(),
      alternatePhone: checkoutDetails.alternatePhone.replace(/\s+/g, ''),
      location: checkoutDetails.location,
    }
    if (!orderRequestKey.current) orderRequestKey.current = window.crypto?.randomUUID?.() || `verdel-${Date.now()}-${Math.random().toString(36).slice(2)}`
    try {
      const availability = serviceability.pinCode === shippingAddress.pinCode && serviceability.value === true
        ? { serviceable: true }
        : await checkServiceability(shippingAddress.pinCode)
      if (!availability.serviceable) {
        throw new Error(availability.message || 'Confirm delivery availability for this PIN code before continuing.')
      }
      const result = await createOrder(buyer, shippingAddress, paymentMethod)
      if (result.type === 'whatsapp_enquiry') {
        setWhatsappUrl(result.whatsappUrl)
        setCompletedOrder({ type: 'whatsapp', number: result.order.orderNumber })
        toast.success('Enquiry saved. Send the WhatsApp message to request manual confirmation.')
        return
      }
      if (result.type === 'cod') {
        setCompletedOrder({
          type: 'cod',
          number: result.order.orderNumber,
          notifications: result.notifications,
          supercoinsEarned: result.order.supercoinsEarned || 0,
          supercoinsRedeemed: result.order.supercoinsRedeemed || 0,
        })
        clearCart()
        toast.success('Your cash-on-delivery order is confirmed.')
        return
      }

      await loadRazorpay()
      let paymentAttempted = false
      const checkout = new window.Razorpay({
        key: result.razorpay.keyId,
        amount: result.razorpay.amount,
        currency: result.razorpay.currency,
        name: 'VERDEL',
        description: `Order ${result.order.orderNumber}`,
        order_id: result.razorpay.orderId,
        prefill: buyer,
        handler: async (response) => {
          paymentAttempted = true
          try {
            const verification = await api.post('/payments/verify', response)
            if (!verification.data.verified) throw new Error('Payment could not be confirmed.')
            setCompletedOrder({
              type: 'paid',
              number: result.order.orderNumber,
              supercoinsEarned: verification.data.order.supercoinsEarned || 0,
              supercoinsRedeemed: verification.data.order.supercoinsRedeemed || 0,
            })
            clearCart()
            toast.success('Payment confirmed. Your order is placed.')
          } catch (verificationError) {
            setError(verificationError.response?.data?.message || verificationError.message || 'Payment verification failed.')
            toast.error('Payment could not be confirmed. Contact VERDEL support before retrying.')
          }
        },
        modal: {
          ondismiss: async () => {
            if (!paymentAttempted && result.order.supercoinsRedeemed > 0) {
              try {
                await api.post('/payments/cancel', { orderId: result.order.id })
              } catch (cancelError) {
                toast.error(cancelError.response?.data?.message || 'Unused Supercoins could not be returned. Contact VERDEL support.')
              }
            }
            orderRequestKey.current = ''
            setSubmitting(false)
          },
        },
        theme: { color: '#1B3B2B' },
      })
      checkout.open()
      setSubmitting(false)
    } catch (requestError) {
      const message = requestError.response?.data?.message || requestError.message || 'Checkout could not be started.'
      setError(message)
      toast.error(message)
      setSubmitting(false)
    }
  }

  if (completedOrder?.type === 'paid') return (
    <main className="empty-page">
      <SEO title="Order Confirmed | VERDEL India" description="Your VERDEL order payment has been verified." />
      <p className="eyebrow">Payment Confirmed</p><h1>Thank you for choosing VERDEL.</h1><p>Order reference: {completedOrder.number}</p><p>Your payment was verified by the server.</p><Link className="button primary" to="/account">View My Orders</Link>
      {completedOrder.supercoinsEarned > 0 && <p>You earned {completedOrder.supercoinsEarned} Supercoins.</p>}
    </main>
  )

  if (completedOrder?.type === 'cod') return (
    <main className="empty-page">
      <SEO title="Order Confirmed | VERDEL India" description="Your VERDEL cash-on-delivery order is confirmed." />
      <p className="eyebrow">Order Confirmed · Cash on Delivery</p><h1>Thank you for choosing VERDEL.</h1><p>Order reference: {completedOrder.number}</p><p>Pay when your order is delivered.</p>
      {completedOrder.supercoinsEarned > 0 && <p>You’ll earn {completedOrder.supercoinsEarned} Supercoins after delivery.</p>}
      {completedOrder.supercoinsRedeemed > 0 && <p>{completedOrder.supercoinsRedeemed} Supercoins were used for this order.</p>}
      <p role="status">{completedOrder.notifications?.sms?.sent ? 'SMS confirmation sent.' : 'SMS confirmation could not be sent; please check with VERDEL support.'}</p>
      <p role="status">{completedOrder.notifications?.email?.sent ? 'Email confirmation sent.' : 'Email confirmation could not be sent; please check with VERDEL support.'}</p>
      <Link className="button primary" to="/account">View My Orders</Link>
    </main>
  )

  if (completedOrder?.type === 'whatsapp') return (
    <main className="empty-page">
      <SEO title="WhatsApp Order Enquiry | VERDEL India" description="Your VERDEL WhatsApp order enquiry is awaiting manual confirmation." />
      <p className="eyebrow">Awaiting Confirmation</p><h1>Your order enquiry is ready.</h1><p>Reference: {completedOrder.number}. This is not a confirmed or paid order.</p>
      <a className="button primary" href={whatsappUrl} target="_blank" rel="noreferrer">Open WhatsApp to Send</a>
      <p className="secure-note">Your order is confirmed only after VERDEL manually replies.</p>
    </main>
  )

  if (!cart.length) return <main className="empty-page"><SEO title="Checkout | VERDEL India" description="Checkout your VERDEL shopping bag." /><p className="eyebrow">Checkout</p><h1>Your bag is empty.</h1><Link className="button primary" to="/shop">Explore Collection</Link></main>

  return (
    <main className="checkout-page">
      <SEO title="Checkout | VERDEL India" description="Complete your VERDEL order with secure checkout." />
      <form className="checkout-form" onSubmit={submit}>
        <p className="eyebrow">Secure Checkout</p><h1>Delivery details</h1>
        <h2>Customer Details</h2>
        <div className="form-grid">
          <label>Full name<input name="fullName" value={checkoutDetails.fullName} onChange={updateCheckoutDetails} required autoComplete="name" placeholder="Full name" /></label>
          <label>Mobile number<input name="mobile" value={checkoutDetails.mobile} onChange={updateCheckoutDetails} required type="tel" inputMode="tel" autoComplete="tel" pattern="(\+91)?[6-9][0-9]{9}" title="Enter a valid 10-digit Indian mobile number, optionally starting with +91" placeholder="+91 98765 43210" /></label>
          <label>Email address {paymentMethod === 'cod' ? <span className="optional-label">Required for confirmation</span> : <span className="optional-label">Optional</span>}<input name="email" value={checkoutDetails.email} onChange={updateCheckoutDetails} type="email" required={paymentMethod === 'cod'} autoComplete="email" placeholder="you@example.com" /></label>
        </div>
        <h2>Delivery Address</h2>
        {token && <div className="checkout-saved-address">
          <label htmlFor="saved-address">Choose a saved address</label>
          <select id="saved-address" value={selectedSavedAddressId} onChange={selectSavedAddress}>
            <option value="">Enter a new address</option>
            {savedAddresses.map((address) => <option key={address._id} value={address._id}>{address.label || 'Address'} · {address.address}, {address.city} ({address.pinCode})</option>)}
          </select>
          {savedAddressError && <p className="secure-note" role="status">{savedAddressError} <Link to="/account">Manage saved addresses</Link></p>}
          {!savedAddressError && !savedAddresses.length && (currentSavedAddressResult
            ? <p className="secure-note">Save multiple delivery addresses from <Link to="/account">your account</Link>.</p>
            : <p className="secure-note" role="status">Loading saved addresses…</p>)}
        </div>}
        <div className="form-grid">
          <label className="wide">House No., Building, Street<input name="address" value={checkoutDetails.address} onChange={updateCheckoutDetails} required autoComplete="street-address" placeholder="House, street, area" /></label>
          <label>Locality / Area<input name="locality" value={checkoutDetails.locality} onChange={updateCheckoutDetails} autoComplete="address-line2" placeholder="Locality or area" /></label>
          <label>City<input name="city" value={checkoutDetails.city} onChange={updateCheckoutDetails} required autoComplete="address-level2" placeholder="City" /></label>
          <label>State<input name="state" value={checkoutDetails.state} onChange={updateCheckoutDetails} required autoComplete="address-level1" placeholder="State" /></label>
          <label>PIN code<input name="pinCode" value={checkoutDetails.pinCode} onChange={updateCheckoutDetails} required inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{6}" title="Enter a six-digit Indian PIN code" placeholder="6-digit PIN code" onBlur={(event) => checkServiceability(event.target.value)} />{serviceability.message && <small className={serviceability.checking ? '' : serviceability.value ? 'serviceability-ok' : 'serviceability-error'} role="status">{serviceability.message}</small>}</label>
          <label>Landmark<input name="landmark" value={checkoutDetails.landmark} onChange={updateCheckoutDetails} placeholder="Nearby landmark (optional)" /></label>
          <label>Alternate phone number<input name="alternatePhone" value={checkoutDetails.alternatePhone} onChange={updateCheckoutDetails} type="tel" inputMode="tel" pattern="(\+91)?[6-9][0-9]{9}" title="Enter a valid 10-digit Indian mobile number, optionally starting with +91" placeholder="Optional" /></label>
        </div>
        <h2>Payment</h2>
        <div className="payment-options">
          <label className={paymentMethod === 'razorpay' ? 'selected' : ''}><input type="radio" name="payment" value="razorpay" checked={paymentMethod === 'razorpay'} onChange={() => setPaymentMethod('razorpay')} /> Prepaid with Razorpay <small>UPI, cards and supported methods</small></label>
          <label className={paymentMethod === 'cod' ? 'selected' : ''}><input type="radio" name="payment" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /> Cash on Delivery <small>Pay when your order arrives · confirmation by SMS and email</small></label>
          <label className={paymentMethod === 'whatsapp' ? 'selected' : ''}><input type="radio" name="payment" value="whatsapp" checked={paymentMethod === 'whatsapp'} onChange={() => { setPaymentMethod('whatsapp'); setRedeemSupercoins(false) }} /> WhatsApp order enquiry <small>Manual confirmation; not a paid order</small></label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary checkout-submit" type="submit" disabled={submitting || serviceability.checking || quoteLoading || Boolean(quoteError) || !quote}>{submitting ? 'Preparing checkout…' : paymentMethod === 'whatsapp' ? 'Prepare WhatsApp Enquiry' : paymentMethod === 'cod' ? quote ? `Place COD Order · ₹${quote.total}` : quoteError ? 'Total unavailable' : 'Verifying total…' : quote ? `Continue to Payment · ₹${quote.total}` : quoteError ? 'Total unavailable' : 'Verifying total…'}</button>
      </form>
      <aside className="order-summary">
        <h2>Order Summary</h2>
        {cart.map((item) => {
          const quoteLine = quoteLineFor(quote, item)
          return <div className="summary-item" key={`${item.id}-${item.size}-${item.color}`}><img src={item.image} alt="" /><div><strong>{item.name}</strong><p>{item.size} / {item.color} × {item.quantity}</p></div><span>{quoteLine ? `₹${quoteLine.price * item.quantity}` : '—'}</span></div>
        })}
        <form className="coupon-form" onSubmit={(event) => {
          event.preventDefault()
          setCouponCode(couponInput.trim().toUpperCase())
        }}>
          <label htmlFor="coupon-code">Coupon code</label>
          <div><input id="coupon-code" value={couponInput} onChange={(event) => setCouponInput(event.target.value.toUpperCase())} placeholder="Enter code" autoComplete="off" /><button type="submit">Apply</button>{couponCode && <button type="button" onClick={() => { setCouponInput(''); setCouponCode('') }}>Remove</button>}</div>
        </form>
        {availableCoupons.length > 0 && <section className="checkout-coupon-offers" aria-label="Available coupon offers">
          <p>Available offers</p>
          {availableCoupons.map((coupon) => <button type="button" key={coupon.code} onClick={() => {
            setCouponInput(coupon.code)
            setCouponCode(coupon.code)
          }}>
            <strong>{coupon.code}</strong>
            <span>{coupon.type === 'percentage' ? `${coupon.value}% off` : `₹${coupon.value} off`} · {coupon.minimumAmount > 0 ? `Minimum order ₹${coupon.minimumAmount}` : 'No minimum'}</span>
            {coupon.firstOrderOnly && <small>{token ? 'First order only' : 'Sign in · first order only'}</small>}
            {coupon.stackableWithFirstOrder && <small>Can combine with NEWUSER300 on your first order</small>}
          </button>)}
        </section>}
        {token ? <section className="checkout-supercoins" aria-label="Supercoin rewards">
          <div><strong>Supercoins</strong><span>{quote ? `${quote.supercoinsAvailable} available · ₹2 per coin` : 'Checking your balance…'}</span></div>
          <label><input type="checkbox" checked={redeemSupercoins} disabled={!quote || quote.supercoinsAvailable < 1 || paymentMethod === 'whatsapp'} onChange={(event) => setRedeemSupercoins(event.target.checked)} /> Use Supercoins (up to 10% of products)</label>
          {quote?.supercoinsRedeemed > 0 && <p>{quote.supercoinsRedeemed} coins applied · −₹{quote.supercoinDiscount}</p>}
          {quote?.supercoinsEarned > 0 && <p>Earn {quote.supercoinsEarned} coins when this order is complete.</p>}
        </section> : <p className="secure-note">Sign in to earn and redeem Supercoins.</p>}
        {couponOffersError && <p className="secure-note" role="status">{couponOffersError}</p>}
        {quoteError && <p className="form-error" role="alert">{quoteError}</p>}
        {quoteLoading && <p className="secure-note">Verifying current product prices and availability…</p>}
        {quote && <><div><span>Subtotal</span><strong>₹{quote.subtotal}</strong></div>{quote.discount > 0 && <div><span>Coupon discount{quote.couponCodes?.length ? ` · ${quote.couponCodes.join(' + ')}` : ''}</span><strong>−₹{quote.discount}</strong></div>}{quote.supercoinDiscount > 0 && <div><span>Supercoin discount</span><strong>−₹{quote.supercoinDiscount}</strong></div>}<div><span>Shipping</span><strong>{quote.membershipActive ? 'Free · VERDEL Member' : quote.shippingCharge ? `₹${quote.shippingCharge}` : 'Complimentary'}</strong></div><div className="summary-total"><span>Total payable</span><strong>₹{quote.total}</strong></div></>}
        <p className="secure-note">Prices, discounts, shipping, and stock are confirmed by the VERDEL server.</p>
      </aside>
    </main>
  )
}
