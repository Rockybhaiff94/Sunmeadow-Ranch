-- Rollback 0003: Remove server tracking & status panel config, restore original outbox CHECK constraint

DROP TABLE IF EXISTS known_guilds;
DELETE FROM bot_config WHERE key = 'status_panel';

CREATE TABLE IF NOT EXISTS discord_log_outbox_old (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (
    category IN ('registrations', 'sessions', 'milestones', 'economy', 'accounts', 'auctions', 'errors', 'admin')
  ),
  dedupe_key TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO discord_log_outbox_old (
  id, category, dedupe_key, payload_json, attempts, next_attempt_at, sent_at, last_error, created_at
)
SELECT id, category, dedupe_key, payload_json, attempts, next_attempt_at, sent_at, last_error, created_at
FROM discord_log_outbox
WHERE category IN ('registrations', 'sessions', 'milestones', 'economy', 'accounts', 'auctions', 'errors', 'admin');

DROP TABLE discord_log_outbox;
ALTER TABLE discord_log_outbox_old RENAME TO discord_log_outbox;
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON discord_log_outbox(sent_at, next_attempt_at, created_at);
