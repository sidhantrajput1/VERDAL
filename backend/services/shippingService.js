const SHIPROCKET_API = 'https://apiv2.shiprocket.in/v1/external'
const TOKEN_TTL_MS = 9 * 24 * 60 * 60 * 1000
let tokenCache = { value: '', expiresAt: 0 }

function shippingError(message, status = 503) {
  const error = new Error(message)
  error.status = status
  return error
}

function getConfiguration() {
  const email = String(process.env.SHIPROCKET_EMAIL || '').trim()
  const password = process.env.SHIPROCKET_PASSWORD
  const pickupPostcode = String(process.env.SHIPROCKET_PICKUP_PINCODE || '').trim()
  const weight = Number(process.env.SHIPROCKET_DEFAULT_WEIGHT_KG || 0.5)

  if (!email || !password) {
    throw shippingError('Shiprocket is not configured. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in backend/.env.')
  }
  if (!/^\d{6}$/.test(pickupPostcode)) {
    throw shippingError('Set a valid six-digit SHIPROCKET_PICKUP_PINCODE in backend/.env.')
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    throw shippingError('SHIPROCKET_DEFAULT_WEIGHT_KG must be a positive number.')
  }

  return { email, password, pickupPostcode, weight }
}

async function fetchJson(url, options, failureMessage) {
  let response
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) })
  } catch {
    throw shippingError('Shiprocket could not be reached. Try again shortly.', 502)
  }

  let body
  try {
    body = await response.json()
  } catch {
    body = null
  }
  if (!response.ok) {
    if (response.status === 401) {
      throw shippingError('Shiprocket rejected the API-user credentials. Check SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD.', 503)
    }
    if (response.status === 429) {
      throw shippingError('Shiprocket is receiving too many requests. Try again shortly.', 503)
    }
    throw shippingError(failureMessage, 502)
  }
  return body
}

async function getToken({ email, password }) {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) return tokenCache.value

  const body = await fetchJson(
    `${SHIPROCKET_API}/auth/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    },
    'Shiprocket authentication failed.',
  )
  if (typeof body?.token !== 'string' || !body.token) {
    throw shippingError('Shiprocket did not return an authentication token.', 502)
  }

  tokenCache = { value: body.token, expiresAt: Date.now() + TOKEN_TTL_MS }
  return tokenCache.value
}

function summarizeCouriers(companies) {
  const isFlagged = (value) => value === true || value === 1 || String(value).toLowerCase() === 'true' || String(value) === '1'
  const available = companies.filter((company) => company && !isFlagged(company.blocked) && !isFlagged(company.odablock))
  const deliveryDays = available
    .map((company) => Number(company.estimated_delivery_days))
    .filter((days) => Number.isFinite(days) && days > 0)

  return {
    serviceable: available.length > 0,
    courierCount: available.length,
    fastestEstimatedDays: deliveryDays.length ? Math.min(...deliveryDays) : null,
  }
}

async function checkServiceability(pinCode) {
  if (!/^\d{6}$/.test(pinCode)) {
    throw shippingError('Enter a valid six-digit Indian PIN code.', 400)
  }

  const { email, password, pickupPostcode, weight } = getConfiguration()
  let token = await getToken({ email, password })

  const makeRequest = (authToken) => {
    const query = new URLSearchParams({
      pickup_postcode: pickupPostcode,
      delivery_postcode: pinCode,
      weight: String(weight),
      cod: '0',
    })
    return fetchJson(
      `${SHIPROCKET_API}/courier/serviceability/?${query.toString()}`,
      { headers: { Authorization: `Bearer ${authToken}` } },
      'Shiprocket could not check delivery availability.',
    )
  }

  let response
  try {
    response = await makeRequest(token)
  } catch (error) {
    if (error.status !== 503 || !error.message.includes('API-user credentials')) throw error
    tokenCache = { value: '', expiresAt: 0 }
    token = await getToken({ email, password })
    response = await makeRequest(token)
  }

  const couriers = response?.data?.available_courier_companies
  if (!Array.isArray(couriers)) {
    throw shippingError('Shiprocket returned an unexpected serviceability response.', 502)
  }
  return { pinCode, ...summarizeCouriers(couriers) }
}

module.exports = { checkServiceability }
