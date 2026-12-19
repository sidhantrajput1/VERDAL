import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'

export default function NewsletterForm({ compact = false }) {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    try {
      const { data } = await api.post('/newsletter', { email })
      toast.success(data.message)
      setEmail('')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to subscribe right now.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className={`newsletter-form${compact ? ' compact' : ''}`} onSubmit={submit}>
      <label className="visually-hidden" htmlFor={compact ? 'footer-newsletter-email' : 'home-newsletter-email'}>Email address</label>
      <input
        id={compact ? 'footer-newsletter-email' : 'home-newsletter-email'}
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="Email address"
      />
      <button type="submit" disabled={submitting}>{submitting ? 'Subscribing…' : 'Subscribe'}</button>
    </form>
  )
}
