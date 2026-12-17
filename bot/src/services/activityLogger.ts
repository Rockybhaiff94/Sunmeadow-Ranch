import type { D1Like } from '../../../cloudflare/d1Types';
import { utcDayKey, utcMonthKey } from '../../../cloudflare/ranchSync';
import type { DiscordApiClient } from '../discordApi';
import type { OutboxRow } from '../types';
import { buildLogMessagePayload } from '../ui/logsUi';
import { enqueueLogOutbox, getChannelsConfig, getFeatureConfig } from './config';

export const SESSION_INACTIVITY_TIMEOUT_MS = 150_000;

export interface ActivityStatsSummary {
  activePlayers: number;
  dailyActivePlayers: number;
  monthlyActivePlayers: number;
  totalRegisteredPlayers: number;
  recentErrors: Array<{ id: string; source: string; code: string; message: string; created_at: number }>;
}

/**
 * Closes timed-out game sessions (> 150s without heartbeat) atomically and enqueues leave logs once.
 */
export async function sweepInactiveSessions(
  db: D1Like,
  nowMs = Date.now(),
  timeoutMs = SESSION_INACTIVITY_TIMEOUT_MS
): Promise<{ closedCount: number }> {
  const cutoff = nowMs - timeoutMs;
  const staleRes = await db
    .prepare(
      `SELECT s.session_id, s.owner, s.discord_id, s.source, s.started_at, s.last_heartbeat_at,
              p.username, p.avatar_hash
       FROM activity_sessions s
       LEFT JOIN player_profiles p ON p.owner = s.owner
       WHERE s.ended_at IS NULL AND s.last_heartbeat_at < ?
       LIMIT 50`
    )
    .bind(cutoff)
    .all<{
      session_id: string;
      owner: string;
      discord_id: string | null;
      source: string;
      started_at: number;
      last_heartbeat_at: number;
      username: string | null;
      avatar_hash: string | null;
    }>();

  const stale = staleRes.results ?? [];
  let closedCount = 0;

  for (const row of stale) {
    const endAt = row.last_heartbeat_at;
    const durationSec = Math.max(0, Math.round((endAt - row.started_at) / 1000));
    const closeRes = await db
      .prepare(
        `UPDATE activity_sessions SET
           ended_at = ?,
           duration_sec = ?,
           close_reason = 'timeout',
           close_logged = 1
         WHERE session_id = ? AND ended_at IS NULL`
      )
      .bind(endAt, durationSec, row.session_id)
      .run();

    if ((closeRes.meta?.changes ?? 0) === 1) {
      closedCount += 1;
      await db
        .prepare('UPDATE player_profiles SET total_play_seconds = total_play_seconds + ? WHERE owner = ?')
        .bind(durationSec, row.owner)
        .run();

      await enqueueLogOutbox(db, {
        category: 'sessions',
        dedupeKey: `session_end:${row.session_id}`,
        payload: {
          kind: 'session_end',
          sessionId: row.session_id,
          owner: row.owner,
          discordId: row.discord_id,
          username: row.username ?? 'Rancher',
          avatarHash: row.avatar_hash,
          source: row.source,
          durationSec,
          closeReason: 'timeout',
          timestamp: endAt,
        },
        nowMs,
      });
    }
  }

  return { closedCount };
}

export async function getActivityStats(
  db: D1Like,
  nowMs = Date.now(),
  activeWindowMs = SESSION_INACTIVITY_TIMEOUT_MS
): Promise<ActivityStatsSummary> {
  const day = utcDayKey(nowMs);
  const month = utcMonthKey(nowMs);
  const activeCutoff = nowMs - activeWindowMs;

  const [activeRow, dauRow, mauRow, totalRow, errRes] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(DISTINCT owner) AS cnt
         FROM activity_sessions
         WHERE ended_at IS NULL AND last_heartbeat_at >= ?`
      )
      .bind(activeCutoff)
      .first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM activity_presence WHERE period_type = 'day' AND period_key = ?")
      .bind(day)
      .first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM activity_presence WHERE period_type = 'month' AND period_key = ?")
      .bind(month)
      .first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM player_profiles').first<{ cnt: number }>(),
    db
      .prepare('SELECT id, source, code, message, created_at FROM error_logs ORDER BY created_at DESC LIMIT 8')
      .all<{ id: string; source: string; code: string; message: string; created_at: number }>(),
  ]);

  return {
    activePlayers: Number(activeRow?.cnt ?? 0),
    dailyActivePlayers: Number(dauRow?.cnt ?? 0),
    monthlyActivePlayers: Number(mauRow?.cnt ?? 0),
    totalRegisteredPlayers: Number(totalRow?.cnt ?? 0),
    recentErrors: errRes.results ?? [],
  };
}

/**
 * Sends queued Discord activity/error/audit log cards to configured Discord channels.
 */
export async function flushLogOutbox(
  db: D1Like,
  api: DiscordApiClient | null,
  nowMs = Date.now(),
  limit = 20
): Promise<{ sent: number; skipped: number; failed: number }> {
  const [channels, features, pendingRes] = await Promise.all([
    getChannelsConfig(db),
    getFeatureConfig(db),
    db
      .prepare(
        `SELECT * FROM discord_log_outbox
         WHERE sent_at IS NULL AND next_attempt_at <= ?
         ORDER BY created_at ASC LIMIT ?`
      )
      .bind(nowMs, limit)
      .all<OutboxRow>(),
  ]);

  const rows = pendingRes.results ?? [];
  if (rows.length === 0) return { sent: 0, skipped: 0, failed: 0 };

  let snapshot: { activePlayers: number; totalRegistered: number } | undefined;
  if (rows.some((r) => r.category === 'registrations' || r.category === 'sessions')) {
    const stats = await getActivityStats(db, nowMs);
    snapshot = {
      activePlayers: stats.activePlayers,
      totalRegistered: stats.totalRegisteredPlayers,
    };
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    if (!features.activityLogs && row.category !== 'admin' && row.category !== 'errors') {
      await db
        .prepare("UPDATE discord_log_outbox SET sent_at = ?, last_error = 'logging_disabled' WHERE id = ?")
        .bind(nowMs, row.id)
        .run();
      skipped += 1;
      continue;
    }

    const channelId = channels[row.category];
    if (!channelId || !api) {
      await db
        .prepare("UPDATE discord_log_outbox SET sent_at = ?, last_error = 'channel_not_configured' WHERE id = ?")
        .bind(nowMs, row.id)
        .run();
      skipped += 1;
      continue;
    }

    try {
      const payload = JSON.parse(row.payload_json) as Record<string, unknown>;
      const msgBody = buildLogMessagePayload(row.category, payload, snapshot);
      await api.sendChannelMessage(channelId, msgBody);
      await db
        .prepare('UPDATE discord_log_outbox SET sent_at = ?, last_error = NULL WHERE id = ?')
        .bind(nowMs, row.id)
        .run();
      sent += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const nextAttempts = row.attempts + 1;
      const delayMs = Math.min(30 * 60_000, 15_000 * Math.pow(2, nextAttempts));
      await db
        .prepare(
          `UPDATE discord_log_outbox SET
             attempts = ?,
             next_attempt_at = ?,
             last_error = ?,
             sent_at = CASE WHEN ? >= 6 THEN ? ELSE NULL END
           WHERE id = ?`
        )
        .bind(nextAttempts, nowMs + delayMs, msg.slice(0, 300), nextAttempts, nowMs, row.id)
        .run();
      failed += 1;
    }
  }

  return { sent, skipped, failed };
}
