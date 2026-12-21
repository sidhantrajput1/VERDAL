const formatPhoneNumber = (mobile) => {
  const digits = String(mobile || '').replace(/\D/g, '')
  return digits.length === 10 ? `+91${digits}` : `+${digits}`
}

function orderMessage(order) {
  return `Your VERDEL order ${order.orderNumber} is confirmed. Amount due on delivery: ₹${order.total}. Please keep the amount ready when your order arrives.`
}

async function sendEmail({ to, subject, text }) {
  if (!process.env.RESEND_API_KEY || !process.env.ORDER_EMAIL_FROM) {
    return { sent: false, configured: false }
  }
  if (!to) return { sent: false, configured: false }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.ORDER_EMAIL_FROM,
      to: [to],
      subject,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error(`Resend returned HTTP ${response.status}`)
  return { sent: true, configured: true }
}

async function sendSms({ to, message }) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = process.env
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) {
    return { sent: false, configured: false }
  }
  if (!to) return { sent: false, configured: false }

  const form = new URLSearchParams({
    To: formatPhoneNumber(to),
    From: TWILIO_PHONE_NUMBER,
    Body: message,
  })
  const credentials = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(TWILIO_ACCOUNT_SID)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form,
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error(`Twilio returned HTTP ${response.status}`)
  return { sent: true, configured: true }
}

async function attemptNotification(order, statusField, channel, send) {
  if (order[statusField]?.[`${channel}SentAt`]) return { sent: true, configured: true }
  try {
    return await send()
  } catch (error) {
    console.error(`Order ${channel} notification failed for ${order.orderNumber}:`, error.message)
    return { sent: false, configured: true }
  }
}

async function sendCodOrderNotifications(order) {
  const [email, sms] = await Promise.all([
    attemptNotification(order, 'codNotifications', 'email', () => sendEmail({
      to: order.buyer.email,
      subject: `VERDEL order ${order.orderNumber} confirmed`,
      text: [
        `Hi ${order.buyer.name},`,
        '',
        orderMessage(order),
        '',
        'Payment method: Cash on Delivery',
        `Order total: ₹${order.total}`,
        '',
        'Thank you for choosing VERDEL.',
      ].join('\n'),
    })),
    attemptNotification(order, 'codNotifications', 'sms', () => sendSms({
      to: order.buyer.mobile,
      message: orderMessage(order),
    })),
  ])
  return { email, sms }
}

async function sendMerchantOrderNotifications(order) {
  const items = order.items.map((item) => (
    `${item.name} — ${item.quantity} × ₹${item.price}, size ${item.size}, color ${item.color}`
  )).join('\n')
  const paymentMethod = order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Paid online'
  const message = `New VERDEL order ${order.orderNumber}. ${paymentMethod}. Total ₹${order.total}. Customer: ${order.buyer.name}, ${formatPhoneNumber(order.buyer.mobile)}.`
  const [email, sms] = await Promise.all([
    attemptNotification(order, 'merchantNotifications', 'email', () => sendEmail({
      to: process.env.ORDER_NOTIFICATION_EMAIL,
      subject: `New VERDEL order ${order.orderNumber}`,
      text: [
        `A new VERDEL order has been placed: ${order.orderNumber}`,
        '',
        `Payment: ${paymentMethod}`,
        `Customer: ${order.buyer.name}`,
        `Mobile: ${order.buyer.mobile}`,
        `Email: ${order.buyer.email || 'Not provided'}`,
        `Delivery address: ${order.shippingAddress.address}, ${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.pinCode}`,
        '',
        'Items:',
        items,
        '',
        `Subtotal: ₹${order.subtotal}`,
        `Discount: ₹${order.discount || 0}`,
        `Supercoin discount: ₹${order.supercoinDiscount || 0}`,
        `Shipping: ₹${order.shippingCharge}`,
        `Total: ₹${order.total}`,
      ].join('\n'),
    })),
    attemptNotification(order, 'merchantNotifications', 'sms', () => sendSms({
      to: process.env.ORDER_NOTIFICATION_PHONE,
      message,
    })),
  ])
  return { email, sms }
}

const trackingMessages = {
  order_confirmed: 'Your order has been confirmed.',
  shipment_booked: 'A courier shipment has been booked for your order.',
  picked_up: 'The courier has picked up your package.',
  out_for_delivery: 'Your package is out for delivery.',
  delivered: 'Your package has been delivered.',
  exception: 'The courier reported an exception with your delivery. Please contact VERDEL support if you need help.',
}

async function sendTrackingNotifications(order, shipment, milestone) {
  const message = trackingMessages[milestone]
  if (!message) throw new Error('Unsupported tracking notification milestone.')
  const details = [
    `Hi ${order.buyer.name},`,
    '',
    message,
    `VERDEL order: ${order.orderNumber}`,
    shipment?.courierName ? `Courier: ${shipment.courierName}` : '',
    shipment?.awbCode ? `AWB: ${shipment.awbCode}` : '',
    '',
    'Thank you for choosing VERDEL.',
  ].filter(Boolean).join('\n')
  const sendSafely = async (channel, send) => {
    try {
      return await send()
    } catch (error) {
      console.error(`Order ${channel} tracking notification failed for ${order.orderNumber}:`, error.message)
      return { sent: false, configured: true }
    }
  }
  const [email, sms] = await Promise.all([
    sendSafely('email', () => sendEmail({
      to: order.buyer.email,
      subject: `VERDEL update for order ${order.orderNumber}`,
      text: details,
    })),
    sendSafely('SMS', () => sendSms({
      to: order.buyer.mobile,
      message: details,
    })),
  ])
  return { email, sms }
}

module.exports = { sendCodOrderNotifications, sendMerchantOrderNotifications, sendTrackingNotifications }
