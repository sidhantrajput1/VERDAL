import { useEffect, useState } from 'react'
import { ExternalLink, PackageCheck, Truck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import api from '../api/client'

const orderStatuses = {
  pending_payment: 'Payment pending',
  pending_confirmation: 'Awaiting confirmation',
  placed: 'Order confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
}

const shipmentStatuses = {
  creating: 'Creating shipment',
  creation_failed: 'Shipment could not be created',
  creation_uncertain: 'Shipment booking is being verified',
  created: 'Shipment created',
  awb_assigned: 'AWB generated',
  pickup_scheduled: 'Pickup requested',
  manifest_ready: 'Manifest ready',
  shipped: 'Shipped',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function buildTimeline(order, shipment) {
  const timeline = (order.statusHistory || [])
    .filter((event) => event.occurredAt)
    .map((event) => ({
      id: `order-${event.status}-${event.occurredAt}`,
      label: orderStatuses[event.status] || event.status.replaceAll('_', ' '),
      detail: 'VERDEL order update',
      occurredAt: event.occurredAt,
    }))

  for (const [field, label] of [
    ['shiprocketCreatedAt', 'Shipment created'],
    ['awbAssignedAt', 'AWB generated'],
    ['pickupScheduledAt', 'Pickup requested'],
  ]) {
    if (shipment[field]) {
      timeline.push({
        id: `shipment-${field}`,
        label,
        detail: 'VERDEL fulfillment update',
        occurredAt: shipment[field],
      })
    }
  }

  for (const [index, event] of (shipment.trackingEvents || []).entries()) {
    if (!event.occurredAt) continue
    timeline.push({
      id: event.eventId || `scan-${index}-${event.occurredAt}`,
      label: event.status || event.activity || 'Courier update',
      detail: [event.activity, event.location].filter(Boolean).join(' · '),
      occurredAt: event.occurredAt,
    })
  }

  return timeline.sort((left, right) => new Date(left.occurredAt) - new Date(right.occurredAt))
}

export default function OrderTracking() {
  const { orderId } = useParams()
  const [tracking, setTracking] = useState(null)
  const [error, setError] = useState('')
  const [requestVersion, setRequestVersion] = useState(0)
  const [loadedRequest, setLoadedRequest] = useState('')
  const requestKey = `${orderId}:${requestVersion}`
  const loading = loadedRequest !== requestKey

  useEffect(() => {
    let active = true
    api.get(`/orders/${orderId}/tracking`)
      .then(({ data }) => {
        if (!active) return
        setTracking(data)
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Tracking details could not be loaded.')
      })
      .finally(() => { if (active) setLoadedRequest(requestKey) })
    return () => { active = false }
  }, [orderId, requestKey])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setRequestVersion((current) => current + 1)
    }, 60000)
    return () => window.clearInterval(interval)
  }, [])

  const order = tracking?.order
  const shipment = tracking?.shipment
  const timeline = order && shipment ? buildTimeline(order, shipment) : []

  if (loading && !tracking) {
    return <main className="order-tracking-page"><p role="status">Loading tracking details…</p></main>
  }

  if (error && !tracking) {
    return (
      <main className="order-tracking-page">
        <p className="eyebrow">VERDEL Order Tracking</p>
        <h1>Tracking is unavailable</h1>
        <p className="form-error" role="alert">{error}</p>
        <Link className="button outline-button" to="/account?tab=orders">Back to My Orders</Link>
      </main>
    )
  }

  return (
    <main className="order-tracking-page">
      <p className="eyebrow">VERDEL Order Tracking</p>
      <div className="order-tracking-heading">
        <div>
          <h1>{order?.orderNumber || 'Your order'}</h1>
          <p>Placed {formatDate(order?.createdAt) || 'date unavailable'}</p>
        </div>
        <button type="button" className="admin-secondary-button" disabled={loading} onClick={() => setRequestVersion((current) => current + 1)}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}

      <section className="order-tracking-summary" aria-label="Shipment details">
        <div className="order-tracking-current">
          <span className="order-tracking-icon"><Truck size={20} /></span>
          <div>
            <p className="eyebrow">Current shipment status</p>
            <h2>{shipment?.currentTrackingStatus || shipmentStatuses[shipment?.shipmentStatus] || 'Tracking pending'}</h2>
            {shipment?.lastTrackingAt && <p>Last updated {formatDate(shipment.lastTrackingAt)}</p>}
          </div>
        </div>
        <dl>
          <div><dt>Courier</dt><dd>{shipment?.courierName || 'Not assigned yet'}</dd></div>
          <div><dt>AWB number</dt><dd>{shipment?.awbCode || 'Not assigned yet'}</dd></div>
          <div><dt>Estimated delivery</dt><dd>{formatDate(shipment?.estimatedDeliveryAt) || 'Not available'}</dd></div>
          {shipment?.trackingUrl && <div><dt>Courier tracking</dt><dd><a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Open tracking page <ExternalLink size={14} /></a></dd></div>}
        </dl>
      </section>

      <section className="order-tracking-history">
        <div className="order-tracking-section-heading">
          <span className="order-tracking-icon"><PackageCheck size={19} /></span>
          <div><p className="eyebrow">Order journey</p><h2>Tracking history</h2></div>
        </div>
        {timeline.length ? (
          <ol>
            {timeline.map((event, index) => (
              <li className={index === timeline.length - 1 ? 'is-latest' : ''} key={event.id}>
                <span className="order-tracking-marker" aria-hidden="true" />
                <div>
                  <strong>{event.label}</strong>
                  {event.detail && <p>{event.detail}</p>}
                  <time>{formatDate(event.occurredAt)}</time>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="order-tracking-empty">Courier tracking events will appear here when Shiprocket shares them.</p>
        )}
        <Link className="order-tracking-back-link" to="/account?tab=orders">Back to My Orders</Link>
      </section>
    </main>
  )
}
