-- Rollback Migration 0001 (drops bot core tables while leaving base ranches/sessions/invites intact)
DROP TABLE IF EXISTS discord_log_outbox;
DROP TABLE IF EXISTS pending_confirmations;
DROP TABLE IF EXISTS rate_limits;
DROP TABLE IF EXISTS interaction_nonces;
DROP TABLE IF EXISTS error_logs;
DROP TABLE IF EXISTS admin_audit_logs;
DROP TABLE IF EXISTS bot_admins;
DROP TABLE IF EXISTS bot_config;
DROP TABLE IF EXISTS activity_presence;
DROP TABLE IF EXISTS activity_sessions;
DROP TABLE IF EXISTS link_codes;
DROP TABLE IF EXISTS ranch_deliveries;
DROP TABLE IF EXISTS transactions;
DROP TABLE IF EXISTS player_wallets;
DROP TABLE IF EXISTS player_profiles;
