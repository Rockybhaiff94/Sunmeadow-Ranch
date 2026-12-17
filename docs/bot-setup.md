# Sunmeadow Ranch Bot — Installation & Deployment Guide

This guide covers configuring, testing, and deploying **Sunmeadow Ranch Bot** (`sunmeadow-bot`) alongside the upgraded game backend (`sunmeadow-ranch`) on Cloudflare Workers and Cloudflare D1.

> **Safety reminder:** Never apply migrations or deploy straight to production D1 (`bd917068-7c91-4fa9-ba43-8eb75c015c56`) until you have tested against a separate staging D1 database and taken a backup export.

---

## 1. Prerequisites

- **Node.js 22+** (tested on Node `26.8.1`) and **npm**
- A **Cloudflare account** (`npx wrangler login` locally or API token in CI)
- A **Discord Application** in the Discord Developer Portal (`APPLICATION_ID = 1581619500502220974` by default in `bot/wrangler.jsonc`) with:
  - Bot user created (`Bot` tab → copy `Token`)
  - **Public Key** (`General Information` → Ed25519 hex public key)
  - Bot invite URL with scopes `bot` + `applications.commands` and text permissions (`Send Messages`, `Embed Links` / Components V2, `Read Message History`, `View Channels`)

Install project dependencies:

```bash
npm install
```

---

## 2. Environment Variable Templates (No Secrets Committed)

Copy the example templates locally when running local Wrangler dev servers or registering slash commands:

- Game Worker (`sunmeadow-ranch`): copy `.dev.vars.example` → `.dev.vars`
- Discord Bot Worker (`sunmeadow-bot`): copy `bot/.dev.vars.example` → `bot/.dev.vars`

Required secrets for **production / staging** (push with Wrangler, never commit to Git):

```bash
# Game Worker (repo root)
npx wrangler secret put DISCORD_CLIENT_SECRET --config wrangler.jsonc

# Discord Bot Worker (bot/)
npx wrangler secret put DISCORD_PUBLIC_KEY --config bot/wrangler.jsonc
npx wrangler secret put DISCORD_BOT_TOKEN --config bot/wrangler.jsonc
npx wrangler secret put DISCORD_BOOTSTRAP_ADMIN_IDS --config bot/wrangler.jsonc
```

Optional non-secret variables live in `bot/wrangler.jsonc` (`DISCORD_APPLICATION_ID`, `BOT_DISPLAY_NAME`, `GAME_PUBLIC_URL`).

---

## 3. Database Backup & Additive Migrations

Three additive migrations live in `cloudflare/migrations/`:

1. `0000_base.sql` — Base `ranches`, `sessions`, and `invites` tables (`CREATE TABLE IF NOT EXISTS`)
2. `0001_bot_core.sql` — Normalized `player_profiles`, `player_wallets`, `transactions`, `ranch_deliveries`, `link_codes`, `activity_sessions`, `activity_presence`, `bot_config`, `bot_admins`, `admin_audit_logs`, `error_logs`, `interaction_nonces`, `rate_limits`, `pending_confirmations`, and `discord_log_outbox`
3. `0002_workers_gambling_auctions.sql` — `worker_shifts`, `worker_auto_rules`, `gambling_logs`, `gambling_sessions`, `auctions`, and `auction_bids`

### Step 3A: Back up existing D1 before migrating

```bash
npx wrangler d1 export sunmeadow-ranch --remote --output=./backup-pre-bot.sql
```

### Step 3B: Test against a separate staging D1 first (Recommended)

```bash
npx wrangler d1 create sunmeadow-ranch-staging
# Execute migrations on staging D1:
npx wrangler d1 execute sunmeadow-ranch-staging --remote --file=cloudflare/migrations/0000_base.sql
npx wrangler d1 execute sunmeadow-ranch-staging --remote --file=cloudflare/migrations/0001_bot_core.sql
npx wrangler d1 execute sunmeadow-ranch-staging --remote --file=cloudflare/migrations/0002_workers_gambling_auctions.sql
```

When verified and ready for production, apply **only** `0001_bot_core.sql` and `0002_workers_gambling_auctions.sql` if `0000_base.sql` already exists (note `0000_base.sql` uses `IF NOT EXISTS`, so all three are safe and idempotent). Existing gzipped saves in `ranches` remain untouched and are lazily indexed into `player_profiles` + `player_wallets` on first sync or bot lookup.

---

## 4. Deploy Cloudflare Workers (Order Matters for Service Bindings)

Because `sunmeadow-bot` binds `RANCH_SYNC` (`RanchSyncService` on `sunmeadow-ranch`) and `sunmeadow-ranch` binds `BOT_SERVICE` (`BotOutboxService` on `sunmeadow-bot`):

1. Deploy `sunmeadow-bot` first (or deploy without failing initial handshake) **or** deploy `sunmeadow-ranch` first, then `sunmeadow-bot`, then re-run `sunmeadow-ranch` once if first-ever cross-binding creation requires both workers present:

```bash
# Deploy Discord Bot Worker
npx wrangler deploy --config bot/wrangler.jsonc

# Deploy Game Backend Worker
npx wrangler deploy --config wrangler.jsonc
```

2. Verify health endpoints:
   - `GET https://<your-bot-worker>.workers.dev/health` → returns `{ "ok": true, "bot": "Sunmeadow Ranch Bot" }`

---

## 5. Connect Discord Portal & Register Slash Commands

1. Copy your deployed `sunmeadow-bot` Worker URL (for example `https://sunmeadow-bot.<subdomain>.workers.dev/interactions`).
2. In **Discord Developer Portal → General Information → Interactions Endpoint URL**, paste that `/interactions` URL and click **Save Changes**. Discord sends a signed `PING` (`type: 1`) which the Worker verifies with Ed25519 and acknowledges with `{ "type": 1 }`.
3. Register the 11 slash commands:

```bash
# Fast test registration inside a single development guild (if DISCORD_GUILD_ID is set)
npm run bot:register -- --guild YOUR_TEST_GUILD_ID

# Global command registration (propagates across all guilds)
npm run bot:register
```

Preview commands without calling Discord API:

```bash
npm run bot:register -- --dry-run
```

---

## 6. Verification & Automated Test Commands

Run TypeScript checks, Vite frontend build, existing Activity tests, and all bot suites locally against the real SQLite D1 harness:

```bash
npm run lint
npm run cf:check
npm run bot:check
npm run build
npm run bot:test
node --test activity-server.test.mjs activity-startup.test.mjs
```

---

## 7. Cloudflare Pricing & Free Tier vs Paid Limits

| Resource | Cloudflare Workers Free Tier | Bot Architecture Usage | Plan Fit |
|----------|----------------------------|------------------------|----------|
| **Worker Requests** | 100,000 req/day across account | Bot slash commands + buttons + game session heartbeats (~1/60s active user) | Fits **Free** for small/medium communities; **Workers Paid ($5/mo)** adds 10M req/mo |
| **Worker CPU Time** | 10 ms CPU/invocation (30 s on Paid) | Queries only indexed SQL tables in Cron (`no gzip` in Cron); heavy gzip stays per-save request | Fits **Free** cleanly; **Paid** recommended for high auction settle bursts |
| **D1 Reads / Writes / Storage** | 5M rows read/day, 100k rows written/day, 5 GB storage | Heartbeats (`1 write/60s` per active player) + ledger rows + outbox queue | ~1,600 player-hours/day fits under 100k D1 writes on **Free**; high concurrency scales cleanly on **Paid** |
| **Cron Triggers** | Up to 5 triggers on Free | 1 cron (`* * * * *`) handling timeout sweeps, worker auto-renew, due auctions, and log flush | Included in **Free** |
| **Service Bindings** | Zero extra network hops | Internal RPC (`RanchSyncService`, `BotOutboxService`) without public exposure | Included in **Free** |

For production launches with **>100 concurrent active ranchers** or heavy auction traffic, upgrading to **Cloudflare Workers Paid ($5/month)** is recommended for the 30s CPU ceiling and higher D1 write allowance.
