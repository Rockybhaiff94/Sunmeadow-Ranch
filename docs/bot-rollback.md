# Sunmeadow Ranch Bot — Rollback & Incident Recovery Guide

All database changes introduced for **Sunmeadow Ranch Bot** are **purely additive** over the original `ranches`, `sessions`, and `invites` tables. Legacy browser and Discord Activity saves are never removed or reformatted destructively.

---

## 1. Emergency Soft Shutdown (Zero Data Loss)

If you need to pause bot interactions or game sessions without rolling back code or schemas:

1. Run `/admin` → **Overview & Toggles** → **Enable Maintenance** (confirm prompt).
   - Or toggle via D1 CLI immediately:
   ```bash
   npx wrangler d1 execute sunmeadow-ranch --remote --command \
     "UPDATE bot_config SET value_json = json_set(value_json, '$.maintenance', json('true')) WHERE key = 'features';"
   ```
2. Players receive a clear maintenance notice; wallets, open auctions, and active worker shifts remain preserved safely.

---

## 2. Worker Code Rollback

To restore the previous Cloudflare Worker deployment cleanly without touching D1:

```bash
# List recent Worker versions
npx wrangler deployments list --config bot/wrangler.jsonc
npx wrangler deployments list --config wrangler.jsonc

# Roll back bot Worker
npx wrangler rollback --config bot/wrangler.jsonc

# Roll back game Worker if needed
npx wrangler rollback --config wrangler.jsonc
```

If deploying back to a pre-bot version of `sunmeadow-ranch`, point `wrangler.jsonc` back to the prior bundle revision via `wrangler rollback` (also restore `Interactions Endpoint URL` or clear it in the Discord Developer Portal if retiring the bot entirely).

---

## 3. Database Schema Rollback

> **Always export a full D1 backup before running destructive `DROP TABLE` scripts!**

1. Export a snapshot first:

```bash
npx wrangler d1 export sunmeadow-ranch --remote --output=./backup-before-rollback.sql
```

2. Verify no active auctions still hold player escrow (or cancel/refund open lots inside `/admin` before dropping tables so coin totals stay reconciled inside `ranches.data`).

3. Execute the reverse-ordered rollback scripts (`0002_down.sql`, then `0001_down.sql`):

```bash
npx wrangler d1 execute sunmeadow-ranch --remote --file=cloudflare/migrations/rollback/0002_down.sql
npx wrangler d1 execute sunmeadow-ranch --remote --file=cloudflare/migrations/rollback/0001_down.sql
```

Both rollback scripts drop **only** bot tables (`worker_shifts`, `worker_auto_rules`, `gambling_*`, `auction*`, `player_profiles`, `player_wallets`, `transactions`, `ranch_deliveries`, `activity_*`, `bot_*`, etc.) while leaving the original `ranches`, `sessions`, and `invites` tables completely intact.
