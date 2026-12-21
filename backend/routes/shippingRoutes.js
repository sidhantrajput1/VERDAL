const express = require('express')
const { protect, admin } = require('../middleware/authMiddleware')
const shippingController = require('../controllers/shippingController')

const router = express.Router()

router.get('/serviceability/:pinCode', shippingController.checkServiceability)
router.post('/webhooks/shiprocket', shippingController.receiveShiprocketWebhook)
router.get('/orders/:orderId/tracking', protect, shippingController.getCustomerOrderTracking)
router.get('/admin/shipments', protect, admin, shippingController.listShipments)
router.post('/admin/shipments/:orderId/create', protect, admin, shippingController.createShipment)
router.get('/admin/shipments/:id/couriers', protect, admin, shippingController.listCouriers)
router.get('/admin/shipments/:id', protect, admin, shippingController.getShipment)
router.post('/admin/shipments/:id/assign-courier', protect, admin, shippingController.assignCourier)
router.post('/admin/shipments/:id/generate-awb', protect, admin, shippingController.generateAwb)
router.get('/admin/shipments/:id/label', protect, admin, shippingController.generateLabel)
router.post('/admin/shipments/:id/pickup', protect, admin, shippingController.requestPickup)
router.post('/admin/shipments/:id/manifest', protect, admin, shippingController.generateManifest)
router.get('/admin/shipments/:id/tracking', protect, admin, shippingController.getShipmentTracking)
router.post('/admin/shipments/:id/refresh-tracking', protect, admin, shippingController.refreshShipmentTracking)
router.get('/admin/shipments/:id/track', protect, admin, shippingController.refreshShipmentTracking)
router.post('/admin/shipments/:id/cancel', protect, admin, shippingController.cancelShipment)

module.exports = router
