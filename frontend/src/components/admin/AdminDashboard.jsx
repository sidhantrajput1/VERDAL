import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import api from '../../api/client'

const initialStats = { revenue: null, totalOrders: null, totalCustomers: null, totalProducts: null, lowStockProducts: null }

export default function AdminDashboard({ onAddProduct, onViewProducts, refreshKey }) {
  const [stats, setStats] = useState(initialStats)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([api.get('/admin/dashboard/stats'), api.get('/admin/orders')])
      .then(([statsResponse, ordersResponse]) => {
        if (!active) return
        setStats(statsResponse.data)
        setOrders((ordersResponse.data || []).slice(0, 5))
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Dashboard data could not be loaded.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey])

  const formatMoney = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`
  const metric = (value) => loading ? '—' : value?.toLocaleString('en-IN') ?? '—'

  return (
    <section className="admin-dashboard">
      <div className="admin-heading"><div><p className="eyebrow">Overview</p><h1>Dashboard</h1></div><button className="button primary" type="button" onClick={onAddProduct}><Plus size={16} /> Add Product</button></div>
      {error && <p className="form-error admin-dashboard-error" role="alert">{error}</p>}
      <div className="stat-grid">
        <article><span>Total Revenue</span><strong>{loading ? '—' : formatMoney(stats.revenue)}</strong><p>Verified payments</p></article>
        <article><span>Total Orders</span><strong>{metric(stats.totalOrders)}</strong><p>All order records</p></article>
        <article><span>Customers</span><strong>{metric(stats.totalCustomers)}</strong><p>Registered customer accounts</p></article>
        <button className="admin-stat-action" type="button" onClick={onViewProducts}><span>Total Products</span><strong>{metric(stats.totalProducts)}</strong><p>{loading ? '—' : `${stats.lowStockProducts} low stock`} · View products</p></button>
      </div>
      <section className="recent-orders">
        <div className="admin-section-heading"><h2>Recent Orders</h2><span>Latest five</span></div>
        {loading ? <p className="admin-table-message">Loading recent orders…</p> : orders.length ? (
          <div className="admin-products-scroll"><table className="admin-products-table admin-recent-orders-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>{orders.map((order) => <tr key={order._id}><td>{order.orderNumber}</td><td>{order.buyer?.name || 'Customer'}</td><td>{formatMoney(order.total)}</td><td><span className="admin-status active">{order.status}</span></td></tr>)}</tbody>
          </table></div>
        ) : <p className="admin-table-message">{error ? 'Recent orders are unavailable.' : 'No orders have been placed yet.'}</p>}
      </section>
    </section>
  )
}
