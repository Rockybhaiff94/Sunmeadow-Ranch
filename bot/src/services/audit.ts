import type { D1Like } from '../../../cloudflare/d1Types';
import { utcDayKey, utcMonthKey } from '../../../cloudflare/ranchSync';
import { DiscordApiError, type DiscordApiClient } from '../discordApi';
import type { ChannelConfig, StatusPanelConfig } from '../types';
import { renderServerStatusV2, type LiveStatusSnapshot } from '../ui/logsUi';
import { SESSION_INACTIVITY_TIMEOUT_MS } from './activityLogger';
import { recordAdminAudit } from './admin';
import {
  enqueueLogOutbox,
  getChannelsConfig,
  getFeatureConfig,
  getStatusPanelConfig,
  updateConfigKey,
} from './config';

interface DiscordGuildSummary {
  id: string;
  name: string;
  icon: string | null;
  approximate_member_count?: number;
}

interface DiscordGuildChannel {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
}

export const AUDIT_CATEGORY_NAME = '🌾 Sunmeadow Ranch Logs';

export const AUDIT_CHANNEL_SPECS = [
  {
    key: 'newcomers' as const,
    name: 'newcomers',
    topic: 'First-time Sunmeadow Ranch newcomers ("New user joined")',
  },
  {
    key: 'sessions' as const,
    name: 'player-activity',
    topic: 'Returning player joins, gameplay sessions, and exits',
  },
  {
    key: 'actions' as const,
    name: 'auctions-and-actions',
    topic: 'Animal auction bids/adds/wins, worker shifts, economy & user commands',
  },
  {
    key: 'servers' as const,
    name: 'bot-servers',
    topic: 'Notifications when Discord servers add or remove Sunmeadow Ranch Bot',
  },
  {
    key: 'status' as const,
    name: 'game-status',
    topic: 'Fixed live game status panel: active & offline players, ping, workers, auctions',
  },
] as const;

/**
 * Diffs current bot guilds against D1 known_guilds and logs server joins/removals to the 'servers' channel.
 */
export async function syncKnownGuilds(
  db: D1Like,
  api: DiscordApiClient | null,
  nowMs = Date.now(),
  opts?: { suppressInitialFlood?: boolean }
): Promise<{ discordPingMs: number | null; activeGuildCount: number; added: number; removed: number }> {
  if (!api) {
    const cnt = await db
      .prepare("SELECT COUNT(*) AS cnt FROM known_guilds WHERE status = 'active'")
      .first<{ cnt: number }>();
    return { discordPingMs: null, activeGuildCount: Number(cnt?.cnt ?? 0), added: 0, removed: 0 };
  }

  const t0 = Date.now();
  const currentGuilds = await api.request<DiscordGuildSummary[]>(
    'GET',
    '/users/@me/guilds?with_counts=true'
  );
  const discordPingMs = Math.max(1, Date.now() - t0);

  const existingRes = await db
    .prepare('SELECT guild_id, name, icon_hash, status, first_seen_at, last_seen_at FROM known_guilds')
    .all<{
      guild_id: string;
      name: string;
      icon_hash: string | null;
      status: 'active' | 'removed';
      first_seen_at: number;
      last_seen_at: number;
    }>();

  const existingMap = new Map((existingRes.results ?? []).map((g) => [g.guild_id, g]));
  const currentSet = new Set(currentGuilds.map((g) => g.id));

  let added = 0;
  let removed = 0;

  for (const g of currentGuilds) {
    const prev = existingMap.get(g.id);
    const isNewOrReturned = !prev || prev.status === 'removed';

    await db
      .prepare(
        `INSERT INTO known_guilds (guild_id, name, icon_hash, member_count, status, first_seen_at, last_seen_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?)
         ON CONFLICT(guild_id) DO UPDATE SET
           name = excluded.name,
           icon_hash = COALESCE(excluded.icon_hash, known_guilds.icon_hash),
           member_count = COALESCE(excluded.member_count, known_guilds.member_count),
           status = 'active',
           last_seen_at = excluded.last_seen_at`
      )
      .bind(g.id, g.name.slice(0, 100), g.icon ?? null, g.approximate_member_count ?? null, nowMs, nowMs)
      .run();

    if (isNewOrReturned) {
      added += 1;
      if (!opts?.suppressInitialFlood) {
        await enqueueLogOutbox(db, {
          category: 'servers',
          dedupeKey: `guild_add:${g.id}:${prev ? nowMs : 'first'}`,
          payload: {
            kind: 'guild_added',
            guildId: g.id,
            guildName: g.name,
            iconHash: g.icon ?? null,
            memberCount: g.approximate_member_count ?? null,
            activeGuildsCount: currentGuilds.length,
            timestamp: nowMs,
          },
          nowMs,
        });
      }
    }
  }

  for (const prev of existingRes.results ?? []) {
    if (prev.status === 'active' && !currentSet.has(prev.guild_id)) {
      removed += 1;
      await db
        .prepare("UPDATE known_guilds SET status = 'removed', last_seen_at = ? WHERE guild_id = ?")
        .bind(nowMs, prev.guild_id)
        .run();

      await enqueueLogOutbox(db, {
        category: 'servers',
        dedupeKey: `guild_rem:${prev.guild_id}:${nowMs}`,
        payload: {
          kind: 'guild_removed',
          guildId: prev.guild_id,
          guildName: prev.name,
          iconHash: prev.icon_hash,
          activeGuildsCount: currentGuilds.length,
          timestamp: nowMs,
        },
        nowMs,
      });
    }
  }

  return {
    discordPingMs,
    activeGuildCount: currentGuilds.length,
    added,
    removed,
  };
}

/**
 * Ensures any guild invoking a command is immediately recorded in known_guilds & logged if newly discovered.
 */
export async function recordGuildFromInteraction(
  db: D1Like,
  api: DiscordApiClient | null,
  guildId: string | undefined,
  nowMs = Date.now()
): Promise<void> {
  if (!guildId) return;
  const known = await db
    .prepare("SELECT status FROM known_guilds WHERE guild_id = ?")
    .bind(guildId)
    .first<{ status: string }>();

  if (known?.status === 'active') return;

  let guildName = `Server ${guildId}`;
  let iconHash: string | null = null;
  let memberCount: number | null = null;

  if (api) {
    try {
      const info = await api.request<DiscordGuildSummary>('GET', `/guilds/${guildId}?with_counts=true`);
      if (info?.name) guildName = info.name;
      iconHash = info?.icon ?? null;
      memberCount = info?.approximate_member_count ?? null;
    } catch {
      // Fall back cleanly if guild fetch is unavailable
    }
  }

  await db
    .prepare(
      `INSERT INTO known_guilds (guild_id, name, icon_hash, member_count, status, first_seen_at, last_seen_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?)
       ON CONFLICT(guild_id) DO UPDATE SET
         name = excluded.name,
         icon_hash = COALESCE(excluded.icon_hash, known_guilds.icon_hash),
         member_count = COALESCE(excluded.member_count, known_guilds.member_count),
         status = 'active',
         last_seen_at = excluded.last_seen_at`
    )
    .bind(guildId, guildName.slice(0, 100), iconHash, memberCount, nowMs, nowMs)
    .run();

  const cntRow = await db
    .prepare("SELECT COUNT(*) AS cnt FROM known_guilds WHERE status = 'active'")
    .first<{ cnt: number }>();

  await enqueueLogOutbox(db, {
    category: 'servers',
    dedupeKey: `guild_add:${guildId}:${known ? nowMs : 'first'}`,
    payload: {
      kind: 'guild_added',
      guildId,
      guildName,
      iconHash,
      memberCount,
      activeGuildsCount: Number(cntRow?.cnt ?? 1),
      timestamp: nowMs,
    },
    nowMs,
  });
}

export async function buildLiveStatusSnapshot(
  db: D1Like,
  discordPingMs: number | null,
  nowMs = Date.now()
): Promise<LiveStatusSnapshot> {
  const t0 = Date.now();
  const activeCutoff = nowMs - SESSION_INACTIVITY_TIMEOUT_MS;
  const day = utcDayKey(nowMs);
  const month = utcMonthKey(nowMs);

  const [
    features,
    totalRow,
    dauRow,
    mauRow,
    activeSessRes,
    workerCounts,
    auctionCountRow,
    guildCountRow,
  ] = await Promise.all([
    getFeatureConfig(db),
    db.prepare('SELECT COUNT(*) AS cnt FROM player_profiles').first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM activity_presence WHERE period_type = 'day' AND period_key = ?")
      .bind(day)
      .first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM activity_presence WHERE period_type = 'month' AND period_key = ?")
      .bind(month)
      .first<{ cnt: number }>(),
    db
      .prepare(
        `SELECT s.owner, s.discord_id, s.source, MIN(s.started_at) AS started_at,
                COALESCE(p.global_name, p.username, s.owner) AS username,
                COALESCE(p.level, 1) AS level
         FROM activity_sessions s
         LEFT JOIN player_profiles p ON p.owner = s.owner
         WHERE s.ended_at IS NULL AND s.last_heartbeat_at >= ?
         GROUP BY s.owner
         ORDER BY MAX(s.last_heartbeat_at) DESC
         LIMIT 25`
      )
      .bind(activeCutoff)
      .all<{
        owner: string;
        discord_id: string | null;
        source: string;
        started_at: number;
        username: string;
        level: number;
      }>(),
    db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'running' AND ends_at > ? THEN 1 ELSE 0 END), 0) AS running_cnt,
           COALESCE(SUM(CASE WHEN status = 'ready' OR (status = 'running' AND ends_at <= ?) THEN 1 ELSE 0 END), 0) AS ready_cnt
         FROM worker_shifts`
      )
      .bind(nowMs, nowMs)
      .first<{ running_cnt: number; ready_cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM auctions WHERE status = 'active'").first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM known_guilds WHERE status = 'active'").first<{ cnt: number }>(),
  ]);

  const dbPingMs = Math.max(1, Date.now() - t0);
  const onlinePlayers = (activeSessRes.results ?? []).map((r) => ({
    username: r.username,
    discordId: r.discord_id,
    source: r.source,
    startedAt: Number(r.started_at),
    level: Number(r.level ?? 1),
  }));

  const totalRegistered = Number(totalRow?.cnt ?? 0);
  const activeCount = onlinePlayers.length;
  const discordActiveCount = onlinePlayers.filter((p) => p.source === 'discord').length;
  const webActiveCount = onlinePlayers.filter((p) => p.source === 'web').length;

  return {
    nowMs,
    maintenance: features.maintenance,
    maintenanceReason: features.maintenanceReason,
    discordPingMs,
    dbPingMs,
    activeCount,
    discordActiveCount,
    webActiveCount,
    inactiveCount: Math.max(0, totalRegistered - activeCount),
    totalRegistered,
    dau: Number(dauRow?.cnt ?? 0),
    mau: Number(mauRow?.cnt ?? 0),
    runningWorkers: Number(workerCounts?.running_cnt ?? 0),
    readyWorkers: Number(workerCounts?.ready_cnt ?? 0),
    liveAuctions: Number(auctionCountRow?.cnt ?? 0),
    activeServers: Number(guildCountRow?.cnt ?? 0),
    onlinePlayers,
  };
}

/**
 * Updates the fixed Components V2 game status message in place (re-creating only if deleted or unposted).
 */
export async function updateFixedStatusPanel(
  db: D1Like,
  api: DiscordApiClient | null,
  opts?: { discordPingMs?: number | null; nowMs?: number }
): Promise<{ updated: boolean; channelId: string | null; messageId: string | null }> {
  const now = opts?.nowMs ?? Date.now();
  const panel = await getStatusPanelConfig(db);
  if (!panel.channelId || !api) {
    return { updated: false, channelId: panel.channelId, messageId: panel.messageId };
  }

  let measuredDiscordPing = opts?.discordPingMs ?? panel.lastDiscordPingMs ?? null;
  if (measuredDiscordPing === null) {
    const p0 = Date.now();
    try {
      await api.request('GET', '/users/@me');
      measuredDiscordPing = Math.max(1, Date.now() - p0);
    } catch {
      measuredDiscordPing = null;
    }
  }

  const snapshot = await buildLiveStatusSnapshot(db, measuredDiscordPing, now);
  const payload = renderServerStatusV2(snapshot);

  let nextMessageId = panel.messageId;
  if (nextMessageId) {
    try {
      await api.editChannelMessage(panel.channelId, nextMessageId, payload);
    } catch (err) {
      if (err instanceof DiscordApiError && (err.status === 404 || err.status === 403)) {
        nextMessageId = null;
      } else {
        throw err;
      }
    }
  }

  if (!nextMessageId) {
    const created = await api.sendChannelMessage(panel.channelId, payload);
    nextMessageId = created.id;
  }

  const nextPanel: StatusPanelConfig = {
    ...panel,
    messageId: nextMessageId,
    lastUpdatedAt: now,
    lastDiscordPingMs: measuredDiscordPing,
    lastDbPingMs: snapshot.dbPingMs,
  };
  await updateConfigKey(db, 'status_panel', nextPanel, 'system_status_sync', now);

  return { updated: true, channelId: panel.channelId, messageId: nextMessageId };
}

/**
 * Executed by /audit: creates or reuses the 5 dedicated audit/logging channels in the target server,
 * wires all log categories + fixed status card cleanly, and logs an admin audit entry.
 */
export async function runGuildAuditSetup(
  db: D1Like,
  api: DiscordApiClient | null,
  opts: {
    guildId: string;
    adminDiscordId: string;
    nowMs?: number;
  }
): Promise<
  | {
      ok: true;
      categoryId: string;
      channels: {
        newcomers: string;
        sessions: string;
        actions: string;
        servers: string;
        status: string;
      };
      createdCount: number;
      reusedCount: number;
      statusMessageId: string | null;
    }
  | { ok: false; message: string }
> {
  if (!api) {
    return { ok: false, message: 'DISCORD_BOT_TOKEN is not configured on the bot Worker.' };
  }
  const now = opts.nowMs ?? Date.now();

  try {
    const existingChannels = await api.request<DiscordGuildChannel[]>(
      'GET',
      `/guilds/${opts.guildId}/channels`
    );

    const byId = new Map(existingChannels.map((c) => [c.id, c]));
    let category = existingChannels.find(
      (c) => c.type === 4 && c.name.toLowerCase().includes('sunmeadow ranch logs')
    );

    if (!category) {
      category = await api.request<DiscordGuildChannel>('POST', `/guilds/${opts.guildId}/channels`, {
        name: AUDIT_CATEGORY_NAME,
        type: 4,
      });
    }

    const currentConfig = await getChannelsConfig(db);
    const currentStatus = await getStatusPanelConfig(db);

    const existingIdForSpec: Record<(typeof AUDIT_CHANNEL_SPECS)[number]['key'], string | null> = {
      newcomers: currentConfig.registrations,
      sessions: currentConfig.sessions,
      actions: currentConfig.auctions,
      servers: currentConfig.servers,
      status: currentStatus.channelId,
    };

    const resolvedIds: Record<string, string> = {};
    let createdCount = 0;
    let reusedCount = 0;

    for (const spec of AUDIT_CHANNEL_SPECS) {
      const prevId = existingIdForSpec[spec.key];
      const byPrev = prevId ? byId.get(prevId) : undefined;
      const byName = existingChannels.find(
        (c) => c.type === 0 && (c.parent_id === category!.id || c.name === spec.name) && c.name === spec.name
      );
      const match = byPrev && byPrev.type === 0 ? byPrev : byName;

      if (match) {
        resolvedIds[spec.key] = match.id;
        reusedCount += 1;
      } else {
        const created = await api.request<DiscordGuildChannel>('POST', `/guilds/${opts.guildId}/channels`, {
          name: spec.name,
          type: 0,
          parent_id: category.id,
          topic: spec.topic,
        });
        resolvedIds[spec.key] = created.id;
        createdCount += 1;
      }
    }

    const nextChannels: ChannelConfig = {
      ...currentConfig,
      registrations: resolvedIds.newcomers,
      sessions: resolvedIds.sessions,
      auctions: resolvedIds.actions,
      commands: resolvedIds.actions,
      milestones: resolvedIds.actions,
      economy: resolvedIds.actions,
      accounts: resolvedIds.actions,
      errors: resolvedIds.actions,
      admin: resolvedIds.actions,
      servers: resolvedIds.servers,
    };
    await updateConfigKey(db, 'channels', nextChannels, opts.adminDiscordId, now);

    const nextPanel: StatusPanelConfig = {
      guildId: opts.guildId,
      channelId: resolvedIds.status,
      messageId:
        currentStatus.channelId === resolvedIds.status ? currentStatus.messageId : null,
      lastUpdatedAt: 0,
      lastDiscordPingMs: currentStatus.lastDiscordPingMs,
      lastDbPingMs: currentStatus.lastDbPingMs,
    };
    await updateConfigKey(db, 'status_panel', nextPanel, opts.adminDiscordId, now);

    await syncKnownGuilds(db, api, now, { suppressInitialFlood: true });
    await recordGuildFromInteraction(db, api, opts.guildId, now);
    const panelRes = await updateFixedStatusPanel(db, api, { nowMs: now });

    await recordAdminAudit(db, {
      adminDiscordId: opts.adminDiscordId,
      action: 'audit_setup',
      details: {
        guildId: opts.guildId,
        categoryId: category.id,
        channels: resolvedIds,
        createdCount,
        reusedCount,
      },
      nowMs: now,
    });

    return {
      ok: true,
      categoryId: category.id,
      channels: {
        newcomers: resolvedIds.newcomers,
        sessions: resolvedIds.sessions,
        actions: resolvedIds.actions,
        servers: resolvedIds.servers,
        status: resolvedIds.status,
      },
      createdCount,
      reusedCount,
      statusMessageId: panelRes.messageId,
    };
  } catch (err) {
    if (err instanceof DiscordApiError && err.status === 403) {
      return {
        ok: false,
        message:
          'Sunmeadow Ranch Bot lacks the **Manage Channels** (`0x10`) or **Send Messages** permission in this server. Grant **Manage Channels**, **View Channels**, and **Send Messages** to the bot role and re-run `/audit`.',
      };
    }
    return {
      ok: false,
      message: `Failed to set up audit channels: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
