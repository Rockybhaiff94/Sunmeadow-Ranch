import type { D1Like } from '../../../cloudflare/d1Types';
import { randomHex } from '../../../cloudflare/ranchSync';
import type { DiscordApiClient } from '../discordApi';
import { createPendingConfirmation, consumePendingConfirmation, sanitizeText } from '../security';
import type {
  AuctionRow,
  ChannelConfig,
  FeatureConfig,
  GamblingConfig,
  GamblingGameId,
  LogCategory,
  PlayerProfileRow,
  PlayerWalletRow,
  TransactionRow,
} from '../types';
import { flushLogOutbox, getActivityStats, sweepInactiveSessions } from './activityLogger';
import { cancelAuctionAndRefund, listAuctions, settleDueAuctions } from './auctions';
import {
  enqueueLogOutbox,
  getChannelsConfig,
  getFeatureConfig,
  getGamblingConfig,
  updateConfigKey,
} from './config';
import { applyWalletMutation, loadPlayerBundle } from './economy';

export interface AdminSnapshot {
  features: FeatureConfig;
  channels: ChannelConfig;
  gambling: GamblingConfig;
  stats: Awaited<ReturnType<typeof getActivityStats>>;
  economy: {
    totalCoins: number;
    totalEscrow: number;
    totalEarned: number;
    totalSpent: number;
    outboxPending: number;
  };
  activeSessions: Array<{
    session_id: string;
    owner: string;
    discord_id: string | null;
    source: string;
    started_at: number;
    last_heartbeat_at: number;
    username: string | null;
  }>;
  recentTx: TransactionRow[];
  auctions: AuctionRow[];
  auditLogs: Array<{
    id: string;
    admin_discord_id: string;
    action: string;
    target_owner: string | null;
    details_json: string;
    created_at: number;
  }>;
}

export async function recordAdminAudit(
  db: D1Like,
  opts: {
    adminDiscordId: string;
    action: string;
    targetOwner?: string | null;
    details: Record<string, unknown>;
    confirmed?: boolean;
    nowMs?: number;
  }
): Promise<void> {
  const now = opts.nowMs ?? Date.now();
  const id = randomHex(12);
  await db
    .prepare(
      `INSERT INTO admin_audit_logs (
         id, admin_discord_id, action, target_owner, details_json, confirmed, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      opts.adminDiscordId,
      opts.action,
      opts.targetOwner ?? null,
      JSON.stringify(opts.details),
      opts.confirmed === false ? 0 : 1,
      now
    )
    .run();

  await enqueueLogOutbox(db, {
    category: 'admin',
    dedupeKey: `admin_audit:${id}`,
    payload: {
      kind: 'admin_audit',
      adminDiscordId: opts.adminDiscordId,
      discordId: opts.adminDiscordId,
      action: opts.action,
      targetOwner: opts.targetOwner ?? null,
      summary: sanitizeText(JSON.stringify(opts.details), 220),
      timestamp: now,
    },
    nowMs: now,
  });
}

export async function getAdminSnapshot(db: D1Like, nowMs = Date.now()): Promise<AdminSnapshot> {
  const [
    features,
    channels,
    gambling,
    stats,
    econRow,
    outboxRow,
    sessRes,
    txRes,
    auctions,
    auditRes,
  ] = await Promise.all([
    getFeatureConfig(db),
    getChannelsConfig(db),
    getGamblingConfig(db),
    getActivityStats(db, nowMs),
    db
      .prepare(
        `SELECT COALESCE(SUM(coins), 0) AS total_coins,
                COALESCE(SUM(escrow_coins), 0) AS total_escrow,
                COALESCE(SUM(total_earned), 0) AS total_earned,
                COALESCE(SUM(total_spent), 0) AS total_spent
         FROM player_wallets`
      )
      .first<{ total_coins: number; total_escrow: number; total_earned: number; total_spent: number }>(),
    db
      .prepare('SELECT COUNT(*) AS cnt FROM discord_log_outbox WHERE sent_at IS NULL')
      .first<{ cnt: number }>(),
    db
      .prepare(
        `SELECT s.session_id, s.owner, s.discord_id, s.source, s.started_at, s.last_heartbeat_at, p.username
         FROM activity_sessions s
         LEFT JOIN player_profiles p ON p.owner = s.owner
         WHERE s.ended_at IS NULL
         ORDER BY s.last_heartbeat_at DESC
         LIMIT 12`
      )
      .all<{
        session_id: string;
        owner: string;
        discord_id: string | null;
        source: string;
        started_at: number;
        last_heartbeat_at: number;
        username: string | null;
      }>(),
    db.prepare('SELECT * FROM transactions ORDER BY created_at DESC LIMIT 10').all<TransactionRow>(),
    listAuctions(db, 'active', nowMs, 10),
    db
      .prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 10')
      .all<{
        id: string;
        admin_discord_id: string;
        action: string;
        target_owner: string | null;
        details_json: string;
        created_at: number;
      }>(),
  ]);

  return {
    features,
    channels,
    gambling,
    stats,
    economy: {
      totalCoins: Number(econRow?.total_coins ?? 0),
      totalEscrow: Number(econRow?.total_escrow ?? 0),
      totalEarned: Number(econRow?.total_earned ?? 0),
      totalSpent: Number(econRow?.total_spent ?? 0),
      outboxPending: Number(outboxRow?.cnt ?? 0),
    },
    activeSessions: sessRes.results ?? [],
    recentTx: txRes.results ?? [],
    auctions,
    auditLogs: auditRes.results ?? [],
  };
}

export async function searchPlayerForAdmin(
  db: D1Like,
  queryRaw: string
): Promise<Array<{ profile: PlayerProfileRow; wallet: PlayerWalletRow }>> {
  const q = sanitizeText(queryRaw, 64);
  if (!q) return [];
  const rows = await db
    .prepare(
      `SELECT owner FROM player_profiles
       WHERE owner = ? OR discord_id = ? OR LOWER(username) LIKE LOWER(?) OR LOWER(COALESCE(global_name, '')) LIKE LOWER(?)
       ORDER BY last_active_at DESC LIMIT 5`
    )
    .bind(q, q, `%${q}%`, `%${q}%`)
    .all<{ owner: string }>();

  const out: Array<{ profile: PlayerProfileRow; wallet: PlayerWalletRow }> = [];
  for (const r of rows.results ?? []) {
    const bundle = await loadPlayerBundle(db, r.owner);
    if (bundle) out.push(bundle);
  }
  return out;
}

export async function toggleFeatureFlag(
  db: D1Like,
  key: keyof Omit<FeatureConfig, 'maintenanceReason' | 'maintenance'>,
  adminDiscordId: string,
  nowMs = Date.now()
): Promise<FeatureConfig> {
  const current = await getFeatureConfig(db);
  const next: FeatureConfig = { ...current, [key]: !current[key] };
  await updateConfigKey(db, 'features', next, adminDiscordId, nowMs);
  await recordAdminAudit(db, {
    adminDiscordId,
    action: `toggle_feature:${key}`,
    details: { enabled: next[key] },
    nowMs,
  });
  return next;
}

export async function toggleGamblingGame(
  db: D1Like,
  game: GamblingGameId,
  adminDiscordId: string,
  nowMs = Date.now()
): Promise<GamblingConfig> {
  const current = await getGamblingConfig(db);
  const next: GamblingConfig = {
    ...current,
    enabledGames: {
      ...current.enabledGames,
      [game]: !current.enabledGames[game],
    },
  };
  await updateConfigKey(db, 'gambling', next, adminDiscordId, nowMs);
  await recordAdminAudit(db, {
    adminDiscordId,
    action: `toggle_game:${game}`,
    details: { enabled: next.enabledGames[game] },
    nowMs,
  });
  return next;
}

export async function updateGamblingLimits(
  db: D1Like,
  opts: {
    minBet: number;
    maxBet: number;
    cooldownSec: number;
    dailyPlayCap: number;
    adminDiscordId: string;
    nowMs?: number;
  }
): Promise<GamblingConfig> {
  const now = opts.nowMs ?? Date.now();
  const current = await getGamblingConfig(db);
  const minBet = Math.max(1, Math.min(10000, Math.round(opts.minBet)));
  const maxBet = Math.max(minBet, Math.min(500000, Math.round(opts.maxBet)));
  const cooldownSec = Math.max(0, Math.min(3600, Math.round(opts.cooldownSec)));
  const dailyPlayCap = Math.max(1, Math.min(10000, Math.round(opts.dailyPlayCap)));
  const next: GamblingConfig = {
    ...current,
    minBet,
    maxBet,
    cooldownSec,
    dailyPlayCap,
  };
  await updateConfigKey(db, 'gambling', next, opts.adminDiscordId, now);
  await recordAdminAudit(db, {
    adminDiscordId: opts.adminDiscordId,
    action: 'update_gambling_limits',
    details: { minBet, maxBet, cooldownSec, dailyPlayCap },
    nowMs: now,
  });
  return next;
}

export async function setLogChannelForCategory(
  db: D1Like,
  category: LogCategory,
  channelId: string | null,
  adminDiscordId: string,
  nowMs = Date.now()
): Promise<ChannelConfig> {
  const current = await getChannelsConfig(db);
  const next: ChannelConfig = { ...current, [category]: channelId };
  await updateConfigKey(db, 'channels', next, adminDiscordId, nowMs);
  await recordAdminAudit(db, {
    adminDiscordId,
    action: `set_log_channel:${category}`,
    details: { channelId },
    nowMs,
  });
  return next;
}

// --- Explicit Confirmation Required Destructive / Sensitive Operations ---

export async function requestSensitiveConfirmation(
  db: D1Like,
  adminDiscordId: string,
  action: 'maintenance_toggle' | 'adjust_coins' | 'cancel_auction' | 'purge_sessions',
  payload: Record<string, unknown>,
  nowMs = Date.now()
): Promise<string> {
  return createPendingConfirmation(db, adminDiscordId, action, payload, nowMs);
}

export async function executeConfirmedAdminAction(
  db: D1Like,
  api: DiscordApiClient | null,
  opts: {
    token: string;
    adminDiscordId: string;
    action: 'maintenance_toggle' | 'adjust_coins' | 'cancel_auction' | 'purge_sessions';
    nowMs?: number;
  }
): Promise<{ ok: true; summary: string } | { ok: false; message: string }> {
  const now = opts.nowMs ?? Date.now();
  const payload = await consumePendingConfirmation(db, opts.token, opts.adminDiscordId, opts.action, now);
  if (!payload) {
    return {
      ok: false,
      message: 'Confirmation token expired or does not belong to you. Start the action again.',
    };
  }

  if (opts.action === 'maintenance_toggle') {
    const cur = await getFeatureConfig(db);
    const nextEnabled = typeof payload.enable === 'boolean' ? payload.enable : !cur.maintenance;
    const reason =
      typeof payload.reason === 'string' && payload.reason.trim()
        ? sanitizeText(payload.reason, 180)
        : cur.maintenanceReason;
    const next: FeatureConfig = { ...cur, maintenance: nextEnabled, maintenanceReason: reason };
    await updateConfigKey(db, 'features', next, opts.adminDiscordId, now);
    await recordAdminAudit(db, {
      adminDiscordId: opts.adminDiscordId,
      action: 'maintenance_toggle',
      details: { enabled: nextEnabled, reason },
      confirmed: true,
      nowMs: now,
    });
    return {
      ok: true,
      summary: `Maintenance Mode is now **${nextEnabled ? 'ENABLED' : 'DISABLED'}**.`,
    };
  }

  if (opts.action === 'adjust_coins') {
    const targetOwner = String(payload.targetOwner ?? '');
    const delta = Math.trunc(Number(payload.delta ?? 0));
    const reason = sanitizeText(payload.reason ?? 'Admin balance adjustment', 120);
    if (!targetOwner || delta === 0) {
      return { ok: false, message: 'Invalid player or zero delta.' };
    }
    const mut = await applyWalletMutation(db, {
      owner: targetOwner,
      type: delta > 0 ? 'admin_grant' : 'admin_deduct',
      deltaCoins: delta,
      source: 'admin_panel',
      refId: opts.adminDiscordId,
      idempotencyKey: `admin_adj:${opts.token}`,
      meta: { reason, adminDiscordId: opts.adminDiscordId },
      nowMs: now,
    });
    if (!mut.ok) {
      return {
        ok: false,
        message: mut.reason === 'insufficient_funds' ? 'Target wallet would drop below 0.' : `Adjustment failed: ${mut.reason}`,
      };
    }
    await recordAdminAudit(db, {
      adminDiscordId: opts.adminDiscordId,
      action: 'adjust_coins',
      targetOwner,
      details: { delta, afterCoins: mut.afterCoins, reason },
      confirmed: true,
      nowMs: now,
    });
    return {
      ok: true,
      summary: `Adjusted \`${targetOwner}\` by **${delta >= 0 ? '+' : ''}${delta}** coins → Balance: **$${mut.afterCoins.toLocaleString()}**.`,
    };
  }

  if (opts.action === 'cancel_auction') {
    const auctionId = String(payload.auctionId ?? '');
    const res = await cancelAuctionAndRefund(db, auctionId, opts.adminDiscordId, now);
    if (!res.ok) return res;
    await recordAdminAudit(db, {
      adminDiscordId: opts.adminDiscordId,
      action: 'cancel_auction',
      targetOwner: res.refundedOwner,
      details: { auctionId, refundedAmount: res.refundedAmount },
      confirmed: true,
      nowMs: now,
    });
    return {
      ok: true,
      summary: `Cancelled auction \`${auctionId}\` and refunded **$${res.refundedAmount.toLocaleString()}** escrow.`,
    };
  }

  // purge_sessions: force sweep stale > 60s inactive sessions + flush outbox + settle due auctions
  const [swept, settled, flushed] = await Promise.all([
    sweepInactiveSessions(db, now, 60_000),
    settleDueAuctions(db, api, now),
    flushLogOutbox(db, api, now, 25),
  ]);
  await recordAdminAudit(db, {
    adminDiscordId: opts.adminDiscordId,
    action: 'purge_sessions_and_sync',
    details: { swept, settled, flushed },
    confirmed: true,
    nowMs: now,
  });
  return {
    ok: true,
    summary: `Closed ${swept.closedCount} stale sessions, settled ${settled.settledCount} due auctions, flushed ${flushed.sent} log messages.`,
  };
}
