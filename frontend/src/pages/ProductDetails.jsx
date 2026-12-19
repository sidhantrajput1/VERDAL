import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Heart, Minus, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import api, { getVariantStock, normalizeProduct } from '../api/client'
import { useShop } from '../context/ShopContext'
import ProductCard from '../components/ProductCard'
import ReviewSection from '../components/ReviewSection'
import SEO from '../components/SEO'
import SizeChartModal from '../components/SizeChartModal'
import { useProducts } from '../hooks/useProducts'

const whatsappNumber = String(import.meta.env.VITE_WHATSAPP_BUSINESS_NUMBER || '').replace(/\D/g, '')

export default function ProductDetails() {
  const { id: slug } = useParams()
  const [productResult, setProductResult] = useState(null)
  const currentProductResult = productResult?.slug === slug ? productResult : null
  const product = currentProductResult?.product || null
  const loading = !currentProductResult
  const error = currentProductResult?.error || ''
  const [selection, setSelection] = useState({ slug: '', size: '', color: '' })
  const size = selection.slug === slug && product?.sizes.includes(selection.size) ? selection.size : ''
  const color = selection.slug === slug && product?.colors.includes(selection.color) ? selection.color : product?.colors[0] || ''
  const [quantity, setQuantity] = useState(1)
  const [gallerySelection, setGallerySelection] = useState({ slug: '', index: 0 })
  const selectedImage = gallerySelection.slug === slug ? gallerySelection.index : 0
  const [expandedDescriptionSlug, setExpandedDescriptionSlug] = useState('')
  const [sizeChartOpen, setSizeChartOpen] = useState(false)
  const [validationError, setValidationError] = useState('')
  const { addToCart, toggleWishlist, wishlist } = useShop()
  const { products: relatedProducts } = useProducts({ category: product?.categorySlug || '__loading__', limit: 5, sort: 'newest' })

  useEffect(() => {
    const controller = new AbortController()
    api.get(`/products/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then(({ data }) => {
        setProductResult({ slug, product: normalizeProduct(data), error: '' })
      })
      .catch((requestError) => {
        if (requestError.name !== 'CanceledError') {
          setProductResult({ slug, product: null, error: requestError.response?.data?.message || 'Product details could not be loaded.' })
        }
      })
    return () => controller.abort()
  }, [slug])

  const variant = product?.colorVariants.find((item) => item.name === color)
  const images = variant?.images?.length ? variant.images : product?.images || []
  const descriptionSummary = product?.shortDescription || product?.description || ''
  const descriptionExpanded = expandedDescriptionSlug === slug
  const canExpandDescription = Boolean(product?.description && (
    product.description.length > 120
    || (product.shortDescription && product.shortDescription !== product.description)
  ))
  const selectedStock = product ? getVariantStock(product, color, size) : 0
  const availableSizes = product?.sizes || []
  const whatsappUrl = useMemo(() => {
    if (!product || !whatsappNumber || !size || !color) return ''
    const productUrl = `${window.location.origin}/product/${encodeURIComponent(product.slug)}`
    const message = [
      `Hello VERDEL, I would like to enquire about: ${product.name}`,
      `Size: ${size}`,
      `Color: ${color}`,
      `Quantity: ${quantity}`,
      `Price: ₹${product.price} each`,
      `Product: ${productUrl}`,
    ].join('\n')
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
  }, [product, size, color, quantity])

  if (loading) return <main className="empty-page"><p className="eyebrow">VERDEL Essentials</p><h1>Loading product…</h1></main>
  if (error || !product) return <main className="empty-page"><p className="eyebrow">VERDEL Essentials</p><h1>{error || 'Product not found'}</h1><Link className="button primary" to="/shop">Return to Shop</Link></main>

  const submitAdd = () => {
    if (!size || !color) {
      setValidationError('Please select both a size and color.')
      return
    }
    if (selectedStock < quantity) {
      setValidationError(`Only ${selectedStock} available for this size and color.`)
      return
    }
    setValidationError('')
    addToCart(product, size, color, quantity)
    toast.success('Added to your shopping bag.')
  }

  const selectColor = (name) => {
    setSelection({ slug, color: name, size: '' })
    setGallerySelection({ slug, index: 0 })
  }

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: images,
    sku: product.slug,
    brand: { '@type': 'Brand', name: 'VERDEL' },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: product.price,
      availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `${window.location.origin}/product/${encodeURIComponent(product.slug)}`,
    },
  }

  return (
    <main className="product-page">
      <SEO title={`${product.name} | VERDEL India`} description={product.description || `Shop ${product.name} from VERDEL. Thoughtful everyday clothing, available in selected sizes and colors.`} image={images[0]} structuredData={productJsonLd} />
      <div className="product-detail">
        <div className="gallery">
          <img className="main-image" src={images[selectedImage] || product.image} alt={`${product.name}${color ? ` in ${color}` : ''}`} fetchPriority="high" />
          {images.length > 1 && <div className="pdp-thumbnails" aria-label="Product images">{images.map((image, index) => (
            <button type="button" className={index === selectedImage ? 'active' : ''} key={image} aria-label={`View product image ${index + 1}`} onClick={() => setGallerySelection({ slug, index })}><img src={image} alt="" loading="lazy" /></button>
          ))}</div>}
        </div>
        <div className="product-detail-copy">
          <p className="eyebrow">{product.categoryName || 'VERDEL Essentials'}{product.isDemo && ' · Demo Inventory'}</p>
          <h1>{product.name}</h1>
          <div className="detail-price"><strong>₹{product.price}</strong>{product.originalPrice > product.price && <><span>₹{product.originalPrice}</span><em>{Math.round((1 - product.price / product.originalPrice) * 100)}% off</em></>}</div>
          <p className="tax-note">Inclusive of all taxes</p>
          {descriptionSummary && <div className="product-description">
            <p className={`description${descriptionExpanded ? '' : ' description-collapsed'}`}>{descriptionExpanded && product.shortDescription ? product.description : descriptionSummary}</p>
            {canExpandDescription && <button type="button" className="description-toggle" aria-expanded={descriptionExpanded} onClick={() => setExpandedDescriptionSlug(descriptionExpanded ? '' : slug)}>{descriptionExpanded ? 'See less' : 'See more'}</button>}
          </div>}
          {product.fitType && <p className="fit-detail"><strong>Fit:</strong> {product.fitType}{product.fitDescription ? ` — ${product.fitDescription}` : ''}</p>}

          <div className="option-block">
            <div className="option-heading"><strong>Color: {color || 'Select a color'}</strong><span>{variant?.name}</span></div>
            <div className="variant-swatches">{product.colorVariants.map((item) => (
              <button
                type="button"
                key={item.name}
                className={`variant-swatch${color === item.name ? ' selected' : ''}`}
                style={{ '--swatch': item.swatch || '#e8dfd1' }}
                aria-label={`Select color ${item.name}`}
                aria-pressed={color === item.name}
                onClick={() => selectColor(item.name)}
              />
            ))}</div>
          </div>
          <div className="option-block">
            <div className="option-heading"><strong>Select Size</strong><button type="button" onClick={() => setSizeChartOpen(true)}>Size Guide</button></div>
            <div className="size-options">{availableSizes.map((item) => {
              const stock = getVariantStock(product, color, item)
              return <button type="button" key={item} disabled={stock < 1} aria-pressed={size === item} className={size === item ? 'selected' : ''} onClick={() => { setSelection({ slug, size: item, color }); setValidationError('') }}>{item}</button>
            })}</div>
          </div>
          <p className={selectedStock > 0 ? 'stock-message' : 'stock-message out-of-stock'} role="status">{size ? (selectedStock > 0 ? `${selectedStock} available` : 'Currently out of stock') : product.stock > 0 ? 'In stock · Select a size to check availability' : 'Currently out of stock'}</p>
          {validationError && <p className="form-error" role="alert">{validationError}</p>}
          <div className="purchase-row">
            <div className="quantity" aria-label="Quantity">
              <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={15} /></button>
              <span>{quantity}</span>
              <button type="button" aria-label="Increase quantity" disabled={Boolean(size) && quantity >= selectedStock} onClick={() => setQuantity(Math.min(size ? selectedStock : product.stock, quantity + 1))}><Plus size={15} /></button>
            </div>
            <button type="button" className="button primary buy-button" onClick={submitAdd} disabled={!product.stock}>Add to Cart</button>
            <button type="button" className="wish-button" aria-label={wishlist.includes(product.id) ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={wishlist.includes(product.id)} onClick={() => toggleWishlist(product.id)}><Heart size={19} fill={wishlist.includes(product.id) ? 'currentColor' : 'none'} /></button>
          </div>
          {whatsappUrl ? <a className="button whatsapp-button" href={whatsappUrl} target="_blank" rel="noreferrer">Order on WhatsApp</a> : !whatsappNumber ? <p className="whatsapp-unavailable">WhatsApp ordering is unavailable until VERDEL configures its Business number.</p> : <p className="whatsapp-unavailable">Select a size and color to prepare a WhatsApp product enquiry.</p>}

          <div className="accordions">
            <details><summary>Product Details</summary><p>{product.description}{product.isDemo && <span className="demo-label"> Demo inventory</span>}</p></details>
            <details><summary>Fabric & Fit</summary>
              {product.fabricComposition || product.fabricGsm || product.fabricType || product.modelInfo ? (
                <ul className="detail-list">
                  {product.fabricComposition && <li>Composition: {product.fabricComposition}</li>}
                  {product.fabricGsm && <li>Fabric weight: {product.fabricGsm} GSM</li>}
                  {product.fabricType && <li>Fabric: {product.fabricType}</li>}
                  {product.modelInfo && <li>Model: {product.modelInfo}</li>}
                </ul>
              ) : <p>Fabric specifications are not yet verified for this demo item.</p>}
            </details>
            <details><summary>Care Instructions</summary><ul className="detail-list">{(product.careInstructions?.length ? product.careInstructions : ['Wash inside out with similar colours.', 'Avoid excessive heat.', 'Follow the garment care label.']).map((item) => <li key={item}>{item}</li>)}</ul></details>
            <details><summary>Shipping & Exchanges</summary><p>Delivery and exchange eligibility depend on your PIN code and the published policy. Please review the applicable terms before ordering.</p></details>
          </div>
        </div>
      </div>

      <section className="section">
        <div className="section-heading"><div><p className="eyebrow">You May Also Like</p><h2>Related Essentials</h2></div></div>
        <div className="product-grid">{relatedProducts.filter((item) => item.id !== product.id).slice(0, 4).map((item) => <ProductCard key={item.id} product={item} />)}</div>
      </section>
      <ReviewSection productSlug={product.slug} />
      <div className="sticky-purchase-bar">
        <span><strong>₹{product.price}</strong><small>{product.name}</small></span>
        <button type="button" className="button primary" onClick={submitAdd} disabled={!product.stock}>Add to Cart</button>
      </div>
      {sizeChartOpen && <SizeChartModal product={product} onClose={() => setSizeChartOpen(false)} />}
    </main>
  )
}
