module.exports = (req, res, next) => {
  const isAuthSubmission = req.method === 'POST' && ['/login', '/register'].includes(req.path)
  if (!isAuthSubmission || process.env.NODE_ENV !== 'production' || req.secure) return next()
  return res.status(426).json({ message: 'HTTPS is required for authentication requests' })
}
