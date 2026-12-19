const genders = ['male', 'female', 'other', 'prefer_not_to_say']

function buildProfileUpdate(body) {
  let firstName
  let lastName
  if (body.firstName !== undefined || body.lastName !== undefined) {
    firstName = String(body.firstName || '').trim()
    lastName = String(body.lastName || '').trim()
  } else {
    const nameParts = String(body.name || '').trim().split(/\s+/)
    firstName = nameParts.shift() || ''
    lastName = nameParts.join(' ')
  }

  const name = [firstName, lastName].filter(Boolean).join(' ')
  const email = String(body.email || '').trim().toLowerCase()
  const mobile = String(body.mobile || '').replace(/\s+/g, '')
  const gender = String(body.gender || '').trim().toLowerCase()
  if (!name || name.length > 120 || firstName.length > 60 || lastName.length > 60) {
    return { error: 'Enter first and last names up to 60 characters each' }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { error: 'Enter a valid email address' }
  }
  if (mobile && !/^(?:\+91)?[6-9]\d{9}$/.test(mobile)) {
    return { error: 'Enter a valid Indian mobile number' }
  }
  if (gender && !genders.includes(gender)) {
    return { error: 'Select a valid gender option' }
  }

  return {
    update: {
      firstName,
      lastName,
      name,
      email,
      mobile: mobile || undefined,
      gender: gender || undefined,
    },
  }
}

module.exports = { buildProfileUpdate }
