-- Migration 0002: Worker Shifts, Gambling Sessions/Logs & Animal Auction Marketplace

CREATE TABLE IF NOT EXISTS worker_shifts (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  worker_id TEXT NOT NULL CHECK (worker_id IN ('water', 'harvest', 'builders')),
  tier INTEGER NOT NULL DEFAULT 1,
  duration_min INTEGER NOT NULL,
  fee_paid INTEGER NOT NULL DEFAULT 0,
  auto_renew INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'ready', 'collected', 'cancelled')),
  reward_coins INTEGER NOT NULL DEFAULT 0,
  reward_xp INTEGER NOT NULL DEFAULT 0,
  summary_json TEXT NOT NULL DEFAULT '{}',
  collected_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_workers_owner_status ON worker_shifts(owner, status, ends_at);

CREATE TABLE IF NOT EXISTS worker_auto_rules (
  owner TEXT NOT NULL,
  worker_id TEXT NOT NULL CHECK (worker_id IN ('water', 'harvest', 'builders')),
  enabled INTEGER NOT NULL DEFAULT 0,
  default_duration_min INTEGER NOT NULL DEFAULT 120,
  tier INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner, worker_id)
);

CREATE TABLE IF NOT EXISTS gambling_logs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  game TEXT NOT NULL CHECK (game IN ('coinflip', 'dice', 'slots', 'roulette', 'blackjack', 'rps')),
  wager INTEGER NOT NULL CHECK (wager > 0),
  payout INTEGER NOT NULL CHECK (payout >= 0),
  net INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  details_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gamble_owner_time ON gambling_logs(owner, created_at DESC);

CREATE TABLE IF NOT EXISTS gambling_sessions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  discord_id TEXT NOT NULL,
  game TEXT NOT NULL CHECK (game IN ('blackjack', 'rps')),
  wager INTEGER NOT NULL CHECK (wager > 0),
  state_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'settled', 'expired')),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gamble_sessions_expiry ON gambling_sessions(status, expires_at);

CREATE TABLE IF NOT EXISTS auctions (
  id TEXT PRIMARY KEY,
  species TEXT NOT NULL,
  animal_name TEXT NOT NULL,
  variant INTEGER NOT NULL DEFAULT 0,
  age_days REAL NOT NULL DEFAULT 5.0,
  stats_json TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  starting_bid INTEGER NOT NULL CHECK (starting_bid > 0),
  min_increment INTEGER NOT NULL CHECK (min_increment >= 1),
  high_bid INTEGER NOT NULL DEFAULT 0,
  high_bidder_owner TEXT,
  high_bidder_discord_id TEXT,
  bid_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'settling', 'settled', 'cancelled')),
  channel_id TEXT,
  message_id TEXT,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  settled_at INTEGER,
  delivery_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auctions_status_times ON auctions(status, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS auction_bids (
  id TEXT PRIMARY KEY,
  auction_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  discord_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  refunded INTEGER NOT NULL DEFAULT 0,
  refund_tx_id TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (auction_id) REFERENCES auctions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_bids_auction_amount ON auction_bids(auction_id, amount DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bids_owner ON auction_bids(owner, created_at DESC);
