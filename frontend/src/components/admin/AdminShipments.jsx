import { Fragment, useEffect, useState } from 'react'
import { ExternalLink, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../api/client'

const shipmentFilters = [
  ['pending_shipment', 'Pending Shipment'],
  ['ready_to_ship', 'Ready to Ship'],
  ['creation_failed', 'Creation Failed'],
  ['creation_uncertain', 'Outcome Uncertain'],
  ['shipped', 'Shipped'],
  ['in_transit', 'In Transit'],
  ['out_for_delivery', 'Out for Delivery'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled'],
]

const labelFor = (value) => String(value || '').replace(/_/g, ' ')
const formatMoney = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`
const formatDate = (value) => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
const emptyPackage = { packageWeight: '0.5', packageLength: '', packageBreadth: '', packageHeight: '' }

export default function AdminShipments() {
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('pending_shipment')
  const [pinSearch, setPinSearch] = useState('')
  const [loadedRequest, setLoadedRequest] = useState('')
  const [error, setError] = useState('')
  const [requestVersion, setRequestVersion] = useState(0)
  const [expandedOrderId, setExpandedOrderId] = useState('')
  const [packageDraft, setPackageDraft] = useState(emptyPackage)
  const [couriersByShipment, setCouriersByShipment] = useState({})
  const [selectedCourier, setSelectedCourier] = useState({})
  const [trackingByShipment, setTrackingByShipment] = useState({})
  const [busyAction, setBusyAction] = useState('')
  const requestKey = `${status}:${requestVersion}`
  const loading = loadedRequest !== requestKey
  const visibleRows = rows.filter(({ order }) => !pinSearch || String(order.shippingAddress?.pinCode || '').includes(pinSearch))

  useEffect(() => {
    let active = true
    api.get('/admin/shipments', { params: { status } })
      .then(({ data }) => {
        if (!active) return
        setRows(data || [])
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Shipping orders could not be loaded.')
        setRows([])
      })
      .finally(() => { if (active) setLoadedRequest(requestKey) })
    return () => { active = false }
  }, [requestKey, status])

  const runAction = async (key, action, successMessage) => {
    setBusyAction(key)
    try {
      await action()
      setRequestVersion((current) => current + 1)
      if (successMessage) toast.success(successMessage)
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Shipping action could not be completed.')
    } finally {
      setBusyAction('')
    }
  }

  const createShipment = async (orderId) => {
    setBusyAction(`create-${orderId}`)
    try {
      await api.post(`/admin/shipments/${orderId}/create`, packageDraft)
      setExpandedOrderId('')
      setPackageDraft(emptyPackage)
      setRequestVersion((current) => current + 1)
      toast.success('Shiprocket order created. Choose an available courier to generate its AWB.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Shipment could not be created.')
    } finally {
      setBusyAction('')
    }
  }

  const loadCouriers = async (shipmentId) => {
    setBusyAction(`couriers-${shipmentId}`)
    try {
      const { data } = await api.get(`/admin/shipments/${shipmentId}/couriers`)
      setCouriersByShipment((current) => ({ ...current, [shipmentId]: data || [] }))
      if (!data?.length) toast.error('Shiprocket has no available courier services for this order.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Courier services could not be loaded.')
    } finally {
      setBusyAction('')
    }
  }

  const assignCourier = (shipmentId) => runAction(`assign-${shipmentId}`, async () => {
    await api.post(`/admin/shipments/${shipmentId}/assign-courier`, { courierId: selectedCourier[shipmentId] })
  }, 'Courier assigned and AWB generated.')

  const loadTrackingHistory = async (shipmentId, orderId) => {
    setBusyAction(`track-${shipmentId}`)
    try {
      const { data } = await api.get(`/admin/shipments/${shipmentId}/tracking`)
      setTrackingByShipment((current) => ({ ...current, [shipmentId]: data.shipment }))
      setExpandedOrderId(orderId)
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Tracking history could not be loaded.')
    } finally {
      setBusyAction('')
    }
  }

  const refreshTracking = (shipmentId) => runAction(`refresh-${shipmentId}`, async () => {
    await api.post(`/admin/shipments/${shipmentId}/refresh-tracking`)
  }, 'Tracking information refreshed.')

  const generateLabel = (shipmentId) => runAction(`label-${shipmentId}`, async () => {
    await api.get(`/admin/shipments/${shipmentId}/label`)
  }, 'Shipping label is ready.')

  const schedulePickup = (shipmentId) => runAction(`pickup-${shipmentId}`, async () => {
    await api.post(`/admin/shipments/${shipmentId}/pickup`)
  }, 'Courier pickup requested.')

  const generateManifest = (shipmentId) => runAction(`manifest-${shipmentId}`, async () => {
    await api.post(`/admin/shipments/${shipmentId}/manifest`)
  }, 'Manifest generated.')

  const cancelShipment = (shipmentId) => {
    if (!window.confirm('Cancel this Shiprocket shipment? This cannot be undone.')) return
    runAction(`cancel-${shipmentId}`, () => api.post(`/admin/shipments/${shipmentId}/cancel`), 'Shipment cancelled.')
  }

  const updatePackage = (field) => (event) => {
    setPackageDraft((current) => ({ ...current, [field]: event.target.value }))
  }

  return (
    <section className="admin-management">
      <div className="admin-heading">
        <div><p className="eyebrow">Fulfilment</p><h1>Shipping</h1><p className="admin-description">Create Shiprocket orders, assign couriers, generate labels and manage tracking.</p></div>
      </div>
      <div className="admin-management-filters admin-shipping-filters">
        <label className="admin-search"><Search size={17} /><input value={pinSearch} placeholder="Filter by delivery PIN" aria-label="Filter by delivery PIN" onChange={(event) => setPinSearch(event.target.value.trim())} /></label>
        <label><span className="sr-only">Filter by shipment status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All shipping orders</option>{shipmentFilters.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      </div>
      {!loading && error && <p className="form-error admin-table-message" role="alert">{error}</p>}
      {loading ? <p className="admin-table-message" role="status">Loading shipping orders…</p> : error ? (
        <div className="admin-retry-wrap"><button type="button" className="admin-secondary-button" onClick={() => setRequestVersion((current) => current + 1)}>Retry</button></div>
      ) : visibleRows.length === 0 ? (
        <div className="admin-empty-state"><p className="eyebrow">Shipping</p><h2>{pinSearch ? 'No orders match this PIN code' : 'No orders in this shipping queue'}</h2><p>{pinSearch ? 'Try another delivery PIN or clear the search.' : 'Confirmed eligible orders appear under Pending Shipment.'}</p></div>
      ) : (
        <section className="admin-table-card" aria-label="Shipments">
          <div className="admin-products-scroll">
            <table className="admin-products-table admin-shipping-table">
              <thead><tr><th>Order</th><th>Customer</th><th>PIN code</th><th>Amount</th><th>Payment</th><th>Current status</th><th>Courier / AWB</th><th>Created</th><th>Last update</th><th>Estimated delivery</th><th>Actions</th></tr></thead>
              <tbody>{visibleRows.map(({ order, shipment }) => {
                const shipmentId = shipment?._id
                const expanded = expandedOrderId === order._id
                const couriers = shipmentId ? couriersByShipment[shipmentId] : null
                const tracking = shipmentId ? trackingByShipment[shipmentId] : null
                const canCancel = shipment && ['created', 'awb_assigned', 'pickup_scheduled', 'manifest_ready'].includes(shipment.shipmentStatus)
                return (
                  <Fragment key={order._id}>
                  <tr>
                    <td><strong>{order.orderNumber}</strong><small className="admin-cell-subtitle">{formatDate(order.createdAt)}</small></td>
                    <td>{order.buyer?.name || 'Customer'}<small className="admin-cell-subtitle">{order.buyer?.mobile || '—'}</small></td>
                    <td>{order.shippingAddress?.pinCode || '—'}</td>
                    <td><strong>{formatMoney(order.total)}</strong></td>
                    <td>{labelFor(order.paymentMethod)}<small className="admin-cell-subtitle">{labelFor(order.paymentStatus)}</small></td>
                    <td><span className={`admin-status status-${shipment?.shipmentStatus || 'pending'}`}>{shipment?.currentTrackingStatus || labelFor(shipment?.shipmentStatus || 'pending_shipment')}</span></td>
                    <td>{shipment?.courierName || '—'}<small className="admin-cell-subtitle">{shipment?.awbCode || 'AWB not assigned'}</small></td>
                    <td>{formatDate(shipment?.createdAt)}</td>
                    <td>{formatDate(shipment?.lastTrackingAt)}</td>
                    <td>{formatDate(shipment?.estimatedDeliveryAt)}</td>
                    <td><div className="admin-shipping-actions">
                      {!shipment ? (
                        <button type="button" className="admin-secondary-button" onClick={() => { setExpandedOrderId(expanded ? '' : order._id); setPackageDraft(emptyPackage) }}>Create Shipment</button>
                      ) : shipment.shipmentStatus === 'created' ? (
                        <button type="button" className="admin-secondary-button" disabled={busyAction === `couriers-${shipmentId}`} onClick={() => loadCouriers(shipmentId)}>{busyAction === `couriers-${shipmentId}` ? 'Loading…' : 'Load Couriers'}</button>
                      ) : null}
                      {couriers?.length > 0 && shipment?.shipmentStatus === 'created' && <div className="admin-shipping-courier-select">
                        <select aria-label={`Choose courier for ${order.orderNumber}`} value={selectedCourier[shipmentId] || ''} onChange={(event) => setSelectedCourier((current) => ({ ...current, [shipmentId]: event.target.value }))}>
                          <option value="">Choose courier</option>
                          {couriers.map((courier) => <option key={courier.courierId} value={courier.courierId}>{courier.courierName} · {formatMoney(courier.rate)}{courier.estimatedDeliveryDays ? ` · ${courier.estimatedDeliveryDays} days` : ''}</option>)}
                        </select>
                        <button type="button" className="admin-secondary-button" disabled={!selectedCourier[shipmentId] || busyAction === `assign-${shipmentId}`} onClick={() => assignCourier(shipmentId)}>{busyAction === `assign-${shipmentId}` ? 'Assigning…' : 'Assign & Generate AWB'}</button>
                      </div>}
                      {shipment?.awbCode && !shipment.labelUrl && <button type="button" className="admin-secondary-button" disabled={busyAction === `label-${shipmentId}`} onClick={() => generateLabel(shipmentId)}>Generate Label</button>}
                      {shipment?.labelUrl && <a className="admin-secondary-button admin-shipping-link" href={shipment.labelUrl} target="_blank" rel="noreferrer">Download Label <ExternalLink size={13} /></a>}
                      {shipment?.shipmentStatus === 'awb_assigned' && <button type="button" className="admin-secondary-button" disabled={busyAction === `pickup-${shipmentId}`} onClick={() => schedulePickup(shipmentId)}>Schedule Pickup</button>}
                      {shipment?.shipmentStatus === 'pickup_scheduled' && <button type="button" className="admin-secondary-button" disabled={busyAction === `manifest-${shipmentId}`} onClick={() => generateManifest(shipmentId)}>Generate Manifest</button>}
                      {shipment?.manifestUrl && <a className="admin-secondary-button admin-shipping-link" href={shipment.manifestUrl} target="_blank" rel="noreferrer">Manifest <ExternalLink size={13} /></a>}
                      {shipment?.awbCode && <>
                        <button type="button" className="admin-secondary-button" disabled={busyAction === `refresh-${shipmentId}`} onClick={() => refreshTracking(shipmentId)}>{busyAction === `refresh-${shipmentId}` ? 'Refreshing…' : 'Refresh Tracking'}</button>
                        <button type="button" className="admin-secondary-button" disabled={busyAction === `track-${shipmentId}`} onClick={() => loadTrackingHistory(shipmentId, order._id)}>{busyAction === `track-${shipmentId}` ? 'Loading…' : 'View Full Tracking History'}</button>
                      </>}
                      {shipment?.trackingUrl && <a className="admin-secondary-button admin-shipping-link" href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Open Courier Page <ExternalLink size={13} /></a>}
                      {canCancel && <button type="button" className="admin-secondary-button danger" disabled={busyAction === `cancel-${shipmentId}`} onClick={() => cancelShipment(shipmentId)}>Cancel</button>}
                      <button type="button" className="admin-secondary-button" onClick={() => setExpandedOrderId(expanded ? '' : order._id)}>{expanded ? 'Hide Details' : 'Details'}</button>
                    </div></td>
                  </tr>
                  {expanded && <tr><td colSpan="11" className="admin-shipping-expanded">
                      {!shipment ? (
                        <form onSubmit={(event) => { event.preventDefault(); createShipment(order._id) }}>
                          <h3>Verify delivery and package details</h3>
                          <p>{order.shippingAddress?.fullName || order.buyer?.name} · {order.shippingAddress?.address}, {order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.pinCode}</p>
                          <div className="admin-shipping-package-fields">
                            <label>Weight (kg)<input type="number" min="0.01" max="1000" step="0.01" required value={packageDraft.packageWeight} onChange={updatePackage('packageWeight')} /></label>
                            <label>Length (cm)<input type="number" min="0.5" max="500" step="0.1" required value={packageDraft.packageLength} onChange={updatePackage('packageLength')} /></label>
                            <label>Breadth (cm)<input type="number" min="0.5" max="500" step="0.1" required value={packageDraft.packageBreadth} onChange={updatePackage('packageBreadth')} /></label>
                            <label>Height (cm)<input type="number" min="0.5" max="500" step="0.1" required value={packageDraft.packageHeight} onChange={updatePackage('packageHeight')} /></label>
                          </div>
                          <p className="admin-shipping-note">Creating a Shiprocket order does not assign a courier or create an AWB.</p>
                          <button type="submit" className="admin-secondary-button" disabled={busyAction === `create-${order._id}`}>{busyAction === `create-${order._id}` ? 'Creating…' : 'Confirm & Create Shiprocket Order'}</button>
                        </form>
                      ) : (
                        <div>
                          <h3>Shipment details</h3>
                          <p>Shiprocket order: {shipment.shiprocketOrderId || '—'} · Shipment: {shipment.shipmentId || '—'} · Package: {shipment.packageWeight} kg, {shipment.packageLength} × {shipment.packageBreadth} × {shipment.packageHeight} cm</p>
                          <p>Delivery: {shipment.deliveryAddress?.address}, {shipment.deliveryAddress?.city}, {shipment.deliveryAddress?.state} {shipment.deliveryAddress?.pinCode}</p>
                          <p>Current status: {shipment.currentTrackingStatus || labelFor(shipment.shipmentStatus)} · Estimated delivery: {formatDate(shipment.estimatedDeliveryAt) || 'Not available'} · Last updated: {formatDate(shipment.lastTrackingAt) || 'Not available'}</p>
                          <p>Courier charge: {formatMoney(shipment.shippingCharges)}{shipment.lastError && <span className="form-error"> · {shipment.lastError}</span>}</p>
                          {tracking && <div className="admin-shipping-tracking">
                            <h4>Tracking history</h4>
                            {tracking.trackingEvents?.length ? [...tracking.trackingEvents].reverse().map((event, index) => <p key={event.eventId || `${event.occurredAt || index}-${index}`}><strong>{event.status || 'Courier update'}</strong>{event.activity ? ` · ${event.activity}` : ''}{event.location ? ` · ${event.location}` : ''} · {formatDate(event.occurredAt)}</p>) : <p>No courier scans have been received yet.</p>}
                          </div>}
                        </div>
                      )}
                    </td></tr>}
                  </Fragment>
                )
              })}</tbody>
            </table>
          </div>
        </section>
      )}
    </section>
  )
}
