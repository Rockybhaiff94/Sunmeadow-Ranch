import { WorkerEntrypoint } from 'cloudflare:workers';
import type { D1Like } from './d1Types';
import {
  createWebLinkCode,
  endActivitySession,
  heartbeatActivitySession,
  loadInitialRanchForClient,
  logBackendError,
  recordPlayerMilestone,
  startActivitySession,
} from './activityService';
import {
  ensurePlayerInitialized,
  gunzipJson,
  randomHex,
  resolveCanonicalOwner,
  sha256Hex,
  syncSaveAndReconcile,
} from './ranchSync';

export interface GameWorkerEnv {
  DB: D1Like;
  DISCORD_CLIENT_ID: string;
  DISCORD_CLIENT_SECRET: string;
  BOT_SERVICE?: {
    flushOutbox?: () => Promise<void>;
  };
}

const FRONTEND = 'https://sunmeadow-ranch.vercel.app';
const COOKIE_NAME = '__Host-sunmeadow';

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', ...headers },
  });

const fail = (status: number, error: string) => json({ error }, status);

function getCookie(req: Request, name: string): string | undefined {
  return (req.headers.get('Cookie') || '')
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

async function resolveOwnerFromRequest(req: Request, db: D1Like, now: number): Promise<{ actorOwner: string; discordId: string | null } | null> {
  const cookie = getCookie(req, COOKIE_NAME);
  const knownCookie = cookie ? /^[a-f0-9]{64}$/.test(cookie) : false;
  const sessionHeader = req.headers.get('X-Ranch-Session') || '';

  if (sessionHeader === 'browser' && knownCookie && cookie) {
    return { actorOwner: `web:${await sha256Hex(cookie)}`, discordId: null };
  }
  if (/^[a-f0-9]{64}$/.test(sessionHeader)) {
    const row = await db
      .prepare('SELECT owner FROM sessions WHERE digest = ? AND expires > ?')
      .bind(await sha256Hex(sessionHeader), now)
      .first<{ owner: string }>();
    if (row) {
      return {
        actorOwner: row.owner,
        discordId: row.owner.startsWith('discord:') ? row.owner.slice(8) : null,
      };
    }
  }
  return null;
}

async function handleDiscordSession(req: Request, env: GameWorkerEnv, ctx: ExecutionContext, now: number): Promise<Response> {
  if (!env.DISCORD_CLIENT_SECRET) return fail(503, 'discord_unconfigured');
  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  if (!body || typeof body.code !== 'string' || !body.code || body.code.length > 512) {
    return fail(400, 'missing_code');
  }

  const auth = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code: body.code,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!auth.ok) {
    const err = (await auth.json().catch(() => null)) as { error?: string; error_description?: string } | null;
    console.error(JSON.stringify({ event: 'discord_exchange_failed', status: auth.status, error: err?.error, description: err?.error_description }));
    return fail(401, 'exchange_failed');
  }

  const { access_token, expires_in } = (await auth.json()) as { access_token: string; expires_in: number };
  const userResp = await fetch('https://discord.com/api/v10/users/@me', {
    headers: { Authorization: `Bearer ${access_token}` },
    signal: AbortSignal.timeout(10000),
  });

  if (!userResp.ok) {
    console.error(JSON.stringify({ event: 'discord_identity_failed', status: userResp.status }));
    return fail(401, 'identity_failed');
  }

  const user = (await userResp.json()) as {
    id: string;
    username?: string;
    global_name?: string | null;
    avatar?: string | null;
  };
  if (!/^\d{1,20}$/.test(user.id)) return fail(401, 'invalid_identity');

  const owner = `discord:${user.id}`;
  const session = randomHex(32);
  const expires = now + 1000 * Math.min(Number(expires_in) || 3600, 86400);

  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await sha256Hex(session), owner, expires),
  ]);

  const initial = await loadInitialRanchForClient(env.DB, {
    actorOwner: owner,
    discordId: user.id,
    username: user.username ?? null,
    globalName: user.global_name ?? null,
    avatarHash: user.avatar ?? null,
    now,
  });

  if (env.BOT_SERVICE?.flushOutbox) {
    ctx.waitUntil(env.BOT_SERVICE.flushOutbox());
  }

  return json({
    session,
    access_token,
    revision: initial.revision,
    data: initial.data,
    walletSeq: initial.walletSeq,
    serverCoins: initial.serverCoins,
  });
}

async function handleRoute(req: Request, env: GameWorkerEnv, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const db = env.DB;
  const now = Date.now();

  if (!path.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'method');
    const legacy = /(?:^|;\s*)__Host-sunmeadow=[a-f0-9]{64}(?:;|$)/.test(req.headers.get('Cookie') || '');
    if (legacy || url.searchParams.has('frame_id') || path.startsWith('/assets/') || path.startsWith('/build-catalog/')) {
      const response = await fetch(FRONTEND + path, { method: req.method, redirect: 'manual' });
      const headers = new Headers(response.headers);
      headers.delete('set-cookie');
      headers.set('Cache-Control', 'private, no-store');
      return new Response(response.body, { status: response.status, headers });
    }
    return new Response(null, {
      status: 302,
      headers: { Location: FRONTEND + path + url.search, 'Cache-Control': 'private, no-store' },
    });
  }

  if (path === '/api/health' && req.method === 'GET') {
    await db.prepare('SELECT revision FROM ranches LIMIT 1').first();
    return json({ database: 'ready', discordConfigured: Boolean(env.DISCORD_CLIENT_SECRET) });
  }

  if (Number(req.headers.get('Content-Length') || 0) > 4_194_304) return fail(413, 'too_large');
  if (path === '/api/session' && req.method === 'POST') return handleDiscordSession(req, env, ctx, now);

  const cookie = getCookie(req, COOKIE_NAME);
  const knownCookie = cookie ? /^[a-f0-9]{64}$/.test(cookie) : false;
  const sessionHeader = req.headers.get('X-Ranch-Session') || '';

  if (path === '/api/browser' && req.method === 'POST') {
    const origin = req.headers.get('Origin');
    if ((origin !== url.origin && origin !== FRONTEND) || sessionHeader !== 'browser') {
      return fail(403, 'origin');
    }
    const key = knownCookie && cookie ? cookie : randomHex(32);
    const webOwner = `web:${await sha256Hex(key)}`;
    const initial = await loadInitialRanchForClient(db, {
      actorOwner: webOwner,
      now,
    });
    if (env.BOT_SERVICE?.flushOutbox) {
      ctx.waitUntil(env.BOT_SERVICE.flushOutbox());
    }
    return json(
      {
        revision: initial.revision,
        data: initial.data,
        walletSeq: initial.walletSeq,
        serverCoins: initial.serverCoins,
      },
      200,
      {
        'Set-Cookie': `${COOKIE_NAME}=${key}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=31536000`,
      }
    );
  }

  const resolved = await resolveOwnerFromRequest(req, db, now);
  if (!resolved) return fail(401, 'session_required');

  const canonicalOwner = await resolveCanonicalOwner(db, resolved.actorOwner);

  if (path === '/api/ranch' && req.method === 'PUT') {
    const body = (await req.json().catch(() => null)) as {
      data?: Record<string, string>;
      revision?: number;
      baseWalletSeq?: number;
    } | null;
    const allowed = ['sunmeadow_ranch_save_v3', 'sunmeadow_ranch_settings_v8', 'sunmeadow_ranch_camera_mode_v8'];
    if (
      !body ||
      !Number.isSafeInteger(body.revision) ||
      (body.revision as number) < 0 ||
      !body.data ||
      Array.isArray(body.data) ||
      typeof body.data !== 'object' ||
      Object.entries(body.data).some(([k, v]) => !allowed.includes(k) || typeof v !== 'string')
    ) {
      return fail(400, 'invalid_save');
    }

    const sync = await syncSaveAndReconcile(db, {
      owner: canonicalOwner,
      revision: body.revision as number,
      data: body.data,
      baseWalletSeq: body.baseWalletSeq,
      now,
      discordId: resolved.discordId,
    });
    if (!sync.ok) return fail(sync.status, sync.error);
    return json(sync.result);
  }

  if (path === '/api/activity/start' && req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as { clientVersion?: string } | null;
    const started = await startActivitySession(db, {
      owner: resolved.actorOwner,
      discordId: resolved.discordId,
      source: resolved.discordId ? 'discord' : 'web',
      clientVersion: typeof body?.clientVersion === 'string' ? body.clientVersion.slice(0, 32) : 'web',
      now,
    });
    if (env.BOT_SERVICE?.flushOutbox) {
      ctx.waitUntil(env.BOT_SERVICE.flushOutbox());
    }
    if (started.maintenance) return json(started, 503);
    return json(started);
  }

  if (path === '/api/activity/heartbeat' && req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as { sessionId?: string } | null;
    if (!body?.sessionId || typeof body.sessionId !== 'string') return fail(400, 'missing_session_id');
    const hb = await heartbeatActivitySession(db, {
      owner: resolved.actorOwner,
      sessionId: body.sessionId,
      now,
    });
    return json(hb);
  }

  if (path === '/api/activity/end' && req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as { sessionId?: string } | null;
    if (!body?.sessionId || typeof body.sessionId !== 'string') return fail(400, 'missing_session_id');
    const ended = await endActivitySession(db, {
      owner: resolved.actorOwner,
      sessionId: body.sessionId,
      now,
      reason: 'explicit',
    });
    if (env.BOT_SERVICE?.flushOutbox) {
      ctx.waitUntil(env.BOT_SERVICE.flushOutbox());
    }
    return json(ended);
  }

  if (path === '/api/activity/event' && req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as {
      milestoneKey?: string;
      label?: string;
      detail?: string;
    } | null;
    if (!body?.milestoneKey || typeof body.milestoneKey !== 'string') return fail(400, 'invalid_event');
    const res = await recordPlayerMilestone(db, {
      owner: resolved.actorOwner,
      milestoneKey: body.milestoneKey,
      label: typeof body.label === 'string' ? body.label : 'Milestone reached',
      detail: typeof body.detail === 'string' ? body.detail : '',
      now,
    });
    if (env.BOT_SERVICE?.flushOutbox && res.recorded) {
      ctx.waitUntil(env.BOT_SERVICE.flushOutbox());
    }
    return json(res);
  }

  if (path === '/api/link/create' && req.method === 'POST') {
    if (!resolved.actorOwner.startsWith('web:')) {
      return fail(400, 'web_session_required');
    }
    const link = await createWebLinkCode(db, resolved.actorOwner, now);
    return json(link);
  }

  if (path === '/api/invite' && req.method === 'POST') {
    const row = await db.prepare('SELECT data FROM ranches WHERE owner = ?').bind(canonicalOwner).first<{ data: ArrayBuffer | number[] }>();
    if (!row) return fail(404, 'no_ranch');
    const code = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(9))))
      .replaceAll('+', '-')
      .replaceAll('/', '_');
    await db.batch([
      db.prepare('DELETE FROM invites WHERE expires <= ?').bind(now),
      db.prepare('INSERT OR REPLACE INTO invites VALUES (?, ?, ?)').bind(canonicalOwner, await sha256Hex(code), now + 600_000),
    ]);
    return json({ code });
  }

  if (/^\/api\/visit\/[\w-]{12}$/.test(path) && req.method === 'GET') {
    const invite = await db
      .prepare('SELECT owner FROM invites WHERE digest = ? AND expires > ?')
      .bind(await sha256Hex(path.slice(-12)), now)
      .first<{ owner: string }>();
    if (!invite) return fail(404, 'expired');
    const row = await db
      .prepare('SELECT data FROM ranches WHERE owner = ?')
      .bind(invite.owner)
      .first<{ data: ArrayBuffer | number[] }>();
    if (!row) return fail(404, 'no_ranch');
    const parsed = await gunzipJson<Record<string, string>>(row.data);
    const raw = parsed?.sunmeadow_ranch_save_v3;
    if (!raw) return fail(404, 'no_ranch');
    const save = JSON.parse(raw) as Record<string, unknown>;
    const layout: Record<string, unknown> = {};
    for (const key of ['plots', 'builtSites', 'structures', 'forestry', 'digTerrain', 'landPlots', 'trails', 'gateOpen', 'unlockedZones']) {
      layout[key] = save[key];
    }
    return json(layout);
  }

  return fail(404, 'unknown_route');
}

/**
 * RPC Service Binding exposed to the `sunmeadow-bot` Worker.
 */
export class RanchSyncService extends WorkerEntrypoint<GameWorkerEnv> {
  async ensurePlayer(discordId: string, username?: string, avatarHash?: string) {
    return ensurePlayerInitialized(this.env.DB, {
      owner: `discord:${discordId}`,
      discordId,
      username: username ?? null,
      avatarHash: avatarHash ?? null,
      now: Date.now(),
      grantStarterIfRanch: false,
    });
  }
}

export default {
  async fetch(req: Request, env: GameWorkerEnv, ctx: ExecutionContext): Promise<Response> {
    try {
      return await handleRoute(req, env, ctx);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(JSON.stringify({ event: 'worker_error', error: msg }));
      ctx.waitUntil(
        logBackendError(env.DB, {
          source: 'sunmeadow-ranch',
          code: 'WORKER_UNHANDLED',
          message: msg,
          context: { path: new URL(req.url).pathname },
          now: Date.now(),
        }).catch(() => {})
      );
      return fail(500, 'service_unavailable');
    }
  },
};
