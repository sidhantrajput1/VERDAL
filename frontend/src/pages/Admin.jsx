import { useState } from 'react'
import { BarChart3, Package, ShoppingCart, Ticket, Truck, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import AdminDashboard from '../components/admin/AdminDashboard'
import AdminCoupons from '../components/admin/AdminCoupons'
import AdminCustomers from '../components/admin/AdminCustomers'
import AdminOrders from '../components/admin/AdminOrders'
import AdminProductForm from '../components/admin/AdminProductForm'
import AdminProducts from '../components/admin/AdminProducts'
import AdminShipments from '../components/admin/AdminShipments'
import { useShop } from '../context/ShopContext'
import { getAuthToken } from '../auth/session'

const navigation = [
  { id: 'dashboard', label: 'Dashboard', Icon: BarChart3 },
  { id: 'products', label: 'Products', Icon: Package },
  { id: 'orders', label: 'Orders', Icon: ShoppingCart },
  { id: 'shipping', label: 'Shipping', Icon: Truck },
  { id: 'customers', label: 'Customers', Icon: Users },
  { id: 'coupons', label: 'Coupons', Icon: Ticket },
]

function hasAdminAccess(token) {
  if (!token || getAuthToken() !== token) return false
  try {
    return JSON.parse(localStorage.getItem('verdel-user') || '{}').role === 'admin'
  } catch {
    return false
  }
}

export default function Admin() {
  const { token } = useShop()
  const authorized = hasAdminAccess(token)
  const [activeView, setActiveView] = useState('dashboard')
  const [editingProductId, setEditingProductId] = useState('')
  const [productFormOpen, setProductFormOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  if (!authorized) return (
    <main className="admin-access-page">
      <p className="eyebrow">VERDEL Admin</p><h1>Administrator access required</h1>
      <p>Sign in with an account that has the administrator role to manage the catalog.</p>
      <Link to="/auth" className="button primary">Sign In</Link>
    </main>
  )

  const openNewProduct = () => {
    setEditingProductId('')
    setProductFormOpen(true)
    setActiveView('products')
  }

  const openEditProduct = (id) => {
    setEditingProductId(id)
    setProductFormOpen(true)
  }

  const closeProductForm = () => {
    setProductFormOpen(false)
    setEditingProductId('')
  }

  const productSaved = () => {
    closeProductForm()
    setRefreshKey((current) => current + 1)
  }

  return (
    <main className="admin-page">
      <aside className="admin-sidebar">
        <h2>VERDEL Admin</h2>
        <nav aria-label="Admin navigation">
          {navigation.map(({ id, label, Icon }) => (
            <button type="button" className={activeView === id ? 'active' : ''} aria-current={activeView === id ? 'page' : undefined} key={id} onClick={() => {
              if (productFormOpen) closeProductForm()
              setActiveView(id)
            }}>
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </nav>
      </aside>
      <section className="admin-content">
        {activeView === 'dashboard' && <AdminDashboard onAddProduct={openNewProduct} onViewProducts={() => setActiveView('products')} refreshKey={refreshKey} />}
        {activeView === 'products' && (productFormOpen
          ? <AdminProductForm key={editingProductId || 'new-product'} productId={editingProductId} onCancel={closeProductForm} onSaved={productSaved} />
          : <AdminProducts onAdd={openNewProduct} onEdit={openEditProduct} refreshKey={refreshKey} />)}
        {activeView === 'orders' && <AdminOrders refreshKey={refreshKey} />}
        {activeView === 'shipping' && <AdminShipments />}
        {activeView === 'customers' && <AdminCustomers refreshKey={refreshKey} />}
        {activeView === 'coupons' && <AdminCoupons refreshKey={refreshKey} />}
      </section>
    </main>
  )
}
