-- Base Sunmeadow Ranch D1 schema (matches cloudflare/schema.sql, idempotent)
CREATE TABLE IF NOT EXISTS ranches (
  owner TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  data BLOB NOT NULL,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);

CREATE TABLE IF NOT EXISTS invites (
  owner TEXT PRIMARY KEY,
  digest TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS invite_expiry ON invites(expires);
