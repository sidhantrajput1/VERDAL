const env = import.meta.env

export const businessDetails = {
  email: env.VITE_BUSINESS_EMAIL || '',
  phone: env.VITE_BUSINESS_PHONE || '',
  address: env.VITE_BUSINESS_ADDRESS || '',
  grievanceName: env.VITE_GRIEVANCE_OFFICER_NAME || '',
  grievanceEmail: env.VITE_GRIEVANCE_OFFICER_EMAIL || '',
  grievancePhone: env.VITE_GRIEVANCE_OFFICER_PHONE || '',
  instagram: env.VITE_INSTAGRAM_URL || '',
  facebook: env.VITE_FACEBOOK_URL || '',
  whatsappNumber: String(env.VITE_WHATSAPP_BUSINESS_NUMBER || '').replace(/\D/g, ''),
  exchangeWindow: env.VITE_EXCHANGE_WINDOW || '',
  dispatchTimeline: env.VITE_DISPATCH_TIMELINE || '',
  deliveryTimeline: env.VITE_DELIVERY_TIMELINE || '',
}
