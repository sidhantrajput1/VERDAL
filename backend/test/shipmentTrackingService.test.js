const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  applyTrackingUpdate,
  getNotificationMilestone,
  isValidWebhookKey,
  mapTrackingStatus,
  parseTrackingDate,
} = require('../services/shipmentTrackingService')

test('stores courier scans once and updates current status and ETA', () => {
  const shipment = {
    shipmentStatus: 'awb_assigned',
    trackingEvents: [],
  }
  const payload = {
    awb: 'AWB-123',
    courier_name: 'Courier Partner',
    current_status: 'IN TRANSIT',
    current_timestamp: '23 05 2023 11:43:52',
    etd: '2023-05-27',
    scans: [{
      date: '19 05 2023 15:32:17',
      status: 'X-PPOM',
      activity: 'In Transit - Shipment picked up',
      location: 'Jaipur',
      'sr-status-label': 'PICKED UP',
    }],
  }

  const firstUpdate = applyTrackingUpdate(shipment, payload, new Date('2023-05-23T12:00:00Z'))
  const duplicateUpdate = applyTrackingUpdate(shipment, payload, new Date('2023-05-23T12:01:00Z'))

  assert.equal(firstUpdate.newEvents.length, 2)
  assert.equal(duplicateUpdate.newEvents.length, 0)
  assert.equal(shipment.shipmentStatus, 'in_transit')
  assert.equal(shipment.currentTrackingStatus, 'IN TRANSIT')
  assert.equal(shipment.courierName, 'Courier Partner')
  assert.equal(shipment.trackingEvents.length, 2)
  assert.equal(shipment.estimatedDeliveryAt.toISOString(), '2023-05-27T00:00:00.000Z')
})

test('does not regress a shipment for out-of-order older updates', () => {
  const shipment = {
    shipmentStatus: 'delivered',
    currentTrackingStatus: 'DELIVERED',
    lastTrackingEventAt: new Date('2023-05-23T06:13:52.000Z'),
    estimatedDeliveryAt: new Date('2023-05-24T00:00:00.000Z'),
    trackingEvents: [],
  }

  const update = applyTrackingUpdate(shipment, {
    current_status: 'IN TRANSIT',
    current_timestamp: '22 05 2023 11:43:52',
    etd: '2023-05-25',
    scans: [{
      date: '22 05 2023 11:43:52',
      activity: 'Shipment is in transit',
      'sr-status-label': 'IN TRANSIT',
    }],
  })

  assert.equal(update.statusChanged, false)
  assert.equal(shipment.shipmentStatus, 'delivered')
  assert.equal(shipment.currentTrackingStatus, 'DELIVERED')
  assert.equal(shipment.estimatedDeliveryAt.toISOString(), '2023-05-24T00:00:00.000Z')
  assert.equal(shipment.trackingEvents.length, 1)
})

test('does not fabricate a courier event timestamp when the provider omits it', () => {
  const shipment = { shipmentStatus: 'awb_assigned', trackingEvents: [] }
  applyTrackingUpdate(shipment, { current_status: 'IN TRANSIT' }, new Date('2023-05-23T12:00:00Z'))

  assert.equal(shipment.currentTrackingStatus, 'IN TRANSIT')
  assert.equal(shipment.trackingEvents.length, 0)
  assert.equal(shipment.lastTrackingEventAt, undefined)
  assert.equal(shipment.lastTrackingAt.toISOString(), '2023-05-23T12:00:00.000Z')
})

test('parses Shiprocket timestamps as India Standard Time and checks webhook keys exactly', () => {
  assert.equal(parseTrackingDate('23 05 2023 11:43:52').toISOString(), '2023-05-23T06:13:52.000Z')
  assert.equal(parseTrackingDate('23-05-2023 11:43:52').toISOString(), '2023-05-23T06:13:52.000Z')
  assert.equal(isValidWebhookKey('long-secret-value', 'long-secret-value'), true)
  assert.equal(isValidWebhookKey('long-secret-value', 'different-secret'), false)
  assert.equal(isValidWebhookKey('', 'long-secret-value'), false)
  assert.equal(getNotificationMilestone('PICKED UP'), 'picked_up')
  assert.equal(getNotificationMilestone('OUT FOR DELIVERY'), 'out_for_delivery')
  assert.equal(getNotificationMilestone('DELIVERY EXCEPTION'), 'exception')
  assert.equal(getNotificationMilestone('RTO initiated'), 'exception')
  assert.equal(mapTrackingStatus('RTO initiated'), '')
  assert.equal(getNotificationMilestone('DELIVERED'), 'delivered')
})
