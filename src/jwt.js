// JWT 签发 / 验证
'use strict'

const jwt = require('jsonwebtoken')
const config = require('./config')

function sign(openid) {
  return jwt.sign({ openid }, config.jwt.secret, {
    algorithm: 'HS256',
    expiresIn: config.jwt.expiresIn
  })
}

function verify(token) {
  return jwt.verify(token, config.jwt.secret)
}

module.exports = { sign, verify }
