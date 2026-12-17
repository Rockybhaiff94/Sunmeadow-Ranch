import type { D1Like } from '../../../cloudflare/d1Types';
import { sha256Hex } from '../../../cloudflare/ranchSync';
import { SLASH_COMMANDS } from '../commands';
import { DiscordApiError, type DiscordApiClient } from '../discordApi';
import { updateConfigKey } from './config';

export interface CommandSyncState {
  hash: string;
  count: number;
  commandNames: string[];
  botUsername: string | null;
  guildCount: number | null;
  lastAttemptAt: number;
  syncedAt: number | null;
  lastError: string | null;
}

export async function getCommandSyncState(db: D1Like): Promise<CommandSyncState | null> {
  const row = await db
    .prepare("SELECT value_json FROM bot_config WHERE key = 'commands_sync'")
    .first<{ value_json: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.value_json) as CommandSyncState;
  } catch {
    return null;
  }
}

/**
 * Registers SLASH_COMMANDS automatically using Cloudflare Worker secrets whenever the command
 * schema hash changes or commands have never been synced yet.
 */
export async function syncSlashCommandsIfNeeded(
  db: D1Like,
  api: DiscordApiClient | null,
  opts?: { guildId?: string | null; force?: boolean; nowMs?: number }
): Promise<{ synced: boolean; state: CommandSyncState | null }> {
  const now = opts?.nowMs ?? Date.now();
  const existing = await getCommandSyncState(db);
  if (!api) return { synced: false, state: existing };

  const hash = await sha256Hex(JSON.stringify(SLASH_COMMANDS));
  const alreadyMatches =
    !opts?.force && existing && existing.hash === hash && existing.syncedAt !== null;
  if (alreadyMatches) {
    return { synced: false, state: existing };
  }

  if (!opts?.force && existing && now - existing.lastAttemptAt < 45_000) {
    return { synced: false, state: existing };
  }

  try {
    let payload: unknown[] = [...SLASH_COMMANDS];
    if (!opts?.guildId) {
      const existingGlobal = await api
        .request<Array<{ id: string; type?: number; name: string; [k: string]: unknown }>>(
          'GET',
          `/applications/${api.appId}/commands`
        )
        .catch(() => []);
      const entryPoints = existingGlobal.filter((c) => c && c.type === 4);
      if (entryPoints.length > 0) {
        payload = [...entryPoints, ...SLASH_COMMANDS];
      }
    }

    let registered: Array<{ name?: string; [k: string]: unknown }>;
    try {
      const raw = opts?.guildId
        ? await api.bulkOverwriteGuildCommands(opts.guildId, payload)
        : await api.bulkOverwriteGlobalCommands(payload);
      registered = raw as Array<{ name?: string }>;
    } catch (putErr) {
      // Fallback: if bulk PUT hits Discord Entry Point error (code 50240), upsert each command via POST
      if (
        putErr instanceof DiscordApiError &&
        putErr.status === 400 &&
        putErr.body.includes('50240') &&
        !opts?.guildId
      ) {
        registered = [];
        for (const cmd of SLASH_COMMANDS) {
          const created = await api.request<{ name?: string }>(
            'POST',
            `/applications/${api.appId}/commands`,
            cmd
          );
          registered.push(created);
        }
      } else {
        throw putErr;
      }
    }

    let botUsername: string | null = null;
    let guildCount: number | null = null;
    try {
      const [me, guilds] = await Promise.all([
        api.request<{ username?: string }>('GET', '/users/@me'),
        api.request<Array<{ id: string }>>('GET', '/users/@me/guilds'),
      ]);
      botUsername = typeof me?.username === 'string' ? me.username : null;
      guildCount = Array.isArray(guilds) ? guilds.length : null;
    } catch {
      // Optional identity/guild count enrichment
    }

    const commandNames = registered
      .map((c) => (c && typeof c === 'object' ? String((c as { name?: unknown }).name ?? '') : ''))
      .filter(Boolean);

    const nextState: CommandSyncState = {
      hash,
      count: registered.length,
      commandNames,
      botUsername,
      guildCount,
      lastAttemptAt: now,
      syncedAt: now,
      lastError: null,
    };
    await updateConfigKey(db, 'commands_sync', nextState, 'system_auto_sync', now);
    return { synced: true, state: nextState };
  } catch (err) {
    const errDetail =
      err instanceof DiscordApiError
        ? `${err.message}: ${err.body}`
        : err instanceof Error
          ? err.message
          : String(err);
    const nextState: CommandSyncState = {
      hash,
      count: existing?.count ?? 0,
      commandNames: existing?.commandNames ?? [],
      botUsername: existing?.botUsername ?? null,
      guildCount: existing?.guildCount ?? null,
      lastAttemptAt: now,
      syncedAt: existing?.syncedAt ?? null,
      lastError: errDetail.slice(0, 480),
    };
    await updateConfigKey(db, 'commands_sync', nextState, 'system_auto_sync', now);
    return { synced: false, state: nextState };
  }
}
