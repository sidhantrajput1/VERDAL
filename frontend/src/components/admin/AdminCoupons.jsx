import { useEffect, useMemo, useState } from 'react'
import { Edit2, Plus, Search, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../api/client'

const blankCoupon = { code: '', type: 'percentage', value: '', minimumAmount: '0', expiresAt: '', isActive: true, firstOrderOnly: false, stackableWithFirstOrder: false }
const dateOnly = (value) => value ? new Date(value).toISOString().slice(0, 10) : ''
const formatDate = (value) => value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No expiry'
const formatMoney = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`

function formFromCoupon(coupon) {
  return {
    code: coupon.code || '',
    type: coupon.type || 'percentage',
    value: String(coupon.value ?? ''),
    minimumAmount: String(coupon.minimumAmount ?? 0),
    expiresAt: dateOnly(coupon.expiresAt),
    isActive: Boolean(coupon.isActive),
    firstOrderOnly: Boolean(coupon.firstOrderOnly),
    stackableWithFirstOrder: Boolean(coupon.stackableWithFirstOrder),
  }
}

export default function AdminCoupons({ refreshKey }) {
  const [coupons, setCoupons] = useState([])
  const [form, setForm] = useState(blankCoupon)
  const [editingId, setEditingId] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [requestVersion, setRequestVersion] = useState(0)
  const visibleCoupons = useMemo(() => {
    const term = search.trim().toLowerCase()
    return term ? coupons.filter((coupon) => coupon.code.toLowerCase().includes(term)) : coupons
  }, [coupons, search])

  useEffect(() => {
    let active = true
    api.get('/coupons')
      .then(({ data }) => {
        if (!active) return
        setCoupons(data || [])
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Coupons could not be loaded.')
        setCoupons([])
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey, requestVersion])

  const resetForm = () => {
    setForm(blankCoupon)
    setEditingId('')
  }

  const saveCoupon = async (event) => {
    event.preventDefault()
    setBusy(true)
    const payload = {
      ...form,
      code: form.code.trim().toUpperCase(),
      value: Number(form.value),
      minimumAmount: Number(form.minimumAmount),
    }
    try {
      if (editingId) {
        const { data } = await api.put(`/coupons/${editingId}`, payload)
        setCoupons((current) => current.map((coupon) => coupon._id === editingId ? data : coupon))
        toast.success('Coupon updated.')
      } else {
        const { data } = await api.post('/coupons', payload)
        setCoupons((current) => [data, ...current])
        toast.success('Coupon created.')
      }
      resetForm()
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Coupon could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  const toggleCoupon = async (coupon) => {
    try {
      const { data } = await api.put(`/coupons/${coupon._id}`, {
        ...formFromCoupon(coupon),
        isActive: !coupon.isActive,
      })
      setCoupons((current) => current.map((item) => item._id === coupon._id ? data : item))
      toast.success(data.isActive ? 'Coupon activated.' : 'Coupon deactivated.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Coupon status could not be updated.')
    }
  }

  const deleteCoupon = async (coupon) => {
    if (!window.confirm(`Permanently delete coupon ${coupon.code}?`)) return
    try {
      await api.delete(`/coupons/${coupon._id}`)
      setCoupons((current) => current.filter((item) => item._id !== coupon._id))
      if (editingId === coupon._id) resetForm()
      toast.success('Coupon deleted.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Coupon could not be deleted.')
    }
  }

  const updateField = (field) => (event) => {
    const value = field === 'isActive' ? event.target.checked : event.target.value
    setForm((current) => ({ ...current, [field]: value }))
  }

  return (
    <section className="admin-management">
      <div className="admin-heading">
        <div><p className="eyebrow">Promotions</p><h1>Coupons</h1><p className="admin-description">Create, edit, activate, or remove checkout discount codes.</p></div>
      </div>
      <section className="admin-form-card admin-coupon-card">
        <div className="admin-form-section-heading"><div><h2>{editingId ? 'Edit coupon' : 'Create coupon'}</h2><p>Discounts are validated against the order subtotal at checkout.</p></div>{editingId && <button className="admin-action" type="button" onClick={resetForm} aria-label="Cancel editing"><X size={17} /></button>}</div>
        <form onSubmit={saveCoupon}>
          <div className="admin-form-grid admin-coupon-form-grid">
            <label>Coupon code<input required maxLength={30} pattern="[A-Za-z0-9_-]{3,30}" value={form.code} onChange={updateField('code')} placeholder="e.g. WELCOME10" /></label>
            <label>Discount type<select value={form.type} onChange={updateField('type')}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label>
            <label>{form.type === 'percentage' ? 'Discount (%)' : 'Discount (₹)'}<input type="number" required min="0.01" max={form.type === 'percentage' ? 100 : undefined} step="0.01" value={form.value} onChange={updateField('value')} /></label>
            <label>Minimum order (₹)<input type="number" required min="0" step="0.01" value={form.minimumAmount} onChange={updateField('minimumAmount')} /></label>
            <label>Expiry date <span className="optional-label">Optional</span><input type="date" value={form.expiresAt} onChange={updateField('expiresAt')} /></label>
            <label className="admin-coupon-active"><input type="checkbox" checked={form.firstOrderOnly} onChange={updateField('firstOrderOnly')} /> First order only</label>
            <label className="admin-coupon-active"><input type="checkbox" checked={form.stackableWithFirstOrder} onChange={updateField('stackableWithFirstOrder')} /> Stackable with first-order offer</label>
            <label className="admin-coupon-active"><input type="checkbox" checked={form.isActive} onChange={updateField('isActive')} /> Active at checkout</label>
          </div>
          <div className="admin-coupon-form-actions"><button className="button primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save changes' : <><Plus size={16} /> Create coupon</>}</button>{editingId && <button className="admin-secondary-button" type="button" disabled={busy} onClick={resetForm}>Cancel</button>}</div>
        </form>
      </section>
      <div className="admin-management-filters admin-coupon-filters">
        <label className="admin-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search coupon code" aria-label="Search coupon code" /></label>
      </div>
      <section className="admin-table-card" aria-label="Coupons">
        {error && <p className="form-error admin-table-message" role="alert">{error}</p>}
        {loading ? <p className="admin-table-message" role="status">Loading coupons…</p> : error ? null : visibleCoupons.length === 0 ? (
          <div className="admin-empty-state"><p className="eyebrow">Coupons</p><h2>{coupons.length ? 'No matching coupons' : 'No coupons yet'}</h2><p>{coupons.length ? 'Try another code.' : 'Create a coupon above to offer a checkout discount.'}</p></div>
        ) : (
          <div className="admin-products-scroll">
            <table className="admin-products-table admin-coupons-table">
              <thead><tr><th>Code</th><th>Discount</th><th>Minimum order</th><th>Eligibility</th><th>Stacking</th><th>Expiry</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{visibleCoupons.map((coupon) => {
                const expired = coupon.expiresAt && new Date(coupon.expiresAt) < new Date()
                const status = expired ? 'Expired' : coupon.isActive ? 'Active' : 'Inactive'
                return <tr key={coupon._id}>
                  <td><strong>{coupon.code}</strong></td>
                  <td>{coupon.type === 'percentage' ? `${coupon.value}%` : formatMoney(coupon.value)}</td>
                  <td>{formatMoney(coupon.minimumAmount)}</td>
                  <td>{coupon.firstOrderOnly ? 'First order' : 'All customers'}</td>
                  <td>{coupon.stackableWithFirstOrder ? 'With NEWUSER300' : 'No stacking'}</td>
                  <td>{formatDate(coupon.expiresAt)}</td>
                  <td><span className={`admin-status ${status === 'Active' ? 'active' : status === 'Expired' ? 'status-failed' : 'draft'}`}>{status}</span></td>
                  <td><div className="admin-row-actions">
                    <button className="admin-action" type="button" onClick={() => { setEditingId(coupon._id); setForm(formFromCoupon(coupon)); window.scrollTo({ top: 0, behavior: 'smooth' }) }} aria-label={`Edit ${coupon.code}`} title="Edit coupon"><Edit2 size={16} /></button>
                    <button className="admin-secondary-button admin-coupon-toggle" type="button" onClick={() => toggleCoupon(coupon)} disabled={Boolean(expired)}>{coupon.isActive ? 'Deactivate' : 'Activate'}</button>
                    <button className="admin-action danger" type="button" onClick={() => deleteCoupon(coupon)} aria-label={`Delete ${coupon.code}`} title="Delete coupon"><Trash2 size={16} /></button>
                  </div></td>
                </tr>
              })}</tbody>
            </table>
          </div>
        )}
        {error && !loading && <div className="admin-retry-wrap"><button type="button" className="admin-secondary-button" onClick={() => setRequestVersion((current) => current + 1)}>Retry</button></div>}
      </section>
    </section>
  )
}
