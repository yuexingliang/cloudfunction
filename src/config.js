// 集中读取环境变量；缺失必填项则启动失败
'use strict'

function required(key) {
  const v = process.env[key]
  if (!v) throw new Error(`[config] env ${key} is required`)
  return v
}

function optional(key, def) {
  return process.env[key] || def
}

function readPrivateKey() {
  // 优先读 base64（避免 SCF 控制台填多行 PEM 转义麻烦）
  const b64 = process.env.WX_PAY_PRIVATE_KEY_B64
  if (b64) return Buffer.from(b64, 'base64').toString('utf8')
  return process.env.WX_PAY_PRIVATE_KEY || ''
}

const config = {
  // 微信小程序
  wx: {
    appid:  optional('WX_APPID', ''),
    secret: optional('WX_SECRET', '')
  },

  jwt: {
    secret:    optional('JWT_SECRET', 'dev-secret-please-change'),
    expiresIn: 7 * 24 * 3600
  },

  deepseek: {
    apiKey: optional('DEEPSEEK_API_KEY', ''),
    model:  optional('DEEPSEEK_MODEL',  'deepseek-v4-pro'),
    url:    optional('DEEPSEEK_URL',    'https://api.deepseek.com/chat/completions')
  },

  db: {
    host:     optional('DB_HOST', '127.0.0.1'),
    port:     Number(optional('DB_PORT', 3306)),
    user:     optional('DB_USER', 'root'),
    password: optional('DB_PASSWORD', ''),
    database: optional('DB_NAME', 'xuanji'),
    waitForConnections: true,
    connectionLimit: 5,
    timezone: '+08:00'
  },

  pay: {
    mock:        optional('WX_PAY_MOCK', 'true') === 'true',
    unitPrice:   990,                                    // 9.9 元 = 990 分
    mchId:       optional('WX_MCH_ID', ''),
    apiV3Key:    optional('WX_PAY_API_V3_KEY', ''),
    privateKey:  readPrivateKey(),
    certSerial:  optional('WX_PAY_CERT_SERIAL', ''),
    notifyUrl:   optional('WX_PAY_NOTIFY_URL', '')
  },

  port: Number(optional('PORT', 9000))
}

// 启动期硬性校验：非 mock 模式下支付必填项
if (!config.pay.mock) {
  ['mchId', 'apiV3Key', 'privateKey', 'certSerial', 'notifyUrl'].forEach(k => {
    if (!config.pay[k]) throw new Error(`[config] pay.${k} is required when WX_PAY_MOCK=false`)
  })
}

module.exports = config
