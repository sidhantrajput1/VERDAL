const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000
const TOKEN_KEY = 'verdel-token'
const USER_KEY = 'verdel-user'
const EXPIRY_KEY = 'verdel-session-expires-at'

function removeStoredSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(EXPIRY_KEY)
}

function tokenClaims(token) {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(normalized))
  } catch {
    return null
  }
}

function expiryForToken(token) {
  const claims = tokenClaims(token)
  if (!claims || !Number.isFinite(claims.exp)) return null
  const tokenExpiry = claims.exp * 1000
  const fiveDayExpiry = Number.isFinite(claims.iat)
    ? (claims.iat * 1000) + SESSION_DURATION_MS
    : tokenExpiry
  return Math.min(tokenExpiry, fiveDayExpiry)
}

export function clearAuthSession() {
  removeStoredSession()
  window.dispatchEvent(new Event('verdel-auth-changed'))
}

export function saveAuthSession(token, user) {
  const expiresAt = expiryForToken(token)
  if (!expiresAt || expiresAt <= Date.now()) {
    throw new Error('The account service returned an invalid or expired session.')
  }
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  localStorage.setItem(EXPIRY_KEY, String(expiresAt))
  window.dispatchEvent(new Event('verdel-auth-changed'))
}

export function getAuthToken() {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return null

  const tokenExpiry = expiryForToken(token)
  const storedExpiry = Number(localStorage.getItem(EXPIRY_KEY))
  const expiresAt = Number.isFinite(storedExpiry) && storedExpiry > 0
    ? Math.min(storedExpiry, tokenExpiry || 0)
    : tokenExpiry

  if (!expiresAt || expiresAt <= Date.now()) {
    removeStoredSession()
    return null
  }
  if (storedExpiry !== expiresAt) localStorage.setItem(EXPIRY_KEY, String(expiresAt))
  return token
}

export function getAuthSessionExpiry() {
  if (!getAuthToken()) return null
  return Number(localStorage.getItem(EXPIRY_KEY))
}
