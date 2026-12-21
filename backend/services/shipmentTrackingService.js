const crypto = require('crypto')

const MAX_TRACKING_EVENTS = 500

function text(value, maximum = 300) {
  return typeof value === 'string' ? value.trim().slice(0, maximum) : ''
}

function parseTrackingDate(value) {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return null
  if (typeof value === 'number') {
    const timestamp = new Date(value)
    return Number.isNaN(timestamp.getTime()) ? null : timestamp
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const raw = String(value).trim()
  const shiprocketDate = raw.match(/^(\d{2}) (\d{2}) (\d{4}) (\d{2}):(\d{2}):(\d{2})$/)
  if (shiprocketDate) {
    const [, day, month, year, hour, minute, second] = shiprocketDate
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 5, Number(minute) - 30, Number(second)))
  }
  const dayFirstDate = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/)
  if (dayFirstDate) {
    const [, day, month, year, hour = '0', minute = '0', second = '0'] = dayFirstDate
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
    if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 5, Number(minute) - 30, Number(second)))
  }
  const timezoneLessDate = raw.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/)
  const parsed = new Date(timezoneLessDate ? `${raw.replace(' ', 'T')}+05:30` : raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function eventIdFor(event) {
  const canonical = [
    text(event.status, 100),
    text(event.activity, 500),
    text(event.location, 200),
    event.occurredAt instanceof Date && !Number.isNaN(event.occurredAt.getTime())
      ? event.occurredAt.toISOString()
      : '',
  ].join('\n')
  return crypto.createHash('sha256').update(canonical).digest('hex')
}

function makeEvent(scan) {
  const event = {
    status: text(scan['sr-status-label'] || scan.status || scan.current_status, 100),
    activity: text(scan.activity || scan.description, 500),
    location: text(scan.location, 200),
    occurredAt: parseTrackingDate(scan.date || scan.timestamp || scan.created_at),
  }
  if ((!event.status && !event.activity) || !event.occurredAt) return null
  event.eventId = eventIdFor(event)
  return event
}

function getTrackingData(payload) {
  return payload?.tracking_data || payload?.data || payload
}

function getTrackSummary(data) {
  const track = Array.isArray(data?.shipment_track) ? data.shipment_track[0] : data?.shipment_track
  const status = text(
    data?.current_status
      || data?.current_status_desc
      || data?.shipment_status
      || track?.current_status
      || track?.current_status_desc,
    120,
  )
  const timestamp = parseTrackingDate(
    data?.current_timestamp
      || data?.last_updated
      || track?.current_timestamp
      || track?.updated_at,
  )
  const estimatedDeliveryAt = parseTrackingDate(
    data?.etd
      || data?.estimated_delivery_date
      || data?.estimated_delivery
      || data?.edd
      || track?.etd
      || track?.estimated_delivery_date
      || track?.estimated_delivery
      || track?.edd,
  )
  const courierName = text(data?.courier_name || track?.courier_name, 120)
  return { status, timestamp, estimatedDeliveryAt, courierName }
}

function getStatusRank(status) {
  return {
    creating: -1,
    creation_failed: -1,
    creation_uncertain: -1,
    created: 0,
    awb_assigned: 1,
    pickup_scheduled: 2,
    manifest_ready: 3,
    shipped: 4,
    in_transit: 5,
    out_for_delivery: 6,
    delivered: 7,
    cancelled: 8,
  }[status] ?? -1
}

function mapTrackingStatus(value) {
  const status = String(value || '').toLowerCase()
  if (/cancel/.test(status)) return 'cancelled'
  if (/exception|undeliver|failed delivery/.test(status)) return ''
  if (/deliver/.test(status) && !/out for delivery/.test(status)) return 'delivered'
  if (/out for delivery/.test(status)) return 'out_for_delivery'
  if (/in transit|picked up|shipment picked|on the way/.test(status)) return 'in_transit'
  if (/\bshipped\b/.test(status)) return 'shipped'
  if (/manifest/.test(status)) return 'manifest_ready'
  if (/pickup scheduled/.test(status)) return 'pickup_scheduled'
  if (/awb|waybill/.test(status)) return 'awb_assigned'
  return ''
}

function applyTrackingUpdate(shipment, payload, receivedAt = new Date()) {
  const data = getTrackingData(payload)
  const scans = data?.shipment_track_activities || data?.scans || payload?.scans || []
  const incomingEvents = Array.isArray(scans) ? scans.slice(-250).map(makeEvent).filter(Boolean) : []
  const summary = getTrackSummary(data)

  if (summary.status && summary.timestamp) {
    const summaryEvent = makeEvent({
      status: summary.status,
      activity: data?.current_status_desc,
      location: data?.current_location || data?.location,
      date: summary.timestamp.toISOString(),
    })
    const representedByScan = incomingEvents.some((event) => (
      event.occurredAt.getTime() === summary.timestamp.getTime()
      && event.status.toLowerCase() === summary.status.toLowerCase()
    ))
    if (summaryEvent && !representedByScan) incomingEvents.push(summaryEvent)
  }

  const eventsById = new Map()
  for (const existing of shipment.trackingEvents || []) {
    const event = {
      status: text(existing.status, 100),
      activity: text(existing.activity, 500),
      location: text(existing.location, 200),
      occurredAt: parseTrackingDate(existing.occurredAt),
    }
    if (!event.occurredAt || (!event.status && !event.activity)) continue
    event.eventId = existing.eventId || eventIdFor(event)
    eventsById.set(event.eventId, event)
  }

  const newEvents = []
  for (const event of incomingEvents) {
    if (eventsById.has(event.eventId)) continue
    eventsById.set(event.eventId, event)
    newEvents.push(event)
  }

  const trackingEvents = [...eventsById.values()]
    .sort((left, right) => left.occurredAt - right.occurredAt)
    .slice(-MAX_TRACKING_EVENTS)
  shipment.trackingEvents = trackingEvents

  const newestIncomingEvent = newEvents.reduce((newest, event) => (
    !newest || event.occurredAt > newest.occurredAt ? event : newest
  ), null)
  let incomingStatus = summary.status
  let incomingDate = summary.timestamp
  if (newestIncomingEvent && (!incomingDate || newestIncomingEvent.occurredAt >= incomingDate)) {
    incomingStatus = newestIncomingEvent.status || newestIncomingEvent.activity
    incomingDate = newestIncomingEvent.occurredAt
  }
  const previousEventDate = parseTrackingDate(shipment.lastTrackingEventAt)
  const isFreshStatus = incomingStatus && (
    !incomingDate
      ? getStatusRank(mapTrackingStatus(incomingStatus)) >= getStatusRank(shipment.shipmentStatus)
      : !previousEventDate || incomingDate >= previousEventDate
  )
  const previousTrackingStatus = shipment.currentTrackingStatus || ''
  const previousShipmentStatus = shipment.shipmentStatus

  if (isFreshStatus) {
    shipment.currentTrackingStatus = incomingStatus
    const mappedStatus = mapTrackingStatus(incomingStatus)
    if (mappedStatus && getStatusRank(mappedStatus) >= getStatusRank(shipment.shipmentStatus)) {
      shipment.shipmentStatus = mappedStatus
    }
    if (incomingDate && (!previousEventDate || incomingDate >= previousEventDate)) {
      shipment.lastTrackingEventAt = incomingDate
    }
  } else if (newestIncomingEvent && (!previousEventDate || newestIncomingEvent.occurredAt > previousEventDate)) {
    shipment.lastTrackingEventAt = newestIncomingEvent.occurredAt
  }

  if (summary.estimatedDeliveryAt && (!incomingDate || !previousEventDate || incomingDate >= previousEventDate)) {
    shipment.estimatedDeliveryAt = summary.estimatedDeliveryAt
  }
  if (summary.courierName) shipment.courierName = summary.courierName
  shipment.lastTrackingAt = receivedAt

  return {
    newEvents,
    statusChanged: shipment.shipmentStatus !== previousShipmentStatus,
    currentTrackingStatusChanged: shipment.currentTrackingStatus !== previousTrackingStatus,
  }
}

function isValidWebhookKey(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) return false
  const providedBuffer = Buffer.from(provided)
  const expectedBuffer = Buffer.from(expected)
  return providedBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(providedBuffer, expectedBuffer)
}

function getNotificationMilestone(status) {
  const value = String(status || '').toLowerCase()
  if (/picked up|shipment picked/.test(value)) return 'picked_up'
  if (/out for delivery/.test(value)) return 'out_for_delivery'
  if (/exception|undeliver|failed delivery|delivery attempt|\brto\b|return to sender/.test(value)) return 'exception'
  if (/deliver/.test(value)) return 'delivered'
  return ''
}

module.exports = {
  applyTrackingUpdate,
  getNotificationMilestone,
  getStatusRank,
  isValidWebhookKey,
  mapTrackingStatus,
  parseTrackingDate,
}
