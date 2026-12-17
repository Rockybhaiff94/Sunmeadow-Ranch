import type { D1Like } from '../../../cloudflare/d1Types';
import { randomHex } from '../../../cloudflare/ranchSync';
import type {
  ChannelConfig,
  FeatureConfig,
  GamblingConfig,
  GamblingGameId,
  LogCategory,
  StatusPanelConfig,
} from '../types';

export const DEFAULT_CHANNELS: ChannelConfig = {
  registrations: null,
  sessions: null,
  milestones: null,
  economy: null,
  accounts: null,
  auctions: null,
  errors: null,
  admin: null,
  servers: null,
  commands: null,
};

export const DEFAULT_STATUS_PANEL: StatusPanelConfig = {
  guildId: null,
  channelId: null,
  messageId: null,
  lastUpdatedAt: 0,
  lastDiscordPingMs: null,
  lastDbPingMs: null,
};

export const DEFAULT_FEATURES: FeatureConfig = {
  maintenance: false,
  maintenanceReason: 'Scheduled ranch maintenance is in progress.',
  economyDaily: true,
  workers: true,
  auctions: true,
  gambling: true,
  activityLogs: true,
};

export const DEFAULT_GAMBLING: GamblingConfig = {
  enabledGames: {
    coinflip: true,
    dice: true,
    slots: true,
    roulette: true,
    blackjack: true,
    rps: true,
  },
  minBet: 5,
  maxBet: 2500,
  cooldownSec: 8,
  dailyPlayCap: 200,
};

async function readConfigJson<T>(db: D1Like, key: string, fallback: T): Promise<T> {
  const row = await db
    .prepare('SELECT value_json FROM bot_config WHERE key = ?')
    .bind(key)
    .first<{ value_json: string }>();
  if (!row) return fallback;
  try {
    const parsed = JSON.parse(row.value_json) as Partial<T>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export async function getChannelsConfig(db: D1Like): Promise<ChannelConfig> {
  return readConfigJson<ChannelConfig>(db, 'channels', { ...DEFAULT_CHANNELS });
}

export async function getFeatureConfig(db: D1Like): Promise<FeatureConfig> {
  return readConfigJson<FeatureConfig>(db, 'features', { ...DEFAULT_FEATURES });
}

export async function getGamblingConfig(db: D1Like): Promise<GamblingConfig> {
  const raw = await readConfigJson<GamblingConfig>(db, 'gambling', {
    ...DEFAULT_GAMBLING,
    enabledGames: { ...DEFAULT_GAMBLING.enabledGames },
  });
  return {
    ...DEFAULT_GAMBLING,
    ...raw,
    enabledGames: {
      ...DEFAULT_GAMBLING.enabledGames,
      ...(raw.enabledGames ?? {}),
    },
  };
}

export async function getStatusPanelConfig(db: D1Like): Promise<StatusPanelConfig> {
  return readConfigJson<StatusPanelConfig>(db, 'status_panel', { ...DEFAULT_STATUS_PANEL });
}

export async function updateConfigKey<T>(
  db: D1Like,
  key: 'channels' | 'features' | 'gambling' | 'commands_sync' | 'status_panel',
  value: T,
  updatedBy: string,
  nowMs = Date.now()
): Promise<T> {
  await db
    .prepare(
      `INSERT INTO bot_config (key, value_json, updated_by, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .bind(key, JSON.stringify(value), updatedBy, nowMs)
    .run();
  return value;
}

export async function isGameEnabled(
  db: D1Like,
  game: GamblingGameId
): Promise<{ ok: true; gambling: GamblingConfig; features: FeatureConfig } | { ok: false; reason: string }> {
  const [features, gambling] = await Promise.all([
    getFeatureConfig(db),
    getGamblingConfig(db),
  ]);
  if (features.maintenance) {
    return { ok: false, reason: features.maintenanceReason };
  }
  if (!features.gambling) {
    return { ok: false, reason: 'Mini-games entertainment is currently paused by ranch administrators.' };
  }
  if (!gambling.enabledGames[game]) {
    return { ok: false, reason: `The **${game}** mini-game is currently disabled by administrators.` };
  }
  return { ok: true, gambling, features };
}

export async function enqueueLogOutbox(
  db: D1Like,
  opts: {
    category: LogCategory;
    dedupeKey: string;
    payload: Record<string, unknown>;
    nowMs?: number;
  }
): Promise<boolean> {
  const now = opts.nowMs ?? Date.now();
  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO discord_log_outbox (
         id, category, dedupe_key, payload_json, attempts, next_attempt_at, created_at
       ) VALUES (?, ?, ?, ?, 0, 0, ?)`
    )
    .bind(randomHex(12), opts.category, opts.dedupeKey, JSON.stringify(opts.payload), now)
    .run();
  return (res.meta?.changes ?? 0) === 1;
}
