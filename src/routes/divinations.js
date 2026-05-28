// 历史记录
'use strict'

const express = require('express')
const auth = require('../middleware/auth')
const { query } = require('../db')

const router = express.Router()

router.get('/divinations', auth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const size = Math.min(50, Math.max(1, Number(req.query.size) || 10))
    const offset = (page - 1) * size
    const rows = await query(
      `SELECT id, type, divine_date, status, params, created_at, finished_at
       FROM divinations
       WHERE openid=? AND status<>'failed'
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [req.openid, size, offset]
    )
    res.json({ ok: true, data: { items: rows, page, size } })
  } catch (e) { next(e) }
})

router.get('/divinations/:id', auth, async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT id, type, divine_date, status, params, reasoning, result, created_at, finished_at
       FROM divinations WHERE id=? AND openid=?`,
      [req.params.id, req.openid]
    )
    if (rows.length === 0) return res.status(404).json({ ok: false, code: 'NOT_FOUND' })
    res.json({ ok: true, data: rows[0] })
  } catch (e) { next(e) }
})

module.exports = router
