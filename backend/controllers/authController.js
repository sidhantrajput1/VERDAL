const mongoose = require('mongoose')
const { User } = require('../models')
const { buildProfileUpdate } = require('../services/profileService')
const { refreshMembership } = require('../services/membershipService')

function profileResponse(user) {
  const nameParts = user.name.trim().split(/\s+/)
  return {
    id: String(user._id),
    name: user.name,
    firstName: user.firstName || nameParts[0] || '',
    lastName: user.lastName || nameParts.slice(1).join(' '),
    email: user.email,
    mobile: user.mobile || '',
    gender: user.gender || '',
    supercoinBalance: user.supercoinBalance || 0,
    membershipExpiresAt: user.membershipExpiresAt,
    membershipActive: Boolean(user.membershipExpiresAt && user.membershipExpiresAt > new Date()),
    membershipQualifyingUnits: user.membershipQualifyingUnits || 0,
    role: user.role,
    addresses: user.addresses,
    notificationAllowed: Boolean(user.notificationAllowed),
    notificationConsentAt: user.notificationConsentAt,
    createdAt: user.createdAt,
  }
}

function validAddress(body) {
  const fields = ['fullName', 'mobile', 'address', 'city', 'state', 'pinCode']
  const address = Object.fromEntries(fields.map((field) => [field, String(body[field] || '').trim()]))
  address.label = String(body.label || '').trim().slice(0, 40)
  address.locality = String(body.locality || '').trim()
  address.landmark = String(body.landmark || '').trim()
  address.alternatePhone = String(body.alternatePhone || '').replace(/\s+/g, '')
  if (body.location != null) {
    const rawLat = body.location.lat
    const rawLng = body.location.lng
    const lat = Number(rawLat)
    const lng = Number(rawLng)
    if (rawLat == null || String(rawLat).trim() === '' || !Number.isFinite(lat) || lat < -90 || lat > 90
      || rawLng == null || String(rawLng).trim() === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return { error: 'Select a valid location on the map' }
    }
    address.location = { lat, lng }
  }
  if (fields.some((field) => !address[field])) return { error: 'Complete all required address fields' }
  address.mobile = address.mobile.replace(/\s+/g, '')
  if (!/^(?:\+91)?[6-9]\d{9}$/.test(address.mobile)) return { error: 'Enter a valid Indian mobile number' }
  if (address.alternatePhone && !/^(?:\+91)?[6-9]\d{9}$/.test(address.alternatePhone)) return { error: 'Enter a valid alternate Indian mobile number' }
  if (!/^\d{6}$/.test(address.pinCode)) return { error: 'Enter a valid six-digit PIN code' }
  if (address.fullName.length > 120 || address.address.length > 500 || address.locality.length > 100 || address.city.length > 100 || address.state.length > 100 || address.landmark.length > 200) {
    return { error: 'One or more address fields are too long' }
  }
  return { address }
}

exports.validAddress = validAddress

async function findCurrentUser(req, res) {
  const user = await User.findById(req.user.id).select('name firstName lastName email mobile gender supercoinBalance membershipExpiresAt membershipQualifyingUnits role addresses createdAt notificationAllowed notificationConsentAt')
  if (!user) {
    res.status(404).json({ message: 'Account not found' })
    return null
  }
  return user
}

exports.getCurrentProfile = async (req, res, next) => {
  try {
    const user = await findCurrentUser(req, res)
    if (user) {
      await refreshMembership(user)
      res.json(profileResponse(user))
    }
  } catch (error) { next(error) }
}

exports.updateCurrentProfile = async (req, res, next) => {
  try {
    const result = buildProfileUpdate(req.body)
    if (result.error) return res.status(400).json({ message: result.error })
    const user = await findCurrentUser(req, res)
    if (!user) return
    Object.assign(user, result.update)
    await user.save()
    res.json(profileResponse(user))
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That email address is already associated with an account' })
    next(error)
  }
}

exports.addAddress = async (req, res, next) => {
  try {
    const result = validAddress(req.body)
    if (result.error) return res.status(400).json({ message: result.error })
    const user = await findCurrentUser(req, res)
    if (!user) return
    user.addresses.push(result.address)
    await user.save()
    res.status(201).json(profileResponse(user))
  } catch (error) { next(error) }
}

exports.updateAddress = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.addressId)) return res.status(400).json({ message: 'Invalid address id' })
    const result = validAddress(req.body)
    if (result.error) return res.status(400).json({ message: result.error })
    const user = await findCurrentUser(req, res)
    if (!user) return
    const address = user.addresses.id(req.params.addressId)
    if (!address) return res.status(404).json({ message: 'Saved address not found' })
    address.set(result.address)
    await user.save()
    res.json(profileResponse(user))
  } catch (error) { next(error) }
}

exports.deleteAddress = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.addressId)) return res.status(400).json({ message: 'Invalid address id' })
    const user = await findCurrentUser(req, res)
    if (!user) return
    const address = user.addresses.id(req.params.addressId)
    if (!address) return res.status(404).json({ message: 'Saved address not found' })
    address.deleteOne()
    await user.save()
    res.json(profileResponse(user))
  } catch (error) { next(error) }
}

exports.updateNotificationPreference = async (req, res, next) => {
  try {
    if (typeof req.body.allowed !== 'boolean') return res.status(400).json({ message: 'Notification preference must be allowed or denied' })
    const user = await findCurrentUser(req, res)
    if (!user) return
    user.notificationAllowed = req.body.allowed
    user.notificationConsentAt = new Date()
    await user.save()
    res.json({ notificationAllowed: user.notificationAllowed, notificationConsentAt: user.notificationConsentAt })
  } catch (error) { next(error) }
}
