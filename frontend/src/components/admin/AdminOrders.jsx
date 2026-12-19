import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../api/client'

const pageSize = 12
const orderStatuses = ['pending_payment', 'pending_confirmation', 'placed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']
const paymentStatuses = ['pending', 'paid', 'failed', 'refunded']
const labelFor = (value) => String(value || '').replace(/_/g, ' ')
const formatMoney = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`
const formatDate = (value) => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

export default function AdminOrders({ refreshKey }) {
  const [orders, setOrders] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 })
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState('')
  const [requestVersion, setRequestVersion] = useState(0)
  const query = useMemo(() => new URLSearchParams({
    search,
    status,
    paymentStatus,
    page: String(page),
    limit: String(pageSize),
  }).toString(), [search, status, paymentStatus, page])

  useEffect(() => {
    let active = true
    api.get(`/admin/orders/manage?${query}`)
      .then(({ data }) => {
        if (!active) return
        setOrders(data.orders || [])
        setPagination(data.pagination || { page: 1, total: 0, pages: 0 })
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Orders could not be loaded.')
        setOrders([])
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, refreshKey, requestVersion])

  const updateStatus = async (order, nextStatus) => {
    if (nextStatus === order.status) return
    setUpdatingId(order._id)
    try {
      const { data } = await api.patch(`/admin/orders/${order._id}/status`, { status: nextStatus })
      setOrders((current) => current.map((item) => item._id === order._id ? { ...item, ...data } : item))
      setRequestVersion((current) => current + 1)
      toast.success('Order status updated.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Order status could not be updated.')
    } finally {
      setUpdatingId('')
    }
  }

  const setFilter = (setter) => (event) => {
    setter(event.target.value)
    setPage(1)
  }
  const currentPage = pagination.page || page

  return (
    <section className="admin-management">
      <div className="admin-heading">
        <div><p className="eyebrow">Fulfilment</p><h1>Orders</h1><p className="admin-description">Review customer orders and update fulfilment status.</p></div>
      </div>
      <div className="admin-management-filters">
        <label className="admin-search"><Search size={17} /><input value={search} onChange={setFilter(setSearch)} placeholder="Search order or customer" aria-label="Search order number or customer" /></label>
        <label><span className="sr-only">Filter by order status</span><select value={status} onChange={setFilter(setStatus)}><option value="">All order statuses</option>{orderStatuses.map((value) => <option value={value} key={value}>{labelFor(value)}</option>)}</select></label>
        <label><span className="sr-only">Filter by payment status</span><select value={paymentStatus} onChange={setFilter(setPaymentStatus)}><option value="">All payment statuses</option>{paymentStatuses.map((value) => <option value={value} key={value}>{labelFor(value)}</option>)}</select></label>
      </div>
      <section className="admin-table-card" aria-label="Orders">
        {error && <p className="form-error admin-table-message" role="alert">{error}</p>}
        {loading ? <p className="admin-table-message" role="status">Loading orders…</p> : error ? null : orders.length === 0 ? (
          <div className="admin-empty-state"><p className="eyebrow">Orders</p><h2>No orders found</h2><p>Orders matching these filters will appear here.</p></div>
        ) : (
          <>
            <div className="admin-products-scroll">
              <table className="admin-products-table admin-orders-table">
                <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Fulfilment status</th><th>Details</th></tr></thead>
                <tbody>{orders.map((order) => (
                  <tr key={order._id}>
                    <td><strong>{order.orderNumber}</strong><small className="admin-cell-subtitle">{formatDate(order.createdAt)}</small></td>
                    <td>{order.buyer?.name || order.user?.name || 'Customer'}<small className="admin-cell-subtitle">{order.buyer?.email || order.buyer?.mobile || order.user?.email || '—'}</small></td>
                    <td>{order.items?.reduce((count, item) => count + Number(item.quantity || 0), 0) || 0}</td>
                    <td><strong>{formatMoney(order.total)}</strong></td>
                    <td><span className={`admin-status status-${order.paymentStatus}`}>{labelFor(order.paymentStatus)}</span><small className="admin-cell-subtitle">{labelFor(order.paymentMethod)}</small></td>
                    <td><select className="admin-inline-select" aria-label={`Update status for ${order.orderNumber}`} value={order.status} disabled={updatingId === order._id} onChange={(event) => updateStatus(order, event.target.value)}>
                      {orderStatuses.map((value) => <option value={value} key={value}>{labelFor(value)}</option>)}
                    </select></td>
                    <td><details className="admin-order-details"><summary>View</summary><div>
                      <p><strong>Ship to:</strong> {order.shippingAddress?.fullName || order.buyer?.name}, {order.shippingAddress?.mobile || order.buyer?.mobile}</p>
                      <p>{order.shippingAddress?.address}, {order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.pinCode}</p>
                      <ul>{(order.items || []).map((item, index) => <li key={`${item.product}-${index}`}>{item.name} · {item.size || '—'} / {item.color || '—'} × {item.quantity} · {formatMoney(item.price * item.quantity)}</li>)}</ul>
                      {order.couponCodes?.length > 0 && <p><strong>Coupons:</strong> {order.couponCodes.join(' + ')}</p>}
                      <p>Subtotal {formatMoney(order.subtotal)} · Shipping {formatMoney(order.shippingCharge)} · Discount {formatMoney(order.discount)}</p>
                      {order.membershipFreeShipping && <p><strong>VERDEL Membership:</strong> free shipping applied</p>}
                      {order.supercoinDiscount > 0 && <p><strong>Supercoins used:</strong> {order.supercoinsRedeemed} · {formatMoney(order.supercoinDiscount)}</p>}
                      {order.supercoinsEarned > 0 && <p><strong>Supercoins to award:</strong> {order.supercoinsEarned}{order.supercoinsAwardedAt ? ' · awarded' : ' · awaiting completion'}</p>}
                    </div></details></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="admin-pagination">
              <span>{pagination.total} order{pagination.total === 1 ? '' : 's'}</span>
              <div><button type="button" onClick={() => setPage(Math.max(1, currentPage - 1))} disabled={currentPage <= 1} aria-label="Previous page">Previous</button><span>Page {currentPage} of {Math.max(1, pagination.pages || 1)}</span><button type="button" onClick={() => setPage(Math.min(pagination.pages || 1, currentPage + 1))} disabled={currentPage >= pagination.pages}>Next</button></div>
            </div>
          </>
        )}
        {error && !loading && <div className="admin-retry-wrap"><button type="button" className="admin-secondary-button" onClick={() => setRequestVersion((current) => current + 1)}>Retry</button></div>}
      </section>
    </section>
  )
}
