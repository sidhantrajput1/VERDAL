import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import api from '../../api/client'

const pageSize = 12
const formatMoney = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`
const formatDate = (value) => value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export default function AdminCustomers({ refreshKey }) {
  const [customers, setCustomers] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [requestVersion, setRequestVersion] = useState(0)
  const query = useMemo(() => new URLSearchParams({
    search,
    page: String(page),
    limit: String(pageSize),
  }).toString(), [search, page])

  useEffect(() => {
    let active = true
    api.get(`/admin/customers?${query}`)
      .then(({ data }) => {
        if (!active) return
        setCustomers(data.customers || [])
        setPagination(data.pagination || { page: 1, total: 0, pages: 0 })
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Customers could not be loaded.')
        setCustomers([])
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, refreshKey, requestVersion])
  const currentPage = pagination.page || page

  return (
    <section className="admin-management">
      <div className="admin-heading">
        <div><p className="eyebrow">Relationships</p><h1>Customers</h1><p className="admin-description">Registered accounts, order history, and verified spend.</p></div>
      </div>
      <div className="admin-management-filters admin-customer-filters">
        <label className="admin-search"><Search size={17} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search name or email" aria-label="Search customers by name or email" /></label>
      </div>
      <section className="admin-table-card" aria-label="Customers">
        {error && <p className="form-error admin-table-message" role="alert">{error}</p>}
        {loading ? <p className="admin-table-message" role="status">Loading customers…</p> : error ? null : customers.length === 0 ? (
          <div className="admin-empty-state"><p className="eyebrow">Customers</p><h2>No customers found</h2><p>Registered customer accounts will appear here.</p></div>
        ) : (
          <>
            <div className="admin-products-scroll">
              <table className="admin-products-table admin-customers-table">
                <thead><tr><th>Customer</th><th>Joined</th><th>Orders</th><th>Paid orders</th><th>Lifetime paid</th></tr></thead>
                <tbody>{customers.map((customer) => (
                  <tr key={customer._id}>
                    <td><strong>{customer.name}</strong><small className="admin-cell-subtitle">{customer.email}</small></td>
                    <td>{formatDate(customer.createdAt)}</td>
                    <td>{customer.orderCount}</td>
                    <td>{customer.paidOrderCount}</td>
                    <td><strong>{formatMoney(customer.totalSpent)}</strong></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="admin-pagination">
              <span>{pagination.total} customer{pagination.total === 1 ? '' : 's'}</span>
              <div><button type="button" onClick={() => setPage(Math.max(1, currentPage - 1))} disabled={currentPage <= 1} aria-label="Previous page">Previous</button><span>Page {currentPage} of {Math.max(1, pagination.pages || 1)}</span><button type="button" onClick={() => setPage(Math.min(pagination.pages || 1, currentPage + 1))} disabled={currentPage >= pagination.pages}>Next</button></div>
            </div>
          </>
        )}
        {error && !loading && <div className="admin-retry-wrap"><button type="button" className="admin-secondary-button" onClick={() => setRequestVersion((current) => current + 1)}>Retry</button></div>}
      </section>
    </section>
  )
}
