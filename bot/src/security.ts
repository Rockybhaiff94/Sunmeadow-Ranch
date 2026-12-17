import type { D1Like } from '../../cloudflare/d1Types';
import { randomHex } from '../../cloudflare/ranchSync';
import type { BotEnv, DiscordInteraction, DiscordUserPayload } from './types';

const encoder = new TextEncoder();

export function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    return null;
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Verifies Discord HTTP Interaction Ed25519 signature and ±180s replay timestamp window.
 */
export async function verifyDiscordSignature(
  headers: Headers,
  bodyText: string,
  publicKeyHex: string,
  nowMs = Date.now(),
  maxDriftSec = 180
): Promise<boolean> {
  const sigHex = headers.get('X-Signature-Ed25519');
  const timestamp = headers.get('X-Signature-Timestamp');
  if (!sigHex || !timestamp || !publicKeyHex) return false;

  if (!/^\d{9,13}$/.test(timestamp)) return false;
  const tsSec = Number(timestamp);
  const nowSec = Math.floor(nowMs / 1000);
  if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > maxDriftSec) {
    return false;
  }

  const sigBytes = hexToBytes(sigHex);
  const keyBytes = hexToBytes(publicKeyHex);
  if (!sigBytes || !keyBytes || sigBytes.byteLength !== 64 || keyBytes.byteLength !== 32) {
    return false;
  }

  const payload = encoder.encode(timestamp + bodyText);
  const sigBuf = toArrayBuffer(sigBytes);
  const keyBuf = toArrayBuffer(keyBytes);
  const payloadBuf = toArrayBuffer(payload);

  for (const algo of [
    { name: 'Ed25519' },
    { name: 'NODE-ED25519', namedCurve: 'NODE-ED25519' },
  ] as const) {
    try {
      const cryptoKey = await crypto.subtle.importKey('raw', keyBuf, algo, false, ['verify']);
      return await crypto.subtle.verify(algo.name, cryptoKey, sigBuf, payloadBuf);
    } catch {
      // Try next supported Web Crypto Ed25519 identifier
    }
  }
  return false;
}

export async function timingSafeEqualStr(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', toArrayBuffer(encoder.encode(a))),
    crypto.subtle.digest('SHA-256', toArrayBuffer(encoder.encode(b))),
  ]);
  const ba = new Uint8Array(ha);
  const bb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < ba.length; i += 1) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

export function extractDiscordUser(interaction: DiscordInteraction): DiscordUserPayload | null {
  const user = interaction.member?.user ?? interaction.user;
  if (!user || !isValidDiscordSnowflake(user.id)) return null;
  return user;
}

export function isValidDiscordSnowflake(id: string | undefined | null): id is string {
  return typeof id === 'string' && /^\d{15,22}$/.test(id);
}

/**
 * Atomic interaction deduplication using interaction_nonces primary key.
 * Returns true if this is the first time seeing interactionId.
 */
export async function claimInteractionNonce(
  db: D1Like,
  interactionId: string,
  discordId: string,
  nowMs = Date.now(),
  ttlMs = 15 * 60_000
): Promise<boolean> {
  if (!interactionId || !discordId) return false;
  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO interaction_nonces (interaction_id, discord_id, expires_at)
       VALUES (?, ?, ?)`
    )
    .bind(interactionId, discordId, nowMs + ttlMs)
    .run();
  return (res.meta?.changes ?? 0) === 1;
}

/**
 * Atomic fixed-window rate limiter persisted in D1.
 */
export async function consumeRateLimit(
  db: D1Like,
  bucketKey: string,
  maxHits: number,
  windowMs: number,
  nowMs = Date.now()
): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (bucket_key, count, window_start, expires_at)
       VALUES (?, 1, ?, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET
         count = CASE
           WHEN rate_limits.window_start + ? <= excluded.window_start THEN 1
           ELSE rate_limits.count + 1
         END,
         window_start = CASE
           WHEN rate_limits.window_start + ? <= excluded.window_start THEN excluded.window_start
           ELSE rate_limits.window_start
         END,
         expires_at = excluded.expires_at
       RETURNING count, window_start`
    )
    .bind(bucketKey, nowMs, nowMs + windowMs, windowMs, windowMs)
    .first<{ count: number; window_start: number }>();

  const count = row?.count ?? 1;
  const windowStart = row?.window_start ?? nowMs;
  if (count > maxHits) {
    const retryAfterSec = Math.max(1, Math.ceil((windowStart + windowMs - nowMs) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }
  return { allowed: true, remaining: Math.max(0, maxHits - count), retryAfterSec: 0 };
}

export async function checkAdminPermission(
  db: D1Like,
  env: BotEnv,
  interaction: DiscordInteraction
): Promise<{ authorized: boolean; roleLabel: string | null; discordId: string | null }> {
  const user = extractDiscordUser(interaction);
  if (!user) return { authorized: false, roleLabel: null, discordId: null };

  const row = await db
    .prepare('SELECT role_label FROM bot_admins WHERE discord_id = ?')
    .bind(user.id)
    .first<{ role_label: string }>();
  if (row) {
    return { authorized: true, roleLabel: row.role_label, discordId: user.id };
  }

  const bootstrapIds = (env.DISCORD_BOOTSTRAP_ADMIN_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => isValidDiscordSnowflake(s));
  if (bootstrapIds.includes(user.id)) {
    return { authorized: true, roleLabel: 'Bootstrap Superadmin', discordId: user.id };
  }

  // Allow server Administrators inside guilds (Discord permission bit 0x8 = ADMINISTRATOR)
  const rawPerms = interaction.member?.permissions;
  if (interaction.guild_id && rawPerms && /^\d+$/.test(rawPerms)) {
    const perms = BigInt(rawPerms);
    if ((perms & 0x8n) !== 0n) {
      return { authorized: true, roleLabel: 'Guild Administrator', discordId: user.id };
    }
  }

  return { authorized: false, roleLabel: null, discordId: user.id };
}

export async function createPendingConfirmation(
  db: D1Like,
  adminDiscordId: string,
  action: string,
  payload: Record<string, unknown>,
  nowMs = Date.now(),
  ttlMs = 5 * 60_000
): Promise<string> {
  const token = randomHex(10);
  await db
    .prepare(
      `INSERT INTO pending_confirmations (token, admin_discord_id, action, payload_json, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(token, adminDiscordId, action, JSON.stringify(payload), nowMs + ttlMs)
    .run();
  return token;
}

export async function consumePendingConfirmation(
  db: D1Like,
  token: string,
  adminDiscordId: string,
  action: string,
  nowMs = Date.now()
): Promise<Record<string, unknown> | null> {
  const row = await db
    .prepare(
      `DELETE FROM pending_confirmations
       WHERE token = ? AND admin_discord_id = ? AND action = ? AND expires_at > ?
       RETURNING payload_json`
    )
    .bind(token, adminDiscordId, action, nowMs)
    .first<{ payload_json: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Unbiased rejection-sampled integer in [minInclusive, maxInclusive] using CSPRNG.
 */
export function randomInt(minInclusive: number, maxInclusive: number): number {
  const min = Math.ceil(minInclusive);
  const max = Math.floor(maxInclusive);
  if (max < min) throw new RangeError(`Invalid randomInt bounds: ${min}..${max}`);
  const range = max - min + 1;
  if (range === 1) return min;
  if (range > 0xffffffff) throw new RangeError('randomInt range exceeds 32-bit unsigned span');

  const maxValid = Math.floor(0x1_0000_0000 / range) * range;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxValid) {
      return min + (buf[0] % range);
    }
  }
}

export function shuffleCopy<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function parsePositiveInt(raw: unknown, max = 1_000_000_000): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (!Number.isSafeInteger(n) || n <= 0 || n > max) return null;
  return n;
}

export function sanitizeText(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}
