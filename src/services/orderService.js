// 订单 CRUD
'use strict'

const { v4: uuidv4 } = require('uuid')
const { query } = require('../db')
const config = require('../config')

function newOutTradeNo() {
  return uuidv4().replace(/-/g, '')   // 32 位 hex
}

async function create(openid) {
  const outTradeNo = newOutTradeNo()
  await query(
    `INSERT INTO orders (out_trade_no, openid, amount, status)
     VALUES (?, ?, ?, 'created')`,
    [outTradeNo, openid, config.pay.unitPrice]
  )
  const rows = await query('SELECT * FROM orders WHERE out_trade_no=?', [outTradeNo])
  return rows[0]
}

async function findByOutTradeNo(outTradeNo) {
  const rows = await query('SELECT * FROM orders WHERE out_trade_no=?', [outTradeNo])
  return rows[0] || null
}

async function setPrepayId(outTradeNo, prepayId) {
  await query(`UPDATE orders SET prepay_id=? WHERE out_trade_no=?`, [prepayId, outTradeNo])
}

// 幂等更新为 paid（只对 created 生效）
async function markPaid(outTradeNo, transactionId) {
  const r = await query(
    `UPDATE orders SET status='paid', transaction_id=?, paid_at=NOW()
     WHERE out_trade_no=? AND status='created'`,
    [transactionId, outTradeNo]
  )
  return r.affectedRows > 0
}

module.exports = { create, findByOutTradeNo, setPrepayId, markPaid }
