// 算命主接口
//   1. 鉴权
//   2. 校验入参
//   3. 事务占用名额（free 或 paid）；占用失败 → 402 NEED_PAYMENT
//   4. 设 SSE 头 → 调 DeepSeek 流式
//   5. 流过程透传 + 累积 reasoning/result
//   6. 流结束 → 异步写入 divinations.result/status='success'
//   7. 流失败 → markFailed（free 当天可重试；paid 释放订单）
'use strict'

const express = require('express')
const auth = require('../middleware/auth')
const quotaService = require('../services/quotaService')
const deepseek = require('../services/deepseek')
const logger = require('../utils/logger')

const router = express.Router()

router.post('/divine', auth, async (req, res, next) => {
  const body = req.body || {}
  const { name = '', gender = 'male', calendar = 'solar', birthDate = '', shichen = '时辰未知', topics = [] } = body
  if (!name || !birthDate || !Array.isArray(topics) || topics.length === 0) {
    return res.status(400).json({ ok: false, code: 'BAD_REQUEST', message: 'name/birthDate/topics required' })
  }

  // 1. 占用配额
  let slot
  try {
    slot = await quotaService.acquireSlot(req.openid, body)
  } catch (e) {
    if (e.code === quotaService.NEED_PAYMENT) {
      return res.status(402).json({ ok: false, code: 'NEED_PAYMENT', message: '今日免费已用，请支付 9.9 元再算一卦' })
    }
    return next(e)
  }

  // 2. 设 SSE 头并准备调上游
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  if (typeof res.flushHeaders === 'function') res.flushHeaders()

  let reasoningBuf = ''
  let resultBuf    = ''
  let leftover     = ''   // 跨 chunk 的不完整字符串
  let failed       = false

  // 解析 SSE 帧累积 reasoning_content / content（同时透传给客户端）
  function consume(chunkStr) {
    leftover += chunkStr
    let idx
    while ((idx = leftover.indexOf('\n\n')) !== -1) {
      const evt = leftover.slice(0, idx)
      leftover  = leftover.slice(idx + 2)
      const lines = evt.split('\n')
      let dataStr = ''
      for (const ln of lines) {
        if (ln.startsWith('data:')) dataStr += ln.slice(5).replace(/^\s/, '')
      }
      if (!dataStr || dataStr === '[DONE]') continue
      try {
        const json = JSON.parse(dataStr)
        const choice = (json.choices && json.choices[0]) || {}
        const delta = choice.delta || choice.message || {}
        if (delta.reasoning_content) reasoningBuf += delta.reasoning_content
        if (delta.content)           resultBuf    += delta.content
      } catch (_) {}
    }
  }

  let upstream
  try {
    const prompts = deepseek.buildPrompts(body)
    upstream = await deepseek.streamCompletion(prompts)
  } catch (err) {
    failed = true
    const detail = err.response ? `${err.response.status}` : err.message
    res.write(`data: ${JSON.stringify({ error: 'upstream error: ' + detail })}\n\n`)
    res.write('data: [DONE]\n\n')
    res.end()
    await quotaService.markFailed(slot.divinationId, 'upstream: ' + detail).catch(e => logger.error('markFailed', { msg: e.message }))
    return
  }

  // 客户端断连
  req.on('close', () => {
    try { upstream.destroy() } catch (e) {}
  })

  upstream.on('data', (chunk) => {
    res.write(chunk)
    try { consume(chunk.toString('utf8')) } catch (_) {}
  })

  upstream.on('end', async () => {
    res.write('data: [DONE]\n\n')
    res.end()
    if (failed) return
    try {
      await quotaService.markSuccess(slot.divinationId, { reasoning: reasoningBuf, result: resultBuf })
    } catch (e) {
      logger.error('markSuccess', { msg: e.message, divinationId: slot.divinationId })
    }
  })

  upstream.on('error', async (err) => {
    failed = true
    res.write(`data: ${JSON.stringify({ error: 'stream error: ' + err.message })}\n\n`)
    res.write('data: [DONE]\n\n')
    res.end()
    await quotaService.markFailed(slot.divinationId, 'stream: ' + err.message).catch(e => logger.error('markFailed', { msg: e.message }))
  })
})

module.exports = router
