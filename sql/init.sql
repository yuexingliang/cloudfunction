-- 玄机阁 数据库初始化脚本
-- MySQL 5.7+ / utf8mb4
-- 执行：mysql -h $DB_HOST -u $DB_USER -p $DB_NAME < sql/init.sql

SET NAMES utf8mb4;

-- ============ 1. 用户表 ============
CREATE TABLE IF NOT EXISTS users (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  openid          VARCHAR(64)  NOT NULL UNIQUE,
  unionid         VARCHAR(64)  DEFAULT NULL,
  session_key     VARCHAR(64)  DEFAULT NULL,
  total_free_used INT UNSIGNED NOT NULL DEFAULT 0,
  total_paid_used INT UNSIGNED NOT NULL DEFAULT 0,
  last_login_at   DATETIME     DEFAULT NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============ 2. 算命记录表 ============
CREATE TABLE IF NOT EXISTS divinations (
  id           BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  openid       VARCHAR(64)  NOT NULL,
  type         ENUM('free','paid') NOT NULL,
  order_id     BIGINT UNSIGNED DEFAULT NULL,
  params       JSON         NOT NULL,
  reasoning    LONGTEXT,
  result       LONGTEXT,
  status       ENUM('pending','success','failed') NOT NULL DEFAULT 'pending',
  fail_reason  VARCHAR(255) DEFAULT NULL,
  divine_date  DATE         NOT NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at  DATETIME     DEFAULT NULL,
  -- 免费类型当日唯一（失败不参与去重，便于重试）
  free_dedup_key VARCHAR(80) GENERATED ALWAYS AS (
    CASE WHEN type='free' AND status<>'failed'
         THEN CONCAT(openid, '#', divine_date)
         ELSE NULL END
  ) STORED,
  UNIQUE KEY uniq_free_per_day  (free_dedup_key),
  KEY idx_openid_date           (openid, divine_date),
  KEY idx_order                 (order_id),
  KEY idx_status_created        (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============ 3. 订单表 ============
CREATE TABLE IF NOT EXISTS orders (
  id                     BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  out_trade_no           CHAR(32)     NOT NULL UNIQUE,
  openid                 VARCHAR(64)  NOT NULL,
  amount                 INT UNSIGNED NOT NULL,
  description            VARCHAR(64)  NOT NULL DEFAULT '玄机阁·五行推演',
  status                 ENUM('created','paid','closed','refunded') NOT NULL DEFAULT 'created',
  prepay_id              VARCHAR(64)  DEFAULT NULL,
  transaction_id         VARCHAR(64)  DEFAULT NULL,
  paid_at                DATETIME     DEFAULT NULL,
  consumed_divination_id BIGINT UNSIGNED DEFAULT NULL,
  created_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_openid_status  (openid, status),
  KEY idx_consume        (openid, status, consumed_divination_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
