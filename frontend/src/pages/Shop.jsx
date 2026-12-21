import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SlidersHorizontal, X } from 'lucide-react'
import ProductCard from '../components/ProductCard'
import SEO from '../components/SEO'
import { useProducts } from '../hooks/useProducts'

const categories = [
  ['T-Shirts', 't-shirts'],
  ['Shirts', 'shirts'],
  ['Jeans', 'jeans'],
  ["Women's Wear", 'womens-wear'],
]
const sizes = ['S', 'M', 'L', 'XL']
const colors = ['Black', 'Beige', 'Forest Green', 'Off-White']
const MIN_PRICE = 49
const MAX_PRICE = 3999

function FilterChips({ searchParams, update }) {
  const chips = []
  for (const [label, key] of categories) {
    if (searchParams.get('category') === key) chips.push({ key: 'category', value: key, label })
  }
  const audience = searchParams.get('audience')
  if (audience) chips.push({ key: 'audience', value: audience, label: audience === 'women' ? "Women's" : "Men's" })
  for (const key of ['size', 'color']) {
    for (const value of (searchParams.get(key) || '').split(',').filter(Boolean)) {
      chips.push({ key, value, label: value })
    }
  }
  const low = Number(searchParams.get('minPrice') || MIN_PRICE)
  const high = Number(searchParams.get('maxPrice') || MAX_PRICE)
  if (low !== MIN_PRICE || high !== MAX_PRICE) chips.push({ key: 'price', value: '', label: `₹${low}–₹${high}` })
  return chips.length ? (
    <div className="active-filter-chips" aria-label="Active filters">
      {chips.map((chip) => <button key={`${chip.key}-${chip.value}`} onClick={() => update(chip.key, chip.value, true)}>{chip.label}<X size={13} /></button>)}
    </div>
  ) : null
}

export default function Shop() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const category = searchParams.get('category') || ''
  const selectedSizes = (searchParams.get('size') || '').split(',').filter(Boolean)
  const selectedColors = (searchParams.get('color') || '').split(',').filter(Boolean)
  const minPrice = Number(searchParams.get('minPrice') || MIN_PRICE)
  const maxPrice = Number(searchParams.get('maxPrice') || MAX_PRICE)
  const sort = searchParams.get('sort') === 'new' ? 'newest' : (searchParams.get('sort') || 'newest')
  const page = Math.max(1, Number(searchParams.get('page') || 1))
  const search = searchParams.get('search') || ''
  const query = {
    category,
    size: selectedSizes.join(','),
    color: selectedColors.join(','),
    minPrice,
    maxPrice,
    sort,
    page,
    limit: 12,
    search,
    audience: searchParams.get('audience') || '',
  }
  const { products, pagination, loading, error } = useProducts(query)

  useEffect(() => {
    if (!filtersOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setFiltersOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [filtersOpen])

  const update = (key, value, remove = false) => {
    const params = new URLSearchParams(searchParams)
    params.delete('page')
    if (key === 'price') {
      params.delete('minPrice')
      params.delete('maxPrice')
    } else if (remove && ['size', 'color'].includes(key)) {
      const values = (params.get(key) || '').split(',').filter((item) => item && item !== value)
      if (values.length) params.set(key, values.join(','))
      else params.delete(key)
    } else if (remove) {
      params.delete(key)
    } else if (value) {
      params.set(key, value)
    } else {
      params.delete(key)
    }
    setSearchParams(params)
  }

  const toggleMulti = (key, value, selected) => {
    const values = new Set((searchParams.get(key) || '').split(',').filter(Boolean))
    if (selected) values.delete(value)
    else values.add(value)
    update(key, [...values].join(','))
  }

  const clearFilters = () => {
    const params = new URLSearchParams(searchParams)
    for (const key of ['category', 'audience', 'size', 'color', 'minPrice', 'maxPrice', 'page']) params.delete(key)
    setSearchParams(params)
  }

  const setPage = (nextPage) => {
    const params = new URLSearchParams(searchParams)
    params.set('page', String(nextPage))
    setSearchParams(params)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const filterPanel = (
    <div className="shop-filter-content">
      <div className="filter-title-row"><h2>Filters</h2><button className="mobile-filter-close" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><X size={20} /></button></div>
      <div className="filter-group">
        <h3>Category</h3>
        {categories.map(([name, slug]) => (
          <label className="filter-check" key={slug}>
            <input type="radio" name="category" checked={category === slug} onChange={() => update('category', category === slug ? '' : slug)} />
            <span>{name}</span>
          </label>
        ))}
      </div>
      <div className="filter-group">
        <h3>Size</h3>
        {sizes.map((size) => (
          <label className="filter-check" key={size}>
            <input type="checkbox" checked={selectedSizes.includes(size)} onChange={() => toggleMulti('size', size, selectedSizes.includes(size))} />
            <span>{size}</span>
          </label>
        ))}
      </div>
      <div className="filter-group">
        <h3>Color</h3>
        {colors.map((color) => (
          <label className="filter-check" key={color}>
            <input type="checkbox" checked={selectedColors.includes(color)} onChange={() => toggleMulti('color', color, selectedColors.includes(color))} />
            <span>{color}</span>
          </label>
        ))}
      </div>
      <div className="filter-group price-filter-group">
        <h3>Price Range</h3>
        <p>₹{minPrice} – ₹{maxPrice}</p>
        <label>Minimum price <input aria-label="Minimum price" type="range" min={MIN_PRICE} max={maxPrice} step="50" value={minPrice} onChange={(event) => update('minPrice', event.target.value)} /></label>
        <label>Maximum price <input aria-label="Maximum price" type="range" min={minPrice} max={MAX_PRICE} step="50" value={maxPrice} onChange={(event) => update('maxPrice', event.target.value)} /></label>
      </div>
      <button className="clear-filters-button" onClick={clearFilters}>Clear All Filters</button>
      <button className="button primary apply-filters-button" onClick={() => setFiltersOpen(false)}>Show {pagination.total} Products</button>
    </div>
  )

  return (
    <main className="shop-page">
      <SEO title="Shop All Essentials | VERDEL India" description="Browse VERDEL T-shirts, shirts, jeans, and women's everyday essentials. Filter by size, color, and price." />
      <div className="page-banner"><p className="eyebrow">VERDEL Collection</p><h1>{search ? `Search: ${search}` : 'Shop All Essentials'}</h1></div>
      <div className="shop-toolbar">
        <button className="filter-toggle" onClick={() => setFiltersOpen(true)} aria-expanded={filtersOpen}><SlidersHorizontal size={18} /> Filters</button>
        <span>{loading ? 'Updating products…' : `${pagination.total} products`}</span>
        <label className="sort-control">Sort by
          <select value={sort} onChange={(event) => update('sort', event.target.value)} aria-label="Sort products">
            <option value="newest">Newest</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </label>
      </div>
      <div className="shop-layout">
        <aside className="filters shop-sidebar">{filterPanel}</aside>
        <div className="shop-results">
          <FilterChips searchParams={searchParams} update={update} />
          {error && <div className="catalog-error" role="alert">{error}</div>}
          {loading ? (
            <div className="product-grid product-skeletons">{[1, 2, 3, 4, 5, 6].map((item) => <div className="product-skeleton" key={item} />)}</div>
          ) : products.length ? (
            <div className="product-grid shop-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>
          ) : !error ? (
            <div className="catalog-empty"><h2>No essentials match those filters.</h2><p>Try adjusting your filters to find your fit.</p><button className="button outline-button" onClick={clearFilters}>Clear All Filters</button></div>
          ) : null}
          {pagination.pages > 1 && <nav className="pagination" aria-label="Product pages">
            <button disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page} of {pagination.pages}</span>
            <button disabled={page >= pagination.pages || loading} onClick={() => setPage(page + 1)}>Next</button>
          </nav>}
        </div>
      </div>
      {filtersOpen && <div className="filter-drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setFiltersOpen(false) }}>
        <aside className="filter-drawer" role="dialog" aria-modal="true" aria-label="Product filters">{filterPanel}</aside>
      </div>}
    </main>
  )
}
