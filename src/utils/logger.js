// 极简结构化日志
'use strict'

function ts() { return new Date().toISOString() }

exports.info  = (msg, extra) => console.log(JSON.stringify({ t: ts(), level: 'info',  msg, ...extra }))
exports.warn  = (msg, extra) => console.warn(JSON.stringify({ t: ts(), level: 'warn',  msg, ...extra }))
exports.error = (msg, extra) => console.error(JSON.stringify({ t: ts(), level: 'error', msg, ...extra }))
