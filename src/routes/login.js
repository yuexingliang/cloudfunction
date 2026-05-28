'use strict'

const express = require('express')
const { code2Session } = require('../services/wechatLogin')
const userService = require('../services/userService')
const jwt = require('../jwt')
const config = require('../config')

const router = express.Router()

router.post('/login', async (req, res, next) => {
  try {
    const { code } = req.body || {}
    if (!code) {
      return res.status(400).json({ ok: false, code: 'BAD_REQUEST', message: 'code is required' })
    }
    const session = await code2Session(code)
    await userService.upsert(session)
    const token = jwt.sign(session.openid)
    res.json({
      ok: true,
      data: {
        token,
        openid:    session.openid,
        expiresIn: config.jwt.expiresIn
      }
    })
  } catch (e) {
    if (e.code === 'WX_LOGIN_FAIL') {
      return res.status(401).json({ ok: false, code: 'WX_LOGIN_FAIL', message: e.message })
    }
    next(e)
  }
})

module.exports = router
