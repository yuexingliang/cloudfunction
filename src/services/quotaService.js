// 核心配额逻辑
//   - getUsage(openid): 查今日免费余量 + 已付费未消费数
//   - acquireSlot(openid, params, today): 事务尝试占用一个名额（先免费，免费已用则消费一个 paid 订单）
//   - finishSlot(divinationId, { reasoning, result, error }): 写回算命结果
//   - releaseOnFailure(divinationId): 失败时释放（free 类型 status='failed' 让今日可重试；paid 类型同时释放订单）
'use strict'

const { query, tx } = require('../db')
const config = require('../config')
const { bjDate } = require('../utils/tz')

const NEED_PAYMENT = 'NEED_PAYMENT'

async function getUsage(openid) {
  const today = bjDate()
  // 今日是否已有"成功 or 进行中"的免费记录 → 占用了今日免费名额
  const [freeRow] = await query(
    `SELECT COUNT(*) AS n FROM divinations
     WHERE openid=? AND divine_date=? AND type='free' AND status<>'failed'`,
    [openid, today]
  )
  // 已付费 + 未消费的订单数
  const [paidRow] = await query(
    `SELECT COUNT(*) AS n FROM orders
     WHERE openid=? AND status='paid' AND consumed_divination_id IS NULL`,
    [openid]
  )
  const todayFreeRemaining = freeRow.n > 0 ? 0 : 1
  const paidBalance        = paidRow.n
  return {
    todayFreeRemaining,
    paidBalance,
    needPay:   todayFreeRemaining === 0 && paidBalance === 0,
    unitPrice: config.pay.unitPrice
  }
}

// 占用名额：返回 { divinationId, type: 'free' | 'paid', orderId? }
// 占用失败需付费时抛 NEED_PAYMENT
async function acquireSlot(openid, params) {
  const today = bjDate()
  const paramsJson = JSON.stringify(params)

  return tx(async (conn) => {
    // 优先免费插入
    try {
      const [r] = await conn.execute(
        `INSERT INTO divinations (openid, type, params, divine_date, status)
         VALUES (?, 'free', ?, ?, 'pending')`,
        [openid, paramsJson, today]
      )
      return { divinationId: r.insertId, type: 'free' }
    } catch (e) {
      if (e.code !== 'ER_DUP_ENTRY') throw e
      // 免费已用 → 找 paid 订单
    }

    // 锁定一笔已付未消费订单
    const [orders] = await conn.execute(
      `SELECT id FROM orders
       WHERE openid=? AND status='paid' AND consumed_divination_id IS NULL
       ORDER BY paid_at ASC
       LIMIT 1
       FOR UPDATE`,
      [openid]
    )
    if (orders.length === 0) {
      const err = new Error('need payment')
      err.code = NEED_PAYMENT
      throw err
    }
    const orderId = orders[0].id

    // 插入 paid 算命记录
    const [r] = await conn.execute(
      `INSERT INTO divinations (openid, type, order_id, params, divine_date, status)
       VALUES (?, 'paid', ?, ?, ?, 'pending')`,
      [openid, orderId, paramsJson, today]
    )
    const divinationId = r.insertId

    // 标记订单已消费
    await conn.execute(
      `UPDATE orders SET consumed_divination_id=? WHERE id=?`,
      [divinationId, orderId]
    )

    return { divinationId, type: 'paid', orderId }
  })
}

async function markSuccess(divinationId, { reasoning, result }) {
  await query(
    `UPDATE divinations
     SET status='success', reasoning=?, result=?, finished_at=NOW()
     WHERE id=?`,
    [reasoning || '', result || '', divinationId]
  )
  // 累计 user 计数
  await query(
    `UPDATE users u
     JOIN divinations d ON d.openid = u.openid
     SET u.total_free_used = u.total_free_used + IF(d.type='free', 1, 0),
         u.total_paid_used = u.total_paid_used + IF(d.type='paid', 1, 0)
     WHERE d.id = ?`,
    [divinationId]
  )
}

// 失败补偿：标 failed；如是 paid 类型，把对应订单 consumed_divination_id 释放回 NULL
async function markFailed(divinationId, reason) {
  await tx(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT id, type, order_id FROM divinations WHERE id=?`,
      [divinationId]
    )
    if (rows.length === 0) return
    const d = rows[0]
    await conn.execute(
      `UPDATE divinations SET status='failed', fail_reason=?, finished_at=NOW() WHERE id=?`,
      [String(reason || '').slice(0, 250), divinationId]
    )
    if (d.type === 'paid' && d.order_id) {
      await conn.execute(
        `UPDATE orders SET consumed_divination_id=NULL WHERE id=? AND consumed_divination_id=?`,
        [d.order_id, divinationId]
      )
    }
  })
}

module.exports = { getUsage, acquireSlot, markSuccess, markFailed, NEED_PAYMENT }
