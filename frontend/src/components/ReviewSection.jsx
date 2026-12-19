import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import api from '../api/client'
import { useShop } from '../context/ShopContext'

export default function ReviewSection({ productSlug }) {
  const { token } = useShop()
  const [reviewResult, setReviewResult] = useState(null)
  const [rating, setRating] = useState(5)
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const currentResult = reviewResult?.productSlug === productSlug ? reviewResult : null
  const reviews = currentResult?.reviews || []
  const summary = currentResult?.summary || { averageRating: 0, total: 0 }
  const loading = !currentResult
  const error = currentResult?.error || ''
  const hasAccount = Boolean(token)

  useEffect(() => {
    const controller = new AbortController()
    api.get(`/products/${encodeURIComponent(productSlug)}/reviews`, { signal: controller.signal })
      .then(({ data }) => {
        setReviewResult({
          productSlug,
          reviews: data.reviews || [],
          summary: { averageRating: data.averageRating || 0, total: data.total || 0 },
          error: '',
        })
      })
      .catch((requestError) => {
        if (requestError.name !== 'CanceledError') {
          setReviewResult({
            productSlug,
            reviews: [],
            summary: { averageRating: 0, total: 0 },
            error: requestError.response?.data?.message || 'Reviews could not be loaded.',
          })
        }
      })
    return () => controller.abort()
  }, [productSlug])

  const submit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    try {
      const { data } = await api.post(`/products/${encodeURIComponent(productSlug)}/reviews`, { rating, body })
      toast.success(data.message)
      setBody('')
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Review could not be submitted.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="review-section">
      <div className="review-heading">
        <div><p className="eyebrow">Customer Reviews</p><h2>Words From Our Customers</h2></div>
        <div className="review-rating-summary">
          <strong>{summary.total ? summary.averageRating.toFixed(1) : '—'}</strong>
          <span><span className="review-stars" aria-label={`${summary.averageRating.toFixed(1)} out of 5 stars`}>{summary.total ? '★★★★★' : '☆☆☆☆☆'}</span><small>{summary.total} verified reviews</small></span>
        </div>
      </div>
      {error && <p className="inline-error" role="status">{error}</p>}
      {loading ? <p className="review-empty">Loading published reviews…</p> : reviews.length ? (
        <div className="review-list">
          {reviews.map((review) => (
            <article className="review-card" key={review._id}>
              <div className="review-card-top"><strong>{review.user?.name || 'VERDEL customer'}</strong><time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}</time></div>
              <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
              <p>{review.body}</p>
              <span className="verified-purchase">Verified purchase</span>
            </article>
          ))}
        </div>
      ) : <p className="review-empty">No published verified reviews yet. Be the first to share feedback after a completed purchase.</p>}
      {hasAccount ? (
        <form className="review-form" onSubmit={submit}>
          <h3>Share your experience</h3>
          <p>Only customers with a delivered order containing this item can submit a review. All reviews are moderated before publication.</p>
          <div className="review-star-picker" role="group" aria-label="Select rating">
            {[1, 2, 3, 4, 5].map((value) => (
              <button type="button" key={value} aria-label={`${value} star${value === 1 ? '' : 's'}`} aria-pressed={rating === value} onClick={() => setRating(value)}>
                <Star size={23} fill={value <= rating ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>
          <label htmlFor="review-body">Your review</label>
          <textarea id="review-body" value={body} onChange={(event) => setBody(event.target.value)} minLength={10} maxLength={1200} required rows={4} />
          <button type="submit" className="button primary" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit Review'}</button>
        </form>
      ) : (
        <p className="review-login-prompt"><Link to="/auth">Sign in</Link> with the account used for a delivered order to submit a verified review.</p>
      )}
    </section>
  )
}
