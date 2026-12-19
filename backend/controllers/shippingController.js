const { checkServiceability } = require('../services/shippingService')

exports.checkServiceability = async (req, res, next) => {
  try {
    res.json(await checkServiceability(String(req.params.pinCode || '').trim()))
  } catch (error) {
    next(error)
  }
}
