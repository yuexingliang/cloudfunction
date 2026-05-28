// 用户 upsert / 查询
'use strict'

const { query } = require('../db')

async function upsert({ openid, unionid, sessionKey }) {
  await query(
    `INSERT INTO users (openid, unionid, session_key, last_login_at)
     VALUES (?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       unionid       = COALESCE(VALUES(unionid), unionid),
       session_key   = VALUES(session_key),
       last_login_at = NOW()`,
    [openid, unionid, sessionKey]
  )
}

async function findByOpenid(openid) {
  const rows = await query('SELECT * FROM users WHERE openid = ?', [openid])
  return rows[0] || null
}

module.exports = { upsert, findByOpenid }
