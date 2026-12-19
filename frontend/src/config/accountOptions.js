import { BadgePercent, Bell, Gift, Heart, MapPin, Package, Sparkles, User, WalletCards, Zap } from 'lucide-react'

export const accountOptions = [
  { id: 'profile', label: 'My Profile', Icon: User },
  { id: 'orders', label: 'Orders', Icon: Package },
  { id: 'coupons', label: 'Coupons', Icon: BadgePercent },
  { id: 'supercoin', label: 'Supercoin', Icon: Zap },
  { id: 'membership', label: 'VERDEL Membership', Icon: Sparkles },
  { id: 'wallet', label: 'Saved Cards & Wallet', Icon: WalletCards },
  { id: 'addresses', label: 'Saved Addresses', Icon: MapPin },
  { id: 'wishlist', label: 'Wishlist', Icon: Heart },
  { id: 'gift-cards', label: 'Gift Cards', Icon: Gift },
  { id: 'notifications', label: 'Notifications', Icon: Bell },
]
