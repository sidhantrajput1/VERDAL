const express = require('express')
const multer = require('multer')
const { protect, admin } = require('../middleware/authMiddleware')
const productController = require('../controllers/productController')

const router = express.Router()
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, done) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      const error = new Error('Upload JPG, PNG, WebP, or AVIF product images')
      error.status = 400
      return done(error)
    }
    done(null, true)
  },
})

router.get('/admin/dashboard/stats', protect, admin, productController.dashboardStats)
router.get('/admin/products', protect, admin, productController.listAdminProducts)
router.get('/admin/products/:id', protect, admin, productController.getAdminProduct)
router.post('/admin/products', protect, admin, productController.createProduct)
router.post('/products', protect, admin, productController.createProduct)
router.put('/products/:id', protect, admin, productController.updateProduct)
router.delete('/products/:id', protect, admin, productController.deleteProduct)
router.patch('/admin/products/:id/status', protect, admin, productController.updateStatus)
router.patch('/admin/products/:id/stock', protect, admin, productController.updateStock)
router.post('/products/:id/images', protect, admin, imageUpload.array('images', 8), productController.uploadImages)
router.get('/products', productController.listPublicProducts)
router.get('/products/:slug', productController.getPublicProduct)

module.exports = router
