const express = require('express')
const shippingController = require('../controllers/shippingController')

const router = express.Router()

router.get('/serviceability/:pinCode', shippingController.checkServiceability)

module.exports = router
