const assert = require('node:assert/strict')
const { test } = require('node:test')
const { validAddress } = require('../controllers/authController')

const requiredAddress = {
  fullName: '  Asha Verma ',
  mobile: '+91 98765 43210',
  address: '  12 Green Road ',
  city: 'Pune',
  state: 'Maharashtra',
  pinCode: '411001',
}

test('normalizes and preserves optional saved-address details and map coordinates', () => {
  const result = validAddress({
    ...requiredAddress,
    label: 'Home',
    locality: 'Koregaon Park',
    landmark: 'Near the garden',
    alternatePhone: '91234 56789',
    location: { lat: 18.5362, lng: 73.894 },
  })

  assert.deepEqual(result, {
    address: {
      fullName: 'Asha Verma',
      mobile: '+919876543210',
      address: '12 Green Road',
      city: 'Pune',
      state: 'Maharashtra',
      pinCode: '411001',
      label: 'Home',
      locality: 'Koregaon Park',
      landmark: 'Near the garden',
      alternatePhone: '9123456789',
      location: { lat: 18.5362, lng: 73.894 },
    },
  })
})

test('rejects invalid alternate phone numbers and map coordinates', () => {
  assert.match(validAddress({ ...requiredAddress, alternatePhone: '12345' }).error, /alternate/)
  assert.match(validAddress({ ...requiredAddress, location: { lat: 91, lng: 73 } }).error, /location/)
  assert.match(validAddress({ ...requiredAddress, location: { lat: '', lng: 73 } }).error, /location/)
})
