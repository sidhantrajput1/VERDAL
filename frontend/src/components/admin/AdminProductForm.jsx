import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, ImagePlus, Plus, Star, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../api/client'

const sizesList = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const presetColors = [
  { name: 'Black', swatch: '#111111' },
  { name: 'White', swatch: '#ffffff' },
  { name: 'Beige', swatch: '#d9cdb8' },
  { name: 'Forest Green', swatch: '#1b3b2b' },
]

const blankForm = {
  name: '',
  slug: '',
  sku: '',
  category: '',
  shortDescription: '',
  description: '',
  status: 'draft',
  regularPrice: '',
  salePrice: '',
  costPrice: '',
  stock: '0',
  lowStockThreshold: '5',
  material: '',
  fitType: 'regular',
  careInstructions: '',
  tags: '',
  gender: 'unisex',
  isFeatured: false,
  isNewArrival: false,
}

const slugify = (value) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export default function AdminProductForm({ productId, onCancel, onSaved }) {
  const [form, setForm] = useState(blankForm)
  const [workingProductId, setWorkingProductId] = useState(productId || '')
  const [categories, setCategories] = useState([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [categoriesError, setCategoriesError] = useState('')
  const [sizes, setSizes] = useState([])
  const [variants, setVariants] = useState([])
  const [images, setImages] = useState([])
  const [customColor, setCustomColor] = useState('')
  const [customSwatch, setCustomSwatch] = useState('#b8b2a5')
  const [slugEdited, setSlugEdited] = useState(Boolean(productId))
  const [loading, setLoading] = useState(Boolean(productId))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const previewUrls = useRef(new Set())
  const fileInput = useRef(null)
  const discount = useMemo(() => {
    const regular = Number(form.regularPrice)
    const sale = Number(form.salePrice)
    return regular > 0 && sale > 0 && sale < regular ? Math.round((1 - sale / regular) * 100) : 0
  }, [form.regularPrice, form.salePrice])
  const totalStock = variants.length
    ? variants.reduce((sum, variant) => sum + variant.inventory.reduce((total, item) => total + (Number(item.stock) || 0), 0), 0)
    : Number(form.stock) || 0

  useEffect(() => {
    api.get('/categories')
      .then(({ data }) => setCategories(data))
      .catch((requestError) => {
        const message = requestError.response?.data?.message || 'Categories could not be loaded.'
        setCategoriesError(message)
        toast.error(message)
      })
      .finally(() => setCategoriesLoading(false))
  }, [])

  useEffect(() => {
    if (!productId) return
    let active = true
    api.get(`/admin/products/${productId}`)
      .then(({ data: product }) => {
        if (!active) return
        const categoryId = typeof product.category === 'object' ? product.category?._id : product.category
        const assetByUrl = new Map((product.imageAssets || []).map((asset) => [asset.url, asset.publicId]))
        setForm({
          ...blankForm,
          name: product.name || '',
          slug: product.slug || '',
          sku: product.sku || '',
          category: categoryId || '',
          shortDescription: product.shortDescription || '',
          description: product.description || '',
          status: product.isActive ? 'active' : 'draft',
          regularPrice: String(product.originalPrice ?? product.price ?? ''),
          salePrice: product.originalPrice > product.price ? String(product.price) : '',
          costPrice: product.costPrice == null ? '' : String(product.costPrice),
          stock: String(product.stock || 0),
          lowStockThreshold: String(product.lowStockThreshold ?? 5),
          material: product.fabricType || '',
          fitType: product.fitType || 'regular',
          careInstructions: (product.careInstructions || []).join('\n'),
          tags: (product.tags || []).join(', '),
          gender: product.gender || 'unisex',
          isFeatured: Boolean(product.isFeatured),
          isNewArrival: Boolean(product.isNewArrival),
        })
        setSizes(product.sizes || [])
        setVariants(product.colorVariants || [])
        setImages((product.images || []).map((url) => ({ url, publicId: assetByUrl.get(url) || '' })))
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Product details could not be loaded.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [productId])

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
    previewUrls.current.clear()
  }, [])

  const changeField = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setForm((current) => ({ ...current, [field]: value }))
    if (field === 'name' && !slugEdited) setForm((current) => ({ ...current, slug: slugify(value) }))
  }

  const toggleSize = (size) => {
    const nextSizes = sizes.includes(size) ? sizes.filter((item) => item !== size) : [...sizes, size]
    setSizes(nextSizes)
    setVariants((current) => current.map((variant) => ({
      ...variant,
      inventory: nextSizes.map((item) => variant.inventory.find((entry) => entry.size === item) || { size: item, stock: 0, sku: '' }),
    })))
  }

  const toggleColor = (color) => {
    setVariants((current) => {
      if (current.some((item) => item.name === color.name)) return current.filter((item) => item.name !== color.name)
      return [...current, {
        name: color.name,
        swatch: color.swatch,
        images: [],
        inventory: sizes.map((size) => ({ size, stock: 0, sku: '' })),
      }]
    })
  }

  const addCustomColor = () => {
    const name = customColor.trim()
    if (!name) return
    if (variants.some((variant) => variant.name.toLowerCase() === name.toLowerCase())) {
      toast.error('That color is already selected.')
      return
    }
    toggleColor({ name, swatch: customSwatch })
    setCustomColor('')
  }

  const updateVariantInventory = (colorName, size, field, value) => {
    setVariants((current) => current.map((variant) => variant.name !== colorName ? variant : {
      ...variant,
      inventory: variant.inventory.map((item) => item.size === size ? { ...item, [field]: value } : item),
    }))
  }

  const addImages = (event) => {
    const selected = Array.from(event.target.files || [])
    const remaining = Math.max(0, 8 - images.length)
    const accepted = selected.filter((file) => /\.(jpe?g|png|webp)$/i.test(file.name) && file.size <= 5 * 1024 * 1024)
    if (accepted.length !== selected.length) toast.error('Choose JPG, PNG, or WebP images under 5 MB each.')
    if (accepted.length > remaining) toast.error('A product can have up to 8 images.')
    const next = accepted.slice(0, remaining).map((file) => {
      const url = URL.createObjectURL(file)
      previewUrls.current.add(url)
      return { file, url, publicId: '' }
    })
    if (next.length) setImages((current) => [...current, ...next])
    event.target.value = ''
  }

  const removeImage = (index) => {
    const removed = images[index]
    if (removed?.file) {
      URL.revokeObjectURL(removed.url)
      previewUrls.current.delete(removed.url)
    }
    setImages((current) => current.filter((_, imageIndex) => imageIndex !== index))
  }

  const makePrimary = (index) => {
    setImages((current) => {
      const reordered = [...current]
      reordered.unshift(reordered.splice(index, 1)[0])
      return reordered
    })
  }

  const payloadFor = (status, currentImages) => {
    const regularPrice = Number(form.regularPrice)
    const salePrice = form.salePrice === '' ? regularPrice : Number(form.salePrice)
    return {
      ...form,
      slug: form.slug || slugify(form.name),
      status,
      regularPrice,
      salePrice,
      costPrice: form.costPrice === '' ? null : Number(form.costPrice),
      stock: variants.length ? totalStock : Number(form.stock),
      lowStockThreshold: Number(form.lowStockThreshold),
      sizes,
      colorVariants: variants,
      images: currentImages.map((image) => image.url),
      imageAssets: currentImages.filter((image) => image.publicId).map((image) => ({ url: image.url, publicId: image.publicId })),
      careInstructions: form.careInstructions.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
      tags: form.tags.split(',').map((item) => item.trim()).filter(Boolean),
    }
  }

  const validate = (status) => {
    const regularPrice = Number(form.regularPrice)
    const salePrice = form.salePrice === '' ? regularPrice : Number(form.salePrice)
    if (!form.name.trim()) return 'Product name is required.'
    if (!form.sku.trim()) return 'SKU is required.'
    if (!form.category) return 'Choose a category.'
    if (!Number.isFinite(regularPrice) || regularPrice <= 0) return 'Regular price must be greater than zero.'
    if (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice > regularPrice) return 'Sale price must be greater than zero and cannot exceed regular price.'
    if (!Number.isFinite(Number(form.costPrice || 0)) || Number(form.costPrice || 0) < 0) return 'Product cost cannot be negative.'
    if (!Number.isInteger(Number(form.lowStockThreshold)) || Number(form.lowStockThreshold) < 0) return 'Low stock alert must be a non-negative whole number.'
    if (!Number.isInteger(totalStock) || totalStock < 0) return 'Stock quantity cannot be negative.'
    if (images.length === 0) return 'Add at least one product image.'
    if (status === 'active' && (!sizes.length || !variants.length)) return 'Select at least one size and one color before publishing.'
    if (status === 'active' && variants.some((variant) => sizes.some((size) => !variant.inventory.some((item) => item.size === size)))) return 'Add inventory for every selected size and color combination.'
    if (variants.some((variant) => variant.inventory.some((item) => !Number.isInteger(Number(item.stock)) || Number(item.stock) < 0))) return 'Variant stock must be a non-negative whole number.'
    if (variants.some((variant) => variant.inventory.some((item) => item.sku && item.sku.trim().length > 64))) return 'Variant SKUs must be 64 characters or fewer.'
    return ''
  }

  const save = async (status) => {
    const validationMessage = validate(status)
    if (validationMessage) {
      setError(validationMessage)
      toast.error(validationMessage)
      return
    }
    setBusy(true)
    setError('')
    try {
      const savedImages = images.filter((image) => !image.file)
      const pendingImages = images.filter((image) => image.file)
      const temporaryStatus = savedImages.length ? status : 'draft'
      const initialPayload = payloadFor(temporaryStatus, savedImages)
      let savedProduct
      if (workingProductId) {
        const { data } = await api.put(`/products/${workingProductId}`, initialPayload)
        savedProduct = data
      } else {
        const { data } = await api.post('/products', initialPayload)
        savedProduct = data
        setWorkingProductId(data._id)
      }

      if (pendingImages.length) {
        const upload = new FormData()
        pendingImages.forEach((image) => upload.append('images', image.file))
        const { data } = await api.post(`/products/${savedProduct._id}/images`, upload)
        let uploadedIndex = 0
        const completeImages = images.map((image) => {
          if (!image.file) return image
          const asset = data.uploaded[uploadedIndex]
          uploadedIndex += 1
          return { url: asset.url, publicId: asset.publicId }
        })
        pendingImages.forEach((image) => {
          URL.revokeObjectURL(image.url)
          previewUrls.current.delete(image.url)
        })
        setImages(completeImages)
        const { data: updated } = await api.put(`/products/${savedProduct._id}`, payloadFor(status, completeImages))
        savedProduct = updated
      }

      toast.success(status === 'active' ? 'Product published.' : 'Product saved as draft.')
      onSaved(savedProduct)
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Product could not be saved.'
      setError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="admin-form-loading" role="status">Loading product…</div>

  return (
    <section className="admin-product-form-page">
      <div className="admin-heading">
        <div><button className="admin-back-link" type="button" onClick={onCancel}><ArrowLeft size={16} /> Back to Products</button><p className="eyebrow">Catalog</p><h1>{workingProductId ? 'Edit Product' : 'Add Product'}</h1></div>
      </div>
      {error && <p className="form-error admin-form-error" role="alert">{error}</p>}
      <form className="admin-product-form" onSubmit={(event) => { event.preventDefault(); save(form.status) }}>
        <section className="admin-form-card">
          <div className="admin-form-section-heading"><div><h2>Basic Information</h2><p>Set the product identity, category, and customer-facing details.</p></div></div>
          <div className="admin-form-grid">
            <label>Product Name <span>*</span><input value={form.name} onChange={changeField('name')} maxLength={120} required /></label>
            <label>Product Slug <span>*</span><input value={form.slug} onChange={(event) => { setSlugEdited(true); changeField('slug')(event) }} required /></label>
            <label>SKU <span>*</span><input value={form.sku} onChange={changeField('sku')} maxLength={64} required /></label>
            <label>Category <span>*</span><select value={form.category} onChange={changeField('category')} required><option value="">Select category</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select>
              {categoriesLoading && <small className="admin-inline-hint">Loading categories…</small>}
              {!categoriesLoading && categoriesError && <small className="form-error" role="alert">{categoriesError}</small>}
              {!categoriesLoading && !categoriesError && categories.length === 0 && <small className="admin-inline-hint">No active categories found. Run <code>npm run seed:categories</code> from the backend folder, then reopen this form.</small>}
            </label>
            <label>Audience<select value={form.gender} onChange={changeField('gender')}><option value="unisex">Unisex</option><option value="men">Men</option><option value="women">Women</option></select></label>
            <label>Product Status<select value={form.status} onChange={changeField('status')}><option value="draft">Draft</option><option value="active">Active</option></select></label>
            <label className="admin-form-wide">Short Description<textarea value={form.shortDescription} onChange={changeField('shortDescription')} maxLength={300} rows={2} placeholder="A concise product summary" /></label>
            <label className="admin-form-wide">Full Product Description<textarea value={form.description} onChange={changeField('description')} rows={4} placeholder="Product details for the storefront" /></label>
          </div>
        </section>

        <section className="admin-form-card">
          <div className="admin-form-section-heading"><div><h2>Product Images</h2><p>JPG, PNG, or WebP · Up to 8 images · Maximum 5 MB each. Stored securely with Cloudinary.</p></div></div>
          <input ref={fileInput} className="sr-only" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple onChange={addImages} />
          <div className="admin-image-grid">
            {images.map((image, index) => (
              <article className={`admin-image-tile${index === 0 ? ' primary' : ''}`} key={`${image.publicId || image.url}-${index}`}>
                <img src={image.url} alt={`Product image ${index + 1}`} />
                {index === 0 && <span className="admin-primary-label"><Star size={12} fill="currentColor" /> Primary</span>}
                <div><button type="button" onClick={() => makePrimary(index)} disabled={index === 0} aria-label={`Make image ${index + 1} primary`}>Make primary</button><button type="button" className="admin-image-remove" onClick={() => removeImage(index)} aria-label={`Remove image ${index + 1}`}><Trash2 size={15} /></button></div>
              </article>
            ))}
            {images.length < 8 && <button className="admin-image-add" type="button" onClick={() => fileInput.current?.click()}><ImagePlus size={22} /><span>Add images</span><small>{images.length}/8</small></button>}
          </div>
          {!images.length && <p className="admin-inline-hint">Add at least one image before saving or publishing this product.</p>}
        </section>

        <section className="admin-form-card">
          <div className="admin-form-section-heading"><div><h2>Pricing</h2><p>Set regular pricing and any promotional sale price.</p></div></div>
          <div className="admin-form-grid admin-pricing-grid">
            <label>Regular Price (₹) <span>*</span><input type="number" min="0.01" step="0.01" value={form.regularPrice} onChange={changeField('regularPrice')} required /></label>
            <label>Sale Price (₹)<input type="number" min="0.01" step="0.01" value={form.salePrice} onChange={changeField('salePrice')} placeholder="Leave empty for no sale" /></label>
            <label>Product Cost (₹)<input type="number" min="0" step="0.01" value={form.costPrice} onChange={changeField('costPrice')} /></label>
            <div className="admin-discount-preview">{discount ? <><span>Discount</span><strong>{discount}% off</strong></> : <span>No discount applied</span>}</div>
          </div>
        </section>

        <section className="admin-form-card">
          <div className="admin-form-section-heading"><div><h2>Product Variants</h2><p>Choose available sizes and colors, then set stock for every combination.</p></div></div>
          <div className="admin-variant-picker">
            <div><strong>Sizes</strong><div className="admin-choice-list">{sizesList.map((size) => <label key={size}><input type="checkbox" checked={sizes.includes(size)} onChange={() => toggleSize(size)} />{size}</label>)}</div></div>
            <div><strong>Colors</strong><div className="admin-choice-list admin-color-choices">{presetColors.map((color) => <label key={color.name}><input type="checkbox" checked={variants.some((item) => item.name === color.name)} onChange={() => toggleColor(color)} /><i style={{ background: color.swatch }} />{color.name}</label>)}</div>
              <div className="admin-custom-color"><input value={customColor} onChange={(event) => setCustomColor(event.target.value)} placeholder="Custom color name" aria-label="Custom color name" /><input type="color" value={customSwatch} onChange={(event) => setCustomSwatch(event.target.value)} aria-label="Custom color swatch" /><button type="button" onClick={addCustomColor}><Plus size={14} /> Add</button></div>
            </div>
          </div>
          {variants.length > 0 && sizes.length > 0 ? (
            <div className="admin-variant-table-wrap"><table className="admin-variant-table"><thead><tr><th>Color</th><th>Size</th><th>Available Stock</th><th>Variant SKU (optional)</th></tr></thead><tbody>
              {variants.flatMap((variant) => sizes.map((size) => {
                const inventory = variant.inventory.find((item) => item.size === size) || { size, stock: 0, sku: '' }
                return <tr key={`${variant.name}-${size}`}><td><i className="admin-swatch" style={{ background: variant.swatch || '#b8b2a5' }} />{variant.name}</td><td>{size}</td><td><input aria-label={`${variant.name} size ${size} stock`} type="number" min="0" step="1" value={inventory.stock ?? 0} onChange={(event) => updateVariantInventory(variant.name, size, 'stock', event.target.value)} /></td><td><input aria-label={`${variant.name} size ${size} SKU`} value={inventory.sku || ''} maxLength={64} onChange={(event) => updateVariantInventory(variant.name, size, 'sku', event.target.value)} /></td></tr>
              }))}
            </tbody></table></div>
          ) : variants.length > 0 || sizes.length > 0 ? <p className="admin-inline-hint">Select at least one size and one color to configure variant inventory.</p> : (
            <label className="admin-manual-stock">Stock Quantity<input type="number" min="0" step="1" value={form.stock} onChange={changeField('stock')} /></label>
          )}
          <div className="admin-inventory-summary"><span>Total Stock Quantity</span><strong>{totalStock}</strong><span className={`admin-stock${totalStock === 0 ? ' out' : totalStock <= Number(form.lowStockThreshold || 5) ? ' low' : ''}`}>{totalStock === 0 ? 'Out of Stock' : totalStock <= Number(form.lowStockThreshold || 5) ? 'Low Stock' : 'In Stock'}</span><label>Low Stock Alert<input type="number" min="0" step="1" value={form.lowStockThreshold} onChange={changeField('lowStockThreshold')} /></label></div>
        </section>

        <section className="admin-form-card">
          <div className="admin-form-section-heading"><div><h2>Additional Information</h2><p>Product materials, care details, and merchandising settings.</p></div></div>
          <div className="admin-form-grid">
            <label>Fabric / Material<input value={form.material} onChange={changeField('material')} placeholder="e.g. Cotton" /></label>
            <label>Fit Type<select value={form.fitType} onChange={changeField('fitType')}><option value="regular">Regular</option><option value="oversized">Oversized</option><option value="slim">Slim</option></select></label>
            <label className="admin-form-wide">Product Care Instructions<textarea value={form.careInstructions} onChange={changeField('careInstructions')} rows={3} placeholder="One care instruction per line" /></label>
            <label className="admin-form-wide">Product Tags<input value={form.tags} onChange={changeField('tags')} placeholder="Separate tags with commas" /></label>
            <div className="admin-toggle-list">
              <label><input type="checkbox" checked={form.isFeatured} onChange={changeField('isFeatured')} /> Featured Product</label>
              <label><input type="checkbox" checked={form.isNewArrival} onChange={changeField('isNewArrival')} /> New Arrival</label>
            </div>
          </div>
        </section>
        <div className="admin-form-actions">
          <button type="button" className="admin-secondary-button" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="admin-secondary-button" onClick={() => setPreviewOpen(true)} disabled={busy}>Preview Product</button>
          <span />
          <button type="button" className="admin-secondary-button" onClick={() => save('draft')} disabled={busy}>{busy ? 'Saving…' : 'Save as Draft'}</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Publishing…' : 'Publish Product'}</button>
        </div>
      </form>

      {previewOpen && <div className="admin-preview-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOpen(false) }}>
        <section className="admin-preview-modal" role="dialog" aria-modal="true" aria-labelledby="admin-preview-title">
          <header><h2 id="admin-preview-title">Product Preview</h2><button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close preview"><X size={18} /></button></header>
          {images[0] && <img className="admin-preview-image" src={images[0].url} alt={form.name || 'Product preview'} />}
          <p className="eyebrow">{categories.find((category) => category._id === form.category)?.name || 'VERDEL Essentials'}</p><h3>{form.name || 'Product name'}</h3>
          <p>{form.shortDescription || form.description || 'Product description preview'}</p>
          <strong>₹{form.salePrice || form.regularPrice || '0'} {discount > 0 && <del>₹{form.regularPrice}</del>}</strong>
          <div className="admin-preview-meta">{variants.map((variant) => <span key={variant.name}><i style={{ background: variant.swatch }} />{variant.name}</span>)}</div>
          <button className="admin-secondary-button" type="button" onClick={() => setPreviewOpen(false)}><Check size={15} /> Close Preview</button>
        </section>
      </div>}
    </section>
  )
}
