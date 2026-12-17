-- Rollback Migration 0002 (drops bot marketplace, gambling, and worker shift tables)
DROP TABLE IF EXISTS auction_bids;
DROP TABLE IF EXISTS auctions;
DROP TABLE IF EXISTS gambling_sessions;
DROP TABLE IF EXISTS gambling_logs;
DROP TABLE IF EXISTS worker_auto_rules;
DROP TABLE IF EXISTS worker_shifts;
