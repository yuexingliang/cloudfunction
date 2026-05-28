// 统一异常包装
'use strict'

const logger = require('../utils/logger')

module.exports = function errorHandler(err, req, res, _next) {
  logger.error('unhandled', { path: req.path, msg: err.message, stack: err.stack })
  if (res.headersSent) return
  res.status(500).json({ ok: false, code: 'INTERNAL', message: '服务异常' })
}
