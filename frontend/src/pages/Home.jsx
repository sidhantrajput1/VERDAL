import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import api from '../api/client'
import BrandTrustStrip from '../components/BrandTrustStrip'
import CategoryShowcase from '../components/CategoryShowcase'
import NewsletterForm from '../components/NewsletterForm'
import ProductCard from '../components/ProductCard'
import SEO from '../components/SEO'
import { useProducts } from '../hooks/useProducts'

export default function Home() {
  const [categories, setCategories] = useState([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [categoriesError, setCategoriesError] = useState('')
  const { products, loading: productsLoading, error: productsError } = useProducts({ page: 1, limit: 8, sort: 'newest', drop: '001' })

  useEffect(() => {
    const controller = new AbortController()
    api.get('/categories?featured=true', { signal: controller.signal })
      .then(({ data }) => setCategories(data))
      .catch((error) => {
        if (error.name !== 'CanceledError') setCategoriesError(error.response?.data?.message || 'Categories could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoriesLoading(false)
      })
    return () => controller.abort()
  }, [])

  return (
    <main>
      <SEO
        title="VERDEL India | Minimalist Everyday Clothing"
        description="Discover VERDEL's minimalist everyday clothing collection. Explore comfortable T-shirts, shirts, jeans, and timeless essentials."
        structuredData={{
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: 'VERDEL',
          description: 'Rooted in Nature. Made for Everyday.',
          url: window.location.origin,
        }}
      />
      <section className="hero-section">
        <img src="https://images.unsplash.com/photo-1496747611176-843222e1e57c?auto=format&fit=crop&w=1800&q=88" alt="VERDEL lifestyle collection" fetchPriority="high" />
        <div className="hero-overlay" />
        <div className="hero-content">
          <p className="eyebrow">The Everyday Collection</p>
          <h1>Simplicity in Every Thread.</h1>
          <p>Thoughtfully designed essentials for everyday living.</p>
          <div className="hero-actions">
            <Link className="button primary" to="/shop">Shop Collection</Link>
            <Link className="button secondary" to="/shop?sort=newest">Explore New Arrivals</Link>
          </div>
        </div>
      </section>

      <CategoryShowcase categories={categories} loading={categoriesLoading} error={categoriesError} />

      <section className="section">
        <div className="section-heading">
          <div><p className="eyebrow">DROP 001 — Everyday, Reimagined</p><h2>Featured Essentials</h2><p className="section-subtitle">A considered edit for everyday living.</p></div>
          <Link className="text-link" to="/shop">View All Products <ArrowRight size={16} /></Link>
        </div>
        {productsError && <p className="inline-error" role="status">{productsError}</p>}
        {productsLoading ? (
          <div className="product-grid product-skeletons" aria-label="Loading featured products">{[1, 2, 3, 4].map((item) => <div className="product-skeleton" key={item} />)}</div>
        ) : products.length ? (
          <>
            <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>
            <Link className="button outline-button view-all-products" to="/shop">View All Products</Link>
          </>
        ) : <div className="catalog-empty"><h3>New essentials are on the way.</h3><p>Featured pieces will appear here when the catalog is available.</p></div>}
      </section>

      <BrandTrustStrip />

      <section className="brand-story">
        <div className="story-image"><img src="https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=1100&q=85" alt="Natural fabric details" loading="lazy" /></div>
        <div className="story-copy">
          <p className="eyebrow">Our Philosophy</p>
          <h2>Less, But Better.</h2>
          <p>At VERDEL, we believe everyday clothing should be simple, comfortable, and timeless. Inspired by nature and minimalist design, we create versatile essentials that fit naturally into your everyday life.</p>
          <Link className="text-link" to="/about">Discover Our Story <ArrowRight size={16} /></Link>
        </div>
      </section>

      <section className="editorial">
        <img src="https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1600&q=85" alt="VERDEL everyday clothing editorial" loading="lazy" />
        <div><p>Designed to live in.</p><h2>Made for real days.</h2></div>
      </section>

      <section className="newsletter">
        <p className="eyebrow">VERDEL Journal</p>
        <h2>Stay Rooted.</h2>
        <p>Be the first to know about new drops, everyday essentials, and exclusive updates.</p>
        <NewsletterForm />
      </section>
    </main>
  )
}
