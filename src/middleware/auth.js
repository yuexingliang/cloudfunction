// 解析 Authorization: Bearer <token> → req.openid
'use strict'

const { verify } = require('../jwt')

module.exports = function auth(req, res, next) {
  const h = req.headers['authorization'] || ''
  const m = h.match(/^Bearer\s+(.+)$/i)
  if (!m) return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: '未登录' })
  try {
    const payload = verify(m[1])
    req.openid = payload.openid
    next()
  } catch (e) {
    return res.status(401).json({ ok: false, code: 'TOKEN_INVALID', message: '凭证无效或已过期' })
  }
}
