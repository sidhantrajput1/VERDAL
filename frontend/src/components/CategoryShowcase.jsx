import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function CategoryShowcase({ categories, loading, error }) {
  return (
    <section className="section category-showcase">
      <div className="section-heading">
        <div><p className="eyebrow">Curated For You</p><h2>Explore the Essentials</h2><p className="section-subtitle">Everyday pieces. Timeless by design.</p></div>
        <Link className="text-link" to="/shop">View All <ArrowRight size={16} /></Link>
      </div>
      {error && <p className="inline-error" role="status">{error}</p>}
      {loading ? (
        <div className="category-grid category-skeletons" aria-label="Loading categories">
          {[1, 2, 3, 4].map((item) => <div className="category-skeleton" key={item} />)}
        </div>
      ) : (
        <div className="category-grid">
          {categories.map((category) => (
            <Link className="category-card" to={`/shop?category=${encodeURIComponent(category.slug)}`} key={category.slug}>
              <img src={category.image} alt={`${category.name} collection`} loading="lazy" />
              <span className="category-card-shade" />
              <div><h3>{category.name}</h3><span>Explore Collection <ArrowRight size={14} /></span></div>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
