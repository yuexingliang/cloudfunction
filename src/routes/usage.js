'use strict'

const express = require('express')
const auth = require('../middleware/auth')
const quotaService = require('../services/quotaService')

const router = express.Router()

router.get('/usage', auth, async (req, res, next) => {
  try {
    const data = await quotaService.getUsage(req.openid)
    res.json({ ok: true, data })
  } catch (e) { next(e) }
})

module.exports = router
