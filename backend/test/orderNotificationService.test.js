const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  sendCodOrderNotifications,
  sendMerchantOrderNotifications,
  sendTrackingNotifications,
} = require('../services/orderNotificationService')

const configKeys = [
  'RESEND_API_KEY',
  'ORDER_EMAIL_FROM',
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_PHONE_NUMBER',
  'ORDER_NOTIFICATION_EMAIL',
  'ORDER_NOTIFICATION_PHONE',
]

function saveConfiguration() {
  return Object.fromEntries(configKeys.map((key) => [key, process.env[key]]))
}

function restoreConfiguration(configuration) {
  for (const [key, value] of Object.entries(configuration)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

function configureProviders() {
  process.env.RESEND_API_KEY = 'test-resend-key'
  process.env.ORDER_EMAIL_FROM = 'VERDEL <orders@example.com>'
  process.env.TWILIO_ACCOUNT_SID = 'test-account'
  process.env.TWILIO_AUTH_TOKEN = 'test-token'
  process.env.TWILIO_PHONE_NUMBER = '+10000000000'
}

test('sends COD confirmation by email and SMS to the normalized Indian mobile number', async () => {
  const configuration = saveConfiguration()
  const originalFetch = global.fetch
  const requests = []
  configureProviders()
  global.fetch = async (url, options) => {
    requests.push({ url, options })
    return { ok: true, status: 200 }
  }

  try {
    const notifications = await sendCodOrderNotifications({
      orderNumber: 'VR-123',
      total: 1299,
      buyer: { name: 'Test Customer', email: 'customer@example.com', mobile: '9876543210' },
    })

    assert.deepEqual(notifications, {
      email: { sent: true, configured: true },
      sms: { sent: true, configured: true },
    })
    assert.equal(requests.length, 2)
    const emailRequest = requests.find((request) => request.url === 'https://api.resend.com/emails')
    assert.equal(JSON.parse(emailRequest.options.body).to[0], 'customer@example.com')
    assert.match(JSON.parse(emailRequest.options.body).text, /₹1299/)
    const smsRequest = requests.find((request) => request.url.includes('Messages.json'))
    const smsBody = new URLSearchParams(String(smsRequest.options.body))
    assert.equal(smsBody.get('To'), '+919876543210')
    assert.match(smsBody.get('Body'), /amount due on delivery/i)
  } finally {
    global.fetch = originalFetch
    restoreConfiguration(configuration)
  }
})

test('reports unconfigured providers without attempting external requests', async () => {
  const configuration = saveConfiguration()
  const originalFetch = global.fetch
  for (const key of configKeys) delete process.env[key]
  global.fetch = async () => { throw new Error('Should not make a request') }

  try {
    const notifications = await sendCodOrderNotifications({
      orderNumber: 'VR-456',
      total: 999,
      buyer: { name: 'Test Customer', email: 'customer@example.com', mobile: '9876543210' },
    })
    assert.deepEqual(notifications, {
      email: { sent: false, configured: false },
      sms: { sent: false, configured: false },
    })
  } finally {
    global.fetch = originalFetch
    restoreConfiguration(configuration)
  }
})

test('sends the store owner a detailed new-order email and a concise SMS alert', async () => {
  const configuration = saveConfiguration()
  const originalFetch = global.fetch
  const requests = []
  configureProviders()
  process.env.ORDER_NOTIFICATION_EMAIL = 'store@example.com'
  process.env.ORDER_NOTIFICATION_PHONE = '9876543210'
  global.fetch = async (url, options) => {
    requests.push({ url, options })
    return { ok: true, status: 200 }
  }

  try {
    const notifications = await sendMerchantOrderNotifications({
      orderNumber: 'VR-789',
      paymentMethod: 'cod',
      subtotal: 1200,
      discount: 100,
      shippingCharge: 0,
      total: 1100,
      buyer: { name: 'Test Customer', email: 'customer@example.com', mobile: '9123456789' },
      shippingAddress: { address: '1 Test Road', city: 'Pune', state: 'Maharashtra', pinCode: '411001' },
      items: [{ name: 'VERDEL Tee', quantity: 2, price: 600, size: 'M', color: 'Forest' }],
    })

    assert.deepEqual(notifications, {
      email: { sent: true, configured: true },
      sms: { sent: true, configured: true },
    })
    assert.equal(requests.length, 2)
    const emailRequest = requests.find((request) => request.url === 'https://api.resend.com/emails')
    const email = JSON.parse(emailRequest.options.body)
    assert.equal(email.to[0], 'store@example.com')
    assert.match(email.subject, /VR-789/)
    assert.match(email.text, /Test Customer/)
    assert.match(email.text, /1 Test Road/)
    assert.match(email.text, /VERDEL Tee/)
    const smsRequest = requests.find((request) => request.url.includes('Messages.json'))
    const sms = new URLSearchParams(String(smsRequest.options.body))
    assert.equal(sms.get('To'), '+919876543210')
    assert.match(sms.get('Body'), /VR-789/)
    assert.match(sms.get('Body'), /₹1100/)
  } finally {
    global.fetch = originalFetch
    restoreConfiguration(configuration)
  }
})

test('sends customer shipment milestone updates through configured email and SMS providers', async () => {
  const configuration = saveConfiguration()
  const originalFetch = global.fetch
  const requests = []
  configureProviders()
  global.fetch = async (url, options) => {
    requests.push({ url, options })
    return { ok: true, status: 200 }
  }

  try {
    const notifications = await sendTrackingNotifications({
      orderNumber: 'VR-TRACK-123',
      buyer: { name: 'Test Customer', email: 'customer@example.com', mobile: '9876543210' },
    }, {
      courierName: 'Test Courier',
      awbCode: 'AWB-123',
    }, 'picked_up')

    assert.deepEqual(notifications, {
      email: { sent: true, configured: true },
      sms: { sent: true, configured: true },
    })
    assert.equal(requests.length, 2)
    const email = JSON.parse(requests.find((request) => request.url === 'https://api.resend.com/emails').options.body)
    assert.match(email.text, /picked up your package/i)
    assert.match(email.text, /AWB-123/)
    const sms = new URLSearchParams(String(requests.find((request) => request.url.includes('Messages.json')).options.body))
    assert.match(sms.get('Body'), /picked up your package/i)
  } finally {
    global.fetch = originalFetch
    restoreConfiguration(configuration)
  }
})
