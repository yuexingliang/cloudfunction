// 微信支付 v3 JSAPI 封装（支持 mock 开关）
'use strict'

const crypto = require('crypto')
const config = require('../config')
const logger = require('../utils/logger')

let payClient = null
let pluginRsa = null

function lazyClient() {
  if (config.pay.mock) return null
  if (payClient) return payClient
  // 仅在真实模式下加载 SDK，避免 mock 环境强制安装
  const { Wechatpay, Rsa } = require('wechatpay-axios-plugin')
  pluginRsa = Rsa
  payClient = new Wechatpay({
    mchid:      config.pay.mchId,
    serial:     config.pay.certSerial,
    privateKey: config.pay.privateKey,
    certs: { _SDK_AUTO_DOWNLOAD_: true },
    secret:     config.pay.apiV3Key
  })
  return payClient
}

// JSAPI 下单 → 返回 prepay_id
async function jsapiPrepay({ outTradeNo, openid, amount, description }) {
  if (config.pay.mock) {
    return { prepay_id: 'MOCK_' + outTradeNo }
  }
  const client = lazyClient()
  const { data } = await client.v3.pay.transactions.jsapi.post({
    appid:        config.wx.appid,
    mchid:        config.pay.mchId,
    description,
    out_trade_no: outTradeNo,
    notify_url:   config.pay.notifyUrl,
    amount:       { total: amount, currency: 'CNY' },
    payer:        { openid }
  })
  return data
}

// 给小程序前端 wx.requestPayment 用的签名包
function buildPayParams({ prepayId }) {
  if (config.pay.mock) {
    return {
      mock:     true,
      timeStamp: String(Math.floor(Date.now() / 1000)),
      nonceStr:  crypto.randomBytes(8).toString('hex'),
      package:   `prepay_id=${prepayId}`,
      signType:  'RSA',
      paySign:   'MOCK_SIGN'
    }
  }

  const timeStamp = String(Math.floor(Date.now() / 1000))
  const nonceStr  = crypto.randomBytes(16).toString('hex')
  const pkg       = `prepay_id=${prepayId}`
  const message   = [config.wx.appid, timeStamp, nonceStr, pkg].join('\n') + '\n'
  const sign = crypto.createSign('RSA-SHA256')
  sign.update(message)
  const paySign = sign.sign(config.pay.privateKey, 'base64')
  return { timeStamp, nonceStr, package: pkg, signType: 'RSA', paySign }
}

// 验签 + 解密 notify body
//   headers: { wechatpaySerial, wechatpayTimestamp, wechatpayNonce, wechatpaySignature }
//   rawBody: 原始 JSON 字符串
async function decryptNotify({ headers, rawBody }) {
  if (config.pay.mock) {
    // mock 模式：直接信任 body
    return JSON.parse(rawBody)
  }
  const client = lazyClient()
  const { Rsa, Aes } = require('wechatpay-axios-plugin')

  // 验签：取证书库中对应序列号的公钥
  // 由插件自动管理证书，这里调用其 verifier
  const certs = await client.platformCerts()
  const cert = certs[headers.wechatpaySerial]
  if (!cert) throw new Error('platform cert not found: ' + headers.wechatpaySerial)
  const verifyMessage = [
    headers.wechatpayTimestamp,
    headers.wechatpayNonce,
    rawBody
  ].join('\n') + '\n'
  const ok = Rsa.verify(verifyMessage, headers.wechatpaySignature, cert)
  if (!ok) throw new Error('notify signature verify failed')

  // 解密 resource.ciphertext
  const body = JSON.parse(rawBody)
  const r = body.resource
  const plain = Aes.AesGcm.decrypt(r.nonce, config.pay.apiV3Key, r.ciphertext, r.associated_data)
  return JSON.parse(plain)
}

module.exports = { jsapiPrepay, buildPayParams, decryptNotify }
