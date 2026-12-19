import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api/client'
import { saveAuthSession } from '../auth/session'

export default function Auth() {
  const [mode, setMode] = useState('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const payload = {
      name: form.get('name'),
      email: form.get('email'),
      password: form.get('password'),
    }
    try {
      const { data } = await api.post(`/auth/${mode === 'login' ? 'login' : 'register'}`, payload)
      saveAuthSession(data.token, data.user)
      toast.success(mode === 'login' ? 'Welcome back.' : 'Your VERDEL account is ready.')
      navigate(data.user.role === 'admin' ? '/admin' : '/account')
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Account service is unavailable. Please try again.'
      setError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-image"><img src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1000&q=85" alt="VERDEL collection" /></div>
      <form className="auth-form" onSubmit={submit}>
        <p className="eyebrow">VERDEL Account</p>
        <h1>{mode === 'login' ? 'Welcome back.' : 'Create your account.'}</h1>
        {mode === 'signup' && <label>Full name<input name="name" required autoComplete="name" placeholder="Full name" /></label>}
        <label>Email address<input name="email" required type="email" autoComplete="email" placeholder="you@example.com" /></label>
        <label>Password<input name="password" required type="password" minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Login' : 'Create Account'}</button>
        <button type="button" className="auth-switch" onClick={() => { setError(''); setMode(mode === 'login' ? 'signup' : 'login') }}>
          {mode === 'login' ? 'New to VERDEL? Create an account' : 'Already have an account? Login'}
        </button>
      </form>
    </main>
  )
}
