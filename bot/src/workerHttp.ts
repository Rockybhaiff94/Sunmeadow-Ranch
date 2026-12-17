import { logBackendError } from '../../cloudflare/activityService';
import { BOT_NAME } from '../../shared/gameRules';
import { DiscordApiClient } from './discordApi';
import { handleInteraction } from './router';
import { verifyDiscordSignature } from './security';
import { flushLogOutbox, sweepInactiveSessions } from './services/activityLogger';
import { settleDueAuctions } from './services/auctions';
import { processWorkerCronTick } from './services/workers';
import { InteractionCallbackType, InteractionType, type BotEnv, type DiscordInteraction } from './types';

export function makeApiClient(env: BotEnv): DiscordApiClient | null {
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_APPLICATION_ID) return null;
  return new DiscordApiClient({
    botToken: env.DISCORD_BOT_TOKEN,
    applicationId: env.DISCORD_APPLICATION_ID,
  });
}

export async function runMaintenanceCron(env: BotEnv, nowMs = Date.now()): Promise<void> {
  const api = makeApiClient(env);
  await sweepInactiveSessions(env.DB, nowMs);
  await processWorkerCronTick(env.DB, nowMs);
  await settleDueAuctions(env.DB, api, nowMs);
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
    return Response.json({ ok: true, bot: env.BOT_DISPLAY_NAME ?? BOT_NAME });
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

  if (interaction.type === InteractionType.PING) {
    return Response.json({ type: InteractionCallbackType.PONG });
  }

  const api = makeApiClient(env);
  const reply = await handleInteraction(env.DB, env, interaction, api, Date.now());
  const flushWork = flushLogOutbox(env.DB, api, Date.now(), 15).catch(() => {});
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
