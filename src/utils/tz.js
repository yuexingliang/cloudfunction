// 北京时间日期工具
'use strict'

const dayjs = require('dayjs')
const utc = require('dayjs/plugin/utc')
const timezone = require('dayjs/plugin/timezone')
dayjs.extend(utc)
dayjs.extend(timezone)

const BJ = 'Asia/Shanghai'

exports.bjDate = () => dayjs().tz(BJ).format('YYYY-MM-DD')
exports.bjNow  = () => dayjs().tz(BJ).format('YYYY-MM-DD HH:mm:ss')
