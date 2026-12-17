import { logBackendError } from '../../cloudflare/activityService';
import { BOT_NAME } from '../../shared/gameRules';
import { DiscordApiClient } from './discordApi';
import { handleInteraction } from './router';
import { consumeRateLimit, verifyDiscordSignature } from './security';
import { flushLogOutbox, sweepInactiveSessions } from './services/activityLogger';
import { settleDueAuctions } from './services/auctions';
import { recordGuildFromInteraction, syncKnownGuilds, updateFixedStatusPanel } from './services/audit';
import { getCommandSyncState, syncSlashCommandsIfNeeded } from './services/commandSync';
import { processWorkerCronTick } from './services/workers';
import { executeDeferredAuditPatch, prepareDeferredAudit } from './router';
import { InteractionCallbackType, InteractionType, MessageFlags, type BotEnv, type DiscordInteraction } from './types';

export function makeApiClient(env: BotEnv): DiscordApiClient | null {
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_APPLICATION_ID) return null;
  return new DiscordApiClient({
    botToken: env.DISCORD_BOT_TOKEN,
    applicationId: env.DISCORD_APPLICATION_ID,
  });
}

export async function runMaintenanceCron(env: BotEnv, nowMs = Date.now()): Promise<void> {
  const api = makeApiClient(env);
  await syncSlashCommandsIfNeeded(env.DB, api, { guildId: env.DISCORD_GUILD_ID, nowMs });
  const guildSync = await syncKnownGuilds(env.DB, api, nowMs).catch(() => ({
    discordPingMs: null,
    activeGuildCount: 0,
    added: 0,
    removed: 0,
  }));
  await sweepInactiveSessions(env.DB, nowMs);
  await processWorkerCronTick(env.DB, nowMs);
  await settleDueAuctions(env.DB, api, nowMs);
  await updateFixedStatusPanel(env.DB, api, { discordPingMs: guildSync.discordPingMs, nowMs }).catch(() => {});
  await flushLogOutbox(env.DB, api, nowMs, 25);

  await env.DB.batch([
    env.DB.prepare('DELETE FROM interaction_nonces WHERE expires_at < ?').bind(nowMs),
    env.DB.prepare('DELETE FROM rate_limits WHERE expires_at < ?').bind(nowMs),
    env.DB.prepare('DELETE FROM pending_confirmations WHERE expires_at < ?').bind(nowMs),
    env.DB.prepare("UPDATE gambling_sessions SET status = 'expired' WHERE status = 'active' AND expires_at < ?").bind(nowMs),
    env.DB.prepare('DELETE FROM link_codes WHERE expires_at < ?').bind(nowMs),
  ]);
}

export async function handleWorkerFetch(
  req: Request,
  env: BotEnv,
  ctx?: Pick<ExecutionContext, 'waitUntil'>
): Promise<Response> {
  const url = new URL(req.url);

  if (req.method === 'GET' && url.pathname === '/health') {
    const api = makeApiClient(env);
    const now = Date.now();
    let syncState = await getCommandSyncState(env.DB);
    const forceSync = url.searchParams.get('sync') === '1';
    if (api && forceSync) {
      const rl = await consumeRateLimit(env.DB, 'health_sync', 4, 60_000, now);
      if (rl.allowed) {
        const res = await syncSlashCommandsIfNeeded(env.DB, api, {
          guildId: env.DISCORD_GUILD_ID,
          force: true,
          nowMs: now,
        });
        syncState = res.state;
      }
    } else if (api && (!syncState || syncState.syncedAt === null)) {
      const res = await syncSlashCommandsIfNeeded(env.DB, api, {
        guildId: env.DISCORD_GUILD_ID,
        nowMs: now,
      });
      syncState = res.state;
    }

    return Response.json({
      ok: true,
      bot: env.BOT_DISPLAY_NAME ?? BOT_NAME,
      configured: {
        publicKey: Boolean(env.DISCORD_PUBLIC_KEY),
        botToken: Boolean(env.DISCORD_BOT_TOKEN),
        bootstrapAdmins: Boolean(env.DISCORD_BOOTSTRAP_ADMIN_IDS),
      },
      commands: {
        synced: Boolean(syncState?.syncedAt),
        count: syncState?.count ?? 0,
        names: syncState?.commandNames ?? [],
        botUsername: syncState?.botUsername ?? null,
        guildCount: syncState?.guildCount ?? null,
        lastError: syncState?.lastError ?? null,
      },
    });
  }

  if (req.method !== 'POST' || (url.pathname !== '/' && url.pathname !== '/interactions')) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }

  const rawBody = await req.text();
  const sigOk = await verifyDiscordSignature(req.headers, rawBody, env.DISCORD_PUBLIC_KEY);
  if (!sigOk) {
    return new Response('Invalid Discord request signature', { status: 401 });
  }

  let interaction: DiscordInteraction;
  try {
    interaction = JSON.parse(rawBody) as DiscordInteraction;
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 });
  }

  const api = makeApiClient(env);

  if (interaction.type === InteractionType.PING) {
    const syncWork = syncSlashCommandsIfNeeded(env.DB, api, {
      guildId: env.DISCORD_GUILD_ID,
      nowMs: Date.now(),
    }).catch(() => {});
    if (ctx) ctx.waitUntil(syncWork);
    return Response.json({ type: InteractionCallbackType.PONG });
  }

  if (
    interaction.type === InteractionType.APPLICATION_COMMAND &&
    interaction.data?.name === 'audit'
  ) {
    const prep = await prepareDeferredAudit(env.DB, env, interaction, Date.now());
    if (!prep.ok) {
      return Response.json(prep.errorReply);
    }
    const work = executeDeferredAuditPatch(
      env.DB,
      env,
      interaction,
      prep.adminDiscordId,
      api,
      Date.now()
    ).then(() => flushLogOutbox(env.DB, api, Date.now(), 15).catch(() => {}));
    if (ctx) ctx.waitUntil(work);
    else await work;

    return Response.json({
      type: InteractionCallbackType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
      data: { flags: MessageFlags.EPHEMERAL },
    });
  }

  const reply = await handleInteraction(env.DB, env, interaction, api, Date.now());
  const flushWork = (async () => {
    if (interaction.guild_id) {
      await recordGuildFromInteraction(env.DB, api, interaction.guild_id, Date.now()).catch(() => {});
    }
    await flushLogOutbox(env.DB, api, Date.now(), 15).catch(() => {});
  })();
  if (ctx) ctx.waitUntil(flushWork);
  else await flushWork;

  return Response.json(reply);
}

export async function recordCronFailure(env: BotEnv, err: unknown): Promise<void> {
  await logBackendError(env.DB, {
    source: 'sunmeadow-bot-cron',
    code: 'CRON_ERROR',
    message: err instanceof Error ? err.message : String(err),
    now: Date.now(),
  }).catch(() => {});
}
