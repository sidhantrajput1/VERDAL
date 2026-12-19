const express = require('express')
const { protect } = require('../middleware/authMiddleware')
const authController = require('../controllers/authController')

const router = express.Router()

router.get('/me', protect, authController.getCurrentProfile)
router.put('/me', protect, authController.updateCurrentProfile)
router.post('/me/addresses', protect, authController.addAddress)
router.put('/me/addresses/:addressId', protect, authController.updateAddress)
router.delete('/me/addresses/:addressId', protect, authController.deleteAddress)
router.patch('/me/notifications', protect, authController.updateNotificationPreference)

module.exports = router
