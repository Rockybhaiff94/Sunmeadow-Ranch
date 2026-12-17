-- Migration 0001: Bot Core, Normalized Profiles/Wallets, Ledger, Sessions & Logging, Config, Security
-- Safe additive migration over 0000_base.sql

CREATE TABLE IF NOT EXISTS player_profiles (
  owner TEXT PRIMARY KEY,
  discord_id TEXT UNIQUE,
  web_owner TEXT UNIQUE,
  username TEXT NOT NULL DEFAULT 'Rancher',
  global_name TEXT,
  avatar_hash TEXT,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  farm_jobs_json TEXT NOT NULL DEFAULT '[]',
  animal_count INTEGER NOT NULL DEFAULT 0,
  plot_count INTEGER NOT NULL DEFAULT 0,
  unlocked_zones_json TEXT NOT NULL DEFAULT '["starter"]',
  inventory_summary_json TEXT NOT NULL DEFAULT '{}',
  animals_summary_json TEXT NOT NULL DEFAULT '[]',
  shelters_summary_json TEXT NOT NULL DEFAULT '{}',
  milestones_json TEXT NOT NULL DEFAULT '[]',
  has_ranch INTEGER NOT NULL DEFAULT 0,
  first_seen_at INTEGER NOT NULL,
  last_active_at INTEGER NOT NULL,
  last_save_updated INTEGER NOT NULL DEFAULT 0,
  total_play_seconds INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_profiles_discord ON player_profiles(discord_id);
CREATE INDEX IF NOT EXISTS idx_profiles_last_active ON player_profiles(last_active_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_level ON player_profiles(level DESC, xp DESC);

CREATE TABLE IF NOT EXISTS player_wallets (
  owner TEXT PRIMARY KEY,
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  escrow_coins INTEGER NOT NULL DEFAULT 0 CHECK (escrow_coins >= 0),
  starter_granted INTEGER NOT NULL DEFAULT 0,
  wallet_seq INTEGER NOT NULL DEFAULT 0,
  last_synced_client_coins INTEGER NOT NULL DEFAULT 0,
  total_earned INTEGER NOT NULL DEFAULT 0,
  total_spent INTEGER NOT NULL DEFAULT 0,
  daily_streak INTEGER NOT NULL DEFAULT 0,
  last_daily_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (owner) REFERENCES player_profiles(owner) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wallets_coins ON player_wallets(coins DESC);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  type TEXT NOT NULL,
  delta INTEGER NOT NULL,
  before_coins INTEGER NOT NULL,
  after_coins INTEGER NOT NULL,
  before_escrow INTEGER NOT NULL DEFAULT 0,
  after_escrow INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  ref_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  meta_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_owner_time ON transactions(owner, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_type_time ON transactions(type, created_at DESC);

CREATE TABLE IF NOT EXISTS ranch_deliveries (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('animal', 'item', 'farm_job', 'coins')),
  payload_json TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'cancelled')),
  created_at INTEGER NOT NULL,
  delivered_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_deliveries_pending ON ranch_deliveries(owner, status, created_at ASC);

CREATE TABLE IF NOT EXISTS link_codes (
  code_digest TEXT PRIMARY KEY,
  web_owner TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_by_discord_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_link_codes_expiry ON link_codes(expires_at);

CREATE TABLE IF NOT EXISTS activity_sessions (
  session_id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  discord_id TEXT,
  source TEXT NOT NULL CHECK (source IN ('discord', 'web')),
  started_at INTEGER NOT NULL,
  last_heartbeat_at INTEGER NOT NULL,
  ended_at INTEGER,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  close_reason TEXT CHECK (close_reason IN ('explicit', 'timeout', 'replaced')),
  open_logged INTEGER NOT NULL DEFAULT 0,
  close_logged INTEGER NOT NULL DEFAULT 0,
  client_version TEXT
);
CREATE INDEX IF NOT EXISTS idx_activity_active ON activity_sessions(ended_at, last_heartbeat_at);
CREATE INDEX IF NOT EXISTS idx_activity_owner ON activity_sessions(owner, started_at DESC);

CREATE TABLE IF NOT EXISTS activity_presence (
  period_type TEXT NOT NULL CHECK (period_type IN ('day', 'month')),
  period_key TEXT NOT NULL,
  owner TEXT NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (period_type, period_key, owner)
);
CREATE INDEX IF NOT EXISTS idx_presence_period ON activity_presence(period_type, period_key);

CREATE TABLE IF NOT EXISTS bot_config (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO bot_config (key, value_json, updated_by, updated_at) VALUES
  ('channels', '{"registrations":null,"sessions":null,"milestones":null,"economy":null,"accounts":null,"auctions":null,"errors":null,"admin":null}', 'system', 0),
  ('features', '{"maintenance":false,"maintenanceReason":"Scheduled ranch maintenance is in progress.","economyDaily":true,"workers":true,"auctions":true,"gambling":true,"activityLogs":true}', 'system', 0),
  ('gambling', '{"enabledGames":{"coinflip":true,"dice":true,"slots":true,"roulette":true,"blackjack":true,"rps":true},"minBet":5,"maxBet":2500,"cooldownSec":8,"dailyPlayCap":200}', 'system', 0);

CREATE TABLE IF NOT EXISTS bot_admins (
  discord_id TEXT PRIMARY KEY,
  role_label TEXT NOT NULL DEFAULT 'Admin',
  added_by TEXT NOT NULL,
  added_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin_discord_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_owner TEXT,
  details_json TEXT NOT NULL,
  confirmed INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_time ON admin_audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS error_logs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  code TEXT NOT NULL,
  message TEXT NOT NULL,
  context_json TEXT,
  notified INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_error_time ON error_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS interaction_nonces (
  interaction_id TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_nonces_expiry ON interaction_nonces(expires_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_expiry ON rate_limits(expires_at);

CREATE TABLE IF NOT EXISTS pending_confirmations (
  token TEXT PRIMARY KEY,
  admin_discord_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS discord_log_outbox (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('registrations', 'sessions', 'milestones', 'economy', 'accounts', 'auctions', 'errors', 'admin')),
  dedupe_key TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON discord_log_outbox(sent_at, next_attempt_at, created_at);
