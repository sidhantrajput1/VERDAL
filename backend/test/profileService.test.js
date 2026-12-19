const assert = require('node:assert/strict')
const { test } = require('node:test')
const { buildProfileUpdate } = require('../services/profileService')

test('builds a normalized profile update from separate personal and contact fields', () => {
  assert.deepEqual(buildProfileUpdate({
    firstName: '  Sidha ',
    lastName: 'Rajput ',
    email: '  Sidha@example.com ',
    mobile: '+91 98765 43210',
    gender: 'Female',
  }), {
    update: {
      firstName: 'Sidha',
      lastName: 'Rajput',
      name: 'Sidha Rajput',
      email: 'sidha@example.com',
      mobile: '+919876543210',
      gender: 'female',
    },
  })
})

test('preserves the existing full-name profile update shape', () => {
  assert.deepEqual(buildProfileUpdate({
    name: 'Sidha Rajput',
    email: 'sidha@example.com',
    mobile: '',
    gender: '',
  }).update, {
    firstName: 'Sidha',
    lastName: 'Rajput',
    name: 'Sidha Rajput',
    email: 'sidha@example.com',
    mobile: undefined,
    gender: undefined,
  })
})

test('rejects invalid email, mobile, and gender values', () => {
  for (const profile of [
    { firstName: 'Sidha', lastName: 'Rajput', email: 'invalid' },
    { firstName: 'Sidha', lastName: 'Rajput', email: 'sidha@example.com', mobile: '123' },
    { firstName: 'Sidha', lastName: 'Rajput', email: 'sidha@example.com', gender: 'unknown' },
  ]) {
    assert.ok(buildProfileUpdate(profile).error)
  }
})
