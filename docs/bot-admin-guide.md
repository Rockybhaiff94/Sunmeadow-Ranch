# Sunmeadow Ranch Bot — Administrator Guide

All administration features live inside Discord via `/admin`, rendered natively with **Discord Components V2**. Access requires explicit authorization in `bot_admins`, the `DISCORD_BOOTSTRAP_ADMIN_IDS` secret list, or the Discord server `ADMINISTRATOR` (`0x8`) permission bit inside a guild. All `/admin` responses are ephemeral and every configuration or economy change writes to `admin_audit_logs` and the `admin` log channel.

---

## 1. Dashboard Sections

Invoke `/admin` and use the top **Select Admin Panel Section** menu to switch between the 7 tabs:

1. **Overview & Toggles**
   - Displays live active players, DAU, MAU, total registered players, total coin circulation + auction escrow, live auction count, outbox queue depth, and backend error count.
   - Quick module toggle buttons:
     - `Daily` (`/daily` check-ins)
     - `Workers` (`/workers` shift dispatch)
     - `Auctions` (`/auction` marketplace)
     - `Games` (`/games` mini-games Fairground)
     - `Logs` (`discord_log_outbox` dispatch)
   - Sensitive action buttons (`Enable/Disable Maintenance`, `Run Cron Sync & Sweep Now`) require a **two-step confirmation prompt** with a single-use token.

2. **Players & Sessions**
   - Lists currently active game sessions (`ended_at IS NULL`) with heartbeat timestamps and source (`discord` or `web`).
   - **Search Player** button opens a modal accepting a Discord User ID, canonical owner (`discord:<id>` / `web:<id>`), or username substring.
   - **Adjust Player Coins** button opens a modal prompting for Target ID, signed integer delta (`+500` or `-200`), and Audit Reason, then displays an explicit **Confirm & Execute** prompt before touching any wallet.

3. **Economy & Ledger**
   - Displays global circulating coins, total escrow locked in live auctions, lifetime earned/spent totals, and the 10 most recent `transactions` rows across all players.

4. **Auction Manager**
   - Lists live and scheduled animal auctions with current high bids and `<t:UNIX:R>` deadlines.
   - **Launch New Auction** modal accepts:
     - `species`: `chicken`, `sheep`, `pig`, `cow`, `horse`, `duck`, `goat`, or `dog`
     - `animal_name`: optional custom name (defaults to species catalog names)
     - `starting_bid`: positive integer starting bid
     - `duration_min`: auction duration in minutes (`1..10080`)
     - `description`: optional lot flavor text
   - **Settle Expired Now** manually triggers atomic auction settlement and winner delivery queuing.
   - **Select auction to cancel & refund** prompts for confirmation before cancelling a lot and atomically returning any locked high bid from escrow to the bidder's wallet.

5. **Gambling Settings**
   - Master Entertainment toggle + 6 individual per-game buttons (`coinflip`, `dice`, `slots`, `roulette`, `blackjack`, `rps`).
   - **Edit Limits & Cooldown** modal updates server-wide `minBet`, `maxBet`, per-round `cooldownSec`, and `dailyPlayCap` immediately.

6. **Logging Channels**
   - Select any of the 8 independent log categories and bind a Discord text/announcement channel via the native Components V2 **Channel Select** dropdown (`ChannelSelect`, type `8`):
     - `registrations`: First-time registrations
     - `sessions`: Session starts (new vs returning) and ends (explicit, replaced, or inactivity timeout `>150s`)
     - `milestones`: Level-ups and game milestones
     - `economy`: Daily claims, worker dispatches, and large mini-game swings
     - `accounts`: Username/avatar changes and web-to-Discord `/link` account merges
     - `auctions`: New lots, bids, settlements, and admin cancellations
     - `errors`: Unhandled Worker exceptions and cron failures
     - `admin`: Audited administrator configuration and wallet actions
   - Click `Clear <category>` to unbind a channel (events continue saving safely in D1 metrics without posting to Discord).

7. **Errors & Audit Log**
   - Shows recent `error_logs` entries and `admin_audit_logs` records, plus a manual **Flush Log Outbox** trigger.

---

## 2. Managing Additional Bot Admins

Bootstrap superadmins are configured via `DISCORD_BOOTSTRAP_ADMIN_IDS` (comma-separated Discord User IDs). You can also grant scoped bot access inside D1 using Wrangler:

```bash
npx wrangler d1 execute sunmeadow-ranch --remote --command \
  "INSERT OR REPLACE INTO bot_admins (discord_id, role_label, added_by, added_at) VALUES ('DISCORD_USER_ID', 'Moderator', 'owner', strftime('%s','now')*1000);"
```

Remove access cleanly:

```bash
npx wrangler d1 execute sunmeadow-ranch --remote --command \
  "DELETE FROM bot_admins WHERE discord_id = 'DISCORD_USER_ID';"
```
