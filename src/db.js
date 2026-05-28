// MySQL 连接池 (mysql2/promise)
'use strict'

const mysql = require('mysql2/promise')
const config = require('./config')

const pool = mysql.createPool(config.db)

// 简单 query 封装：返回 rows
async function query(sql, params) {
  const [rows] = await pool.execute(sql, params)
  return rows
}

// 在事务内执行回调，自动 commit/rollback
async function tx(fn) {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (e) {
    try { await conn.rollback() } catch (_) {}
    throw e
  } finally {
    conn.release()
  }
}

module.exports = { pool, query, tx }
