const assert = require('node:assert/strict')
const { afterEach, test } = require('node:test')
const {
  assignAwb,
  checkServiceability,
  createShiprocketOrder,
  getCourierOptions,
  requestPickup,
  trackByAwb,
} = require('../services/shippingService')

const configKeys = [
  'SHIPROCKET_EMAIL',
  'SHIPROCKET_PASSWORD',
  'SHIPROCKET_PICKUP_PINCODE',
  'SHIPROCKET_DEFAULT_WEIGHT_KG',
]
const originalConfig = Object.fromEntries(configKeys.map((key) => [key, process.env[key]]))
const originalFetch = global.fetch

afterEach(() => {
  for (const key of configKeys) {
    if (originalConfig[key] === undefined) delete process.env[key]
    else process.env[key] = originalConfig[key]
  }
  global.fetch = originalFetch
})

test('reports missing Shiprocket credentials as an explicit configuration error', async () => {
  delete process.env.SHIPROCKET_EMAIL
  delete process.env.SHIPROCKET_PASSWORD
  await assert.rejects(checkServiceability('201310'), (error) => {
    assert.equal(error.status, 503)
    assert.match(error.message, /SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD/)
    return true
  })
})

test('checks prepaid delivery with the configured pickup PIN and caches the auth token', async () => {
  process.env.SHIPROCKET_EMAIL = 'api-user@example.test'
  process.env.SHIPROCKET_PASSWORD = 'test-password'
  process.env.SHIPROCKET_PICKUP_PINCODE = '201310'
  process.env.SHIPROCKET_DEFAULT_WEIGHT_KG = '0.5'

  let loginCount = 0
  let serviceabilityCount = 0
  global.fetch = async (input, options) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/auth/login')) {
      loginCount += 1
      assert.equal(options.method, 'POST')
      assert.deepEqual(JSON.parse(options.body), {
        email: 'api-user@example.test',
        password: 'test-password',
      })
      return { ok: true, status: 200, json: async () => ({ token: 'test-token' }) }
    }

    serviceabilityCount += 1
    assert.equal(url.pathname, '/v1/external/courier/serviceability/')
    assert.equal(url.searchParams.get('pickup_postcode'), '201310')
    assert.equal(url.searchParams.get('delivery_postcode'), '110001')
    assert.equal(url.searchParams.get('weight'), '0.5')
    assert.equal(url.searchParams.get('cod'), '0')
    assert.equal(options.headers.Authorization, 'Bearer test-token')
    const companies = serviceabilityCount === 1
      ? [{ blocked: 0, odablock: false, estimated_delivery_days: '4' }]
      : []
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: { available_courier_companies: companies } }),
    }
  }

  const available = await checkServiceability('110001')
  const unavailable = await checkServiceability('110001')

  assert.deepEqual(available, {
    pinCode: '110001',
    serviceable: true,
    courierCount: 1,
    fastestEstimatedDays: 4,
  })
  assert.deepEqual(unavailable, {
    pinCode: '110001',
    serviceable: false,
    courierCount: 0,
    fastestEstimatedDays: null,
  })
  assert.equal(loginCount, 1)
  assert.equal(serviceabilityCount, 2)
})

test('creates a Shiprocket order, lists courier quotes, and assigns the selected courier AWB', async () => {
  process.env.SHIPROCKET_EMAIL = 'api-user@example.test'
  process.env.SHIPROCKET_PASSWORD = 'test-password'
  process.env.SHIPROCKET_PICKUP_PINCODE = '201310'
  process.env.SHIPROCKET_DEFAULT_WEIGHT_KG = '0.5'

  global.fetch = async (input, options) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/auth/login')) {
      return { ok: true, status: 200, json: async () => ({ token: 'test-token' }) }
    }

    assert.equal(options.headers.Authorization, 'Bearer test-token')
    if (url.pathname.endsWith('/orders/create/adhoc')) {
      const payload = JSON.parse(options.body)
      assert.equal(payload.order_id, 'VERDEL-1001')
      assert.equal(payload.pickup_location, 'VERDEL Warehouse')
      return { ok: true, status: 200, json: async () => ({ order_id: 123, shipment_id: 456 }) }
    }

    if (url.pathname.endsWith('/courier/serviceability/')) {
      assert.equal(url.searchParams.get('order_id'), '123')
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            available_courier_companies: [
              { courier_company_id: 12, courier_name: 'Available Courier', rate: '75.5', estimated_delivery_days: '3' },
              { courier_company_id: 13, courier_name: 'Blocked Courier', rate: 50, blocked: 1 },
            ],
          },
        }),
      }
    }

    if (url.pathname.endsWith('/courier/assign/awb')) {
      assert.deepEqual(JSON.parse(options.body), { shipment_id: 456, courier_id: '12' })
      return {
        ok: true,
        status: 200,
        json: async () => ({
          response: { data: { awb_code: 'AWB-123', courier_company_id: 12, courier_name: 'Available Courier' } },
        }),
      }
    }

    if (url.pathname.endsWith('/courier/generate/pickup')) {
      assert.deepEqual(JSON.parse(options.body), { shipment_id: [456] })
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: 0, message: 'Pickup is unavailable' }),
      }
    }

    if (url.pathname.endsWith('/courier/track/awb/AWB-123')) {
      return { ok: true, status: 200, json: async () => ({ message: 'AWB was not found' }) }
    }

    assert.fail(`Unexpected Shiprocket API call: ${url.pathname}`)
  }

  const created = await createShiprocketOrder({
    order_id: 'VERDEL-1001',
    pickup_location: 'VERDEL Warehouse',
  })
  const couriers = await getCourierOptions(created.shiprocketOrderId)
  const awb = await assignAwb({ shipmentId: created.shipmentId, courierId: couriers[0].courierId })

  assert.equal(created.shiprocketOrderId, 123)
  assert.equal(created.shipmentId, 456)
  assert.deepEqual(couriers, [{
    courierId: '12',
    courierName: 'Available Courier',
    rate: 75.5,
    estimatedDeliveryDays: 3,
    etd: null,
  }])
  assert.equal(awb.awbCode, 'AWB-123')
  assert.equal(awb.courierName, 'Available Courier')
  await assert.rejects(requestPickup(created.shipmentId), (error) => {
    assert.equal(error.status, 502)
    assert.equal(error.message, 'Pickup is unavailable')
    return true
  })
  await assert.rejects(trackByAwb('AWB-123'), (error) => {
    assert.equal(error.status, 502)
    assert.equal(error.message, 'AWB was not found')
    return true
  })
})
