require('dotenv').config()
const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const { rateLimit } = require('express-rate-limit')
const apiRoutes = require('./routes/api')
const productRoutes = require('./routes/productRoutes')
const shippingRoutes = require('./routes/shippingRoutes')
const authRoutes = require('./routes/authRoutes')
const requireHttpsForAuth = require('./middleware/requireHttpsForAuth')

const app = express()
app.set('trust proxy', 1)
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }))
app.use(express.json({ limit: '10mb' }))
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }))
app.use('/api/auth', requireHttpsForAuth)
app.use('/api/auth', authRoutes)
app.use('/api', productRoutes)
app.use('/api', shippingRoutes)
app.use('/api', apiRoutes)
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'VERDEL API' }))
app.use((req, res) => res.status(404).json({ message: 'Route not found' }))
app.use((error, req, res, next) => {
  console.error(error)
  const status = error.status
    || (error.name === 'ValidationError' ? 400 : null)
    || (error.name === 'CastError' ? 400 : null)
    || (error.name === 'MulterError' ? 400 : null)
    || (error.code === 11000 ? 409 : null)
    || 500
  res.status(status).json({ message: status === 500 ? 'Server error' : error.message })
})

const port = process.env.PORT || 5000
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/verdel'
mongoose.connect(mongoUri)
  .then(() => {
    app.listen(port, () => console.log(`VERDEL API running on http://localhost:${port}`))
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message)
    console.error('Start MongoDB locally on 127.0.0.1:27017, or set MONGODB_URI to a reachable MongoDB connection string.')
    process.exit(1)
  })
