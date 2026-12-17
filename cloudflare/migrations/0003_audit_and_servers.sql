-- Migration 0003: Audit Setup, Server Tracking (known_guilds), Status Panel & Extended Outbox Categories

CREATE TABLE IF NOT EXISTS known_guilds (
  guild_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Unknown Server',
  icon_hash TEXT,
  member_count INTEGER,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_known_guilds_status ON known_guilds(status, last_seen_at DESC);

-- Rebuild discord_log_outbox cleanly to expand allowed categories ('servers', 'commands') without data loss
CREATE TABLE IF NOT EXISTS discord_log_outbox_new (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (
    category IN (
      'registrations',
      'sessions',
      'milestones',
      'economy',
      'accounts',
      'auctions',
      'errors',
      'admin',
      'servers',
      'commands'
    )
  ),
  dedupe_key TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO discord_log_outbox_new (
  id, category, dedupe_key, payload_json, attempts, next_attempt_at, sent_at, last_error, created_at
)
SELECT id, category, dedupe_key, payload_json, attempts, next_attempt_at, sent_at, last_error, created_at
FROM discord_log_outbox;

DROP TABLE discord_log_outbox;
ALTER TABLE discord_log_outbox_new RENAME TO discord_log_outbox;
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON discord_log_outbox(sent_at, next_attempt_at, created_at);

INSERT OR IGNORE INTO bot_config (key, value_json, updated_by, updated_at) VALUES
  ('status_panel', '{"guildId":null,"channelId":null,"messageId":null,"lastUpdatedAt":0,"lastDiscordPingMs":null,"lastDbPingMs":null}', 'system', 0);

UPDATE bot_config
SET value_json = json_set(
  value_json,
  '$.servers', COALESCE(json_extract(value_json, '$.servers'), null),
  '$.commands', COALESCE(json_extract(value_json, '$.commands'), null)
)
WHERE key = 'channels';
