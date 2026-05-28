'use strict'

const express = require('express')
const auth = require('../middleware/auth')
const orderService = require('../services/orderService')
const wechatPay = require('../services/wechatPay')
const config = require('../config')
const logger = require('../utils/logger')

const router = express.Router()

// ============ 1. 创建订单 ============
router.post('/pay/create', auth, async (req, res, next) => {
  try {
    const order = await orderService.create(req.openid)
    const { prepay_id } = await wechatPay.jsapiPrepay({
      outTradeNo:  order.out_trade_no,
      openid:      req.openid,
      amount:      order.amount,
      description: order.description
    })
    await orderService.setPrepayId(order.out_trade_no, prepay_id)
    const payParams = wechatPay.buildPayParams({ prepayId: prepay_id })
    res.json({
      ok: true,
      data: {
        outTradeNo: order.out_trade_no,
        amount:     order.amount,
        payParams
      }
    })
  } catch (e) { next(e) }
})

// ============ 2. 前端轮询 ============
router.get('/pay/status', auth, async (req, res, next) => {
  try {
    const { outTradeNo } = req.query
    if (!outTradeNo) return res.status(400).json({ ok: false, code: 'BAD_REQUEST' })
    const order = await orderService.findByOutTradeNo(outTradeNo)
    if (!order || order.openid !== req.openid) {
      return res.status(404).json({ ok: false, code: 'NOT_FOUND' })
    }
    res.json({ ok: true, data: { status: order.status } })
  } catch (e) { next(e) }
})

// ============ 3. mock 模式专用：手工把订单切 paid ============
router.post('/pay/mock-confirm', auth, async (req, res, next) => {
  if (!config.pay.mock) {
    return res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'only available in mock mode' })
  }
  try {
    const { outTradeNo } = req.body || {}
    const order = await orderService.findByOutTradeNo(outTradeNo)
    if (!order || order.openid !== req.openid) {
      return res.status(404).json({ ok: false, code: 'NOT_FOUND' })
    }
    await orderService.markPaid(outTradeNo, 'MOCK_TX_' + outTradeNo)
    res.json({ ok: true, data: { status: 'paid' } })
  } catch (e) { next(e) }
})

// ============ 4. 微信回调 handler（独立导出，由 app.js 用 raw body 注册） ============
async function notifyHandler(req, res) {
  try {
    const rawBody = req.body && Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '')
    const headers = {
      wechatpaySerial:    req.headers['wechatpay-serial'],
      wechatpayTimestamp: req.headers['wechatpay-timestamp'],
      wechatpayNonce:     req.headers['wechatpay-nonce'],
      wechatpaySignature: req.headers['wechatpay-signature']
    }
    const decoded = await wechatPay.decryptNotify({ headers, rawBody })
    const outTradeNo    = decoded.out_trade_no
    const transactionId = decoded.transaction_id
    const tradeState    = decoded.trade_state
    if (tradeState === 'SUCCESS') {
      const updated = await orderService.markPaid(outTradeNo, transactionId)
      logger.info('pay.notify', { outTradeNo, updated })
    } else {
      logger.warn('pay.notify non-success', { outTradeNo, tradeState })
    }
    return res.status(200).json({ code: 'SUCCESS', message: 'OK' })
  } catch (e) {
    logger.error('pay.notify err', { msg: e.message })
    return res.status(401).json({ code: 'FAIL', message: 'verify failed' })
  }
}

module.exports = router
module.exports.notifyHandler = notifyHandler
