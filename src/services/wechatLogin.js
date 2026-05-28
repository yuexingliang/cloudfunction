// jscode2session
'use strict'

const axios = require('axios')
const config = require('../config')

const URL = 'https://api.weixin.qq.com/sns/jscode2session'

async function code2Session(code) {
  if (!config.wx.appid || !config.wx.secret) {
    throw new Error('wx appid/secret not configured')
  }
  const { data } = await axios.get(URL, {
    params: {
      appid: config.wx.appid,
      secret: config.wx.secret,
      js_code: code,
      grant_type: 'authorization_code'
    },
    timeout: 10000
  })
  if (data.errcode) {
    const err = new Error(`wx login failed: ${data.errcode} ${data.errmsg}`)
    err.code = 'WX_LOGIN_FAIL'
    throw err
  }
  return {
    openid:      data.openid,
    unionid:     data.unionid || null,
    sessionKey:  data.session_key
  }
}

module.exports = { code2Session }
