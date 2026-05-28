// app.js —— 玄机阁 SCF Web 函数入口
//   挂载 /api/* 路由，提供登录 / 配额 / 算命 / 支付 / 历史
'use strict'

const express = require('express')
const config = require('./src/config')
const errorHandler = require('./src/middleware/error')
const logger = require('./src/utils/logger')

const loginRoute       = require('./src/routes/login')
const usageRoute       = require('./src/routes/usage')
const divineRoute      = require('./src/routes/divine')
const payRoute         = require('./src/routes/pay')
const divinationsRoute = require('./src/routes/divinations')

const app = express()

// CORS（小程序无需，便于本地浏览器调试）
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST,GET,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.status(204).end()
  next()
})

// 健康检查
app.get('/', (_req, res) => res.send('XuanJi Fortune SCF OK'))
app.get('/healthz', (_req, res) => res.json({ ok: true, t: Date.now() }))

// 微信支付回调 → 必须用 raw body 验签，独立注册在 json parser 之前
app.post('/api/pay/notify', express.raw({ type: '*/*', limit: '256kb' }), payRoute.notifyHandler)

// 通用 JSON parser
app.use(express.json({ limit: '1mb' }))

// 业务路由
app.use('/api', loginRoute)
app.use('/api', usageRoute)
app.use('/api', divineRoute)
app.use('/api', payRoute)
app.use('/api', divinationsRoute)

app.use(errorHandler)

app.listen(config.port, '0.0.0.0', () => {
  logger.info('xuanji-fortune listening', { port: config.port, payMock: config.pay.mock })
})
