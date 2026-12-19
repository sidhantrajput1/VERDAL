import { useEffect, useMemo, useState } from 'react'
import { Edit2, Eye, Package, Plus, Search, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import api from '../../api/client'

const pageSize = 12

export default function AdminProducts({ onAdd, onEdit, refreshKey }) {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 })
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [stockStatus, setStockStatus] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [requestVersion, setRequestVersion] = useState(0)
  const query = useMemo(() => new URLSearchParams({
    search,
    category,
    stockStatus,
    sort,
    page: String(page),
    limit: String(pageSize),
  }).toString(), [search, category, stockStatus, sort, page])

  useEffect(() => {
    api.get('/categories')
      .then(({ data }) => setCategories(data))
      .catch((requestError) => toast.error(requestError.response?.data?.message || 'Categories could not be loaded.'))
  }, [])

  useEffect(() => {
    let active = true
    api.get(`/admin/products?${query}`)
      .then(({ data }) => {
        if (!active) return
        setProducts(data.products || [])
        setPagination(data.pagination || { page: 1, total: 0, pages: 0 })
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Products could not be loaded.')
        setProducts([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [query, refreshKey, requestVersion])

  const removeProduct = async (product) => {
    if (!window.confirm(`Delete “${product.name}”? This removes it from the storefront.`)) return
    try {
      await api.delete(`/products/${product._id}`)
      setProducts((current) => current.filter((item) => item._id !== product._id))
      setPagination((current) => ({ ...current, total: Math.max(0, current.total - 1) }))
      if (products.length === 1 && page > 1) setPage((current) => current - 1)
      toast.success('Product deleted.')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Product could not be deleted.')
    }
  }

  const setFilter = (setter) => (event) => {
    setter(event.target.value)
    setPage(1)
  }

  return (
    <section className="admin-products">
      <div className="admin-heading">
        <div><p className="eyebrow">Catalog</p><h1>Products</h1><p className="admin-description">Manage your VERDEL product collection.</p></div>
        <button className="button primary admin-add-product" type="button" onClick={onAdd}><Plus size={17} /> Add Product</button>
      </div>
      <div className="admin-product-filters">
        <label className="admin-search"><Search size={17} /><input value={search} onChange={setFilter(setSearch)} placeholder="Search name or SKU" aria-label="Search products by name or SKU" /></label>
        <label><span className="sr-only">Filter by category</span><select value={category} onChange={setFilter(setCategory)}><option value="">All categories</option>{categories.map((item) => <option value={item._id} key={item._id}>{item.name}</option>)}</select></label>
        <label><span className="sr-only">Filter by stock status</span><select value={stockStatus} onChange={setFilter(setStockStatus)}><option value="">All stock</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select></label>
        <label><span className="sr-only">Sort products</span><select value={sort} onChange={setFilter(setSort)}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="priceAsc">Price: Low to High</option><option value="priceDesc">Price: High to Low</option><option value="nameAsc">Product Name: A–Z</option><option value="nameDesc">Product Name: Z–A</option></select></label>
      </div>
      <section className="admin-table-card" aria-label="Products list">
        {error && <p className="form-error admin-table-message" role="alert">{error}</p>}
        {loading ? <p className="admin-table-message" role="status">Loading products…</p> : error ? null : products.length === 0 ? (
          <div className="admin-empty-state"><p className="eyebrow">Catalog</p><h2>No products found</h2><p>Try changing your search or filters, or add your first product.</p><button className="button primary" type="button" onClick={onAdd}><Plus size={16} /> Add Product</button></div>
        ) : (
          <>
            <div className="admin-products-scroll">
              <table className="admin-products-table">
                <thead><tr><th>Image</th><th>Product Name</th><th>SKU</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>{products.map((product) => (
                  <tr key={product._id}>
                    <td>{product.images?.[0] ? <img className="admin-product-thumb" src={product.images[0]} alt="" /> : <span className="admin-product-thumb-placeholder"><Package size={18} /></span>}</td>
                    <td><strong>{product.name}</strong>{product.isFeatured && <span className="admin-inline-tag">Featured</span>}</td>
                    <td>{product.sku || '—'}</td>
                    <td>{product.category?.name || 'Uncategorized'}</td>
                    <td><strong>₹{product.price}</strong>{product.originalPrice > product.price && <small className="admin-original-price">₹{product.originalPrice}</small>}</td>
                    <td><span className={`admin-stock${product.stock === 0 ? ' out' : product.stock <= (product.lowStockThreshold ?? 5) ? ' low' : ''}`}>{product.stock === 0 ? 'Out of stock' : product.stock <= (product.lowStockThreshold ?? 5) ? `Low · ${product.stock}` : product.stock}</span></td>
                    <td><span className={`admin-status ${product.isActive ? 'active' : 'draft'}`}>{product.isActive ? 'Active' : 'Draft'}</span></td>
                    <td><div className="admin-row-actions">
                      {product.isActive
                        ? <Link className="admin-action" to={`/product/${product.slug}`} target="_blank" rel="noreferrer" aria-label={`View ${product.name}`} title="View product"><Eye size={16} /></Link>
                        : <button className="admin-action" type="button" disabled aria-label={`${product.name} is a draft`} title="Drafts are not visible on the storefront"><Eye size={16} /></button>}
                      <button className="admin-action" type="button" onClick={() => onEdit(product._id)} aria-label={`Edit ${product.name}`} title="Edit product"><Edit2 size={16} /></button>
                      <button className="admin-action danger" type="button" onClick={() => removeProduct(product)} aria-label={`Delete ${product.name}`} title="Delete product"><Trash2 size={16} /></button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="admin-pagination">
              <span>{pagination.total} product{pagination.total === 1 ? '' : 's'}</span>
              <div><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Previous page">Previous</button><span>Page {pagination.page || page} of {Math.max(1, pagination.pages || 1)}</span><button type="button" onClick={() => setPage((current) => Math.min(pagination.pages || 1, current + 1))} disabled={page >= pagination.pages}>Next</button></div>
            </div>
          </>
        )}
        {error && !loading && <div className="admin-retry-wrap"><button type="button" className="admin-secondary-button" onClick={() => setRequestVersion((current) => current + 1)}>Retry</button></div>}
      </section>
    </section>
  )
}
