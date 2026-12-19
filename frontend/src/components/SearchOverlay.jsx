import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import api, { normalizeProduct } from '../api/client'

export default function SearchOverlay({ open, onClose }) {
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)
  const navigate = useNavigate()
  const [matches, setMatches] = useState([])
  const [searchError, setSearchError] = useState('')

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      return undefined
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      api.get('/products', { params: { search: query.trim(), limit: 4 }, signal: controller.signal })
        .then(({ data }) => setMatches((data.products || []).map(normalizeProduct)))
        .catch((error) => {
          if (error.name !== 'CanceledError') setSearchError(error.response?.data?.message || 'Product suggestions are unavailable.')
        })
    }, 180)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [open, query])

  if (!open) return null

  const close = () => {
    setQuery('')
    setMatches([])
    setSearchError('')
    onClose()
  }

  const search = (event) => {
    event.preventDefault()
    if (!query.trim()) return
    navigate(`/shop?search=${encodeURIComponent(query.trim())}`)
    close()
  }

  return (
    <div className="header-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close()
    }}>
      <section className="search-overlay" role="dialog" aria-modal="true" aria-label="Search products">
        <div className="search-overlay-top">
          <form onSubmit={search}>
            <Search size={20} aria-hidden="true" />
            <input ref={inputRef} value={query} onChange={(event) => { setMatches([]); setSearchError(''); setQuery(event.target.value) }} placeholder="Search essentials..." aria-label="Search products" />
            <button type="button" className="header-icon-button" aria-label="Close search" onClick={close}><X size={20} /></button>
          </form>
        </div>
        {matches.length > 0 && (
          <div className="search-results">
            <p>Products</p>
            {matches.map((product) => (
              <Link to={`/product/${product.slug}`} key={product.id} onClick={close}>
                <img src={product.image} alt="" />
                <span>{product.name}</span>
                <strong>₹{product.price}</strong>
              </Link>
            ))}
          </div>
        )}
        {searchError && <p className="search-empty" role="status">{searchError}</p>}
        {query.trim().length >= 2 && matches.length === 0 && !searchError && <p className="search-empty">No matching products. Press Enter to search the collection.</p>}
      </section>
    </div>
  )
}
