import {
  ensurePlayerInitialized,
  gunzipJson,
  gzipJson,
  randomHex,
  resolveCanonicalOwner,
  sha256Hex,
  utcDayKey,
  utcMonthKey,
  type AppliedDeliveryNotice,
} from './ranchSync';
import type { D1Like, D1PreparedLike } from './d1Types';

export interface ActivityStartInput {
  owner: string;
  discordId?: string | null;
  username?: string | null;
  globalName?: string | null;
  avatarHash?: string | null;
  source: 'discord' | 'web';
  clientVersion?: string;
  now: number;
}

export async function isMaintenanceActive(db: D1Like, discordId?: string | null): Promise<{ active: boolean; reason: string }> {
  const row = await db
    .prepare("SELECT value_json FROM bot_config WHERE key = 'features'")
    .first<{ value_json: string }>();
  if (!row) return { active: false, reason: '' };
  try {
    const parsed = JSON.parse(row.value_json) as { maintenance?: boolean; maintenanceReason?: string };
    if (!parsed.maintenance) return { active: false, reason: '' };
    if (discordId) {
      const admin = await db
        .prepare('SELECT discord_id FROM bot_admins WHERE discord_id = ?')
        .bind(discordId)
        .first();
      if (admin) return { active: false, reason: '' };
    }
    return { active: true, reason: parsed.maintenanceReason || 'Scheduled maintenance in progress.' };
  } catch {
    return { active: false, reason: '' };
  }
}

export async function loadInitialRanchForClient(
  db: D1Like,
  opts: {
    actorOwner: string;
    discordId?: string | null;
    username?: string | null;
    globalName?: string | null;
    avatarHash?: string | null;
    now: number;
  }
): Promise<{ revision: number; data: Record<string, string>; walletSeq: number; serverCoins: number; canonicalOwner: string }> {
  const canonicalOwner = await resolveCanonicalOwner(db, opts.actorOwner);
  await ensurePlayerInitialized(db, {
    owner: canonicalOwner,
    discordId: opts.discordId,
    username: opts.username,
    globalName: opts.globalName,
    avatarHash: opts.avatarHash,
    now: opts.now,
    grantStarterIfRanch: false,
  });

  const row = await db
    .prepare('SELECT revision, data FROM ranches WHERE owner = ?')
    .bind(canonicalOwner)
    .first<{ revision: number; data: ArrayBuffer | number[] }>();

  const wallet = await db
    .prepare('SELECT coins, wallet_seq, last_synced_client_coins FROM player_wallets WHERE owner = ?')
    .bind(canonicalOwner)
    .first<{ coins: number; wallet_seq: number; last_synced_client_coins: number }>();

  const serverCoins = wallet?.coins ?? 0;
  const walletSeq = wallet?.wallet_seq ?? 1;

  if (!row) {
    return { revision: 0, data: {}, walletSeq, serverCoins, canonicalOwner };
  }

  const data = await gunzipJson<Record<string, string>>(row.data);
  // Inject authoritative server coins into loaded save snapshot and update sync cursor
  if (data.sunmeadow_ranch_save_v3) {
    try {
      const saveObj = JSON.parse(data.sunmeadow_ranch_save_v3) as Record<string, unknown>;
      if (saveObj && typeof saveObj === 'object') {
        saveObj.coins = serverCoins;
        data.sunmeadow_ranch_save_v3 = JSON.stringify(saveObj);
      }
    } catch {
      // Preserve raw string if corrupt
    }
  }

  if (wallet && wallet.last_synced_client_coins !== serverCoins) {
    await db
      .prepare('UPDATE player_wallets SET last_synced_client_coins = ?, updated_at = ? WHERE owner = ?')
      .bind(serverCoins, opts.now, canonicalOwner)
      .run();
  }

  return { revision: row.revision, data, walletSeq, serverCoins, canonicalOwner };
}

export async function startActivitySession(db: D1Like, input: ActivityStartInput) {
  const canonicalOwner = await resolveCanonicalOwner(db, input.owner);
  const maint = await isMaintenanceActive(db, input.discordId);
  if (maint.active) {
    return { maintenance: true as const, reason: maint.reason };
  }

  const init = await ensurePlayerInitialized(db, {
    owner: canonicalOwner,
    discordId: input.discordId,
    username: input.username,
    globalName: input.globalName,
    avatarHash: input.avatarHash,
    now: input.now,
    grantStarterIfRanch: false,
  });

  // Close any stale/unclosed prior session cleanly without emitting duplicate leave logs
  const prior = await db
    .prepare(
      `SELECT session_id, started_at, open_logged, close_logged
       FROM activity_sessions
       WHERE owner = ? AND ended_at IS NULL`
    )
    .bind(canonicalOwner)
    .all<{ session_id: string; started_at: number; open_logged: number; close_logged: number }>();

  const stmts: D1PreparedLike[] = [];
  for (const prev of prior.results ?? []) {
    const durationSec = Math.max(0, Math.round((input.now - prev.started_at) / 1000));
    stmts.push(
      db
        .prepare(
          `UPDATE activity_sessions
           SET ended_at = ?, duration_sec = ?, close_reason = 'replaced', close_logged = 1
           WHERE session_id = ? AND ended_at IS NULL`
        )
        .bind(input.now, durationSec, prev.session_id)
    );
    if (prev.open_logged === 1 && prev.close_logged === 0) {
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
             VALUES (?, 'sessions', ?, ?, ?)`
          )
          .bind(
            randomHex(12),
            `end:${prev.session_id}`,
            JSON.stringify({
              event: 'session_end',
              owner: canonicalOwner,
              discordId: input.discordId ?? (canonicalOwner.startsWith('discord:') ? canonicalOwner.slice(8) : null),
              sessionId: prev.session_id,
              durationSec,
              reason: 'replaced',
              timestamp: input.now,
            }),
            input.now
          )
      );
    }
  }

  const sessionId = crypto.randomUUID();
  const [profile, prevSessionRow] = await Promise.all([
    db
      .prepare('SELECT username, global_name, avatar_hash, last_active_at, level FROM player_profiles WHERE owner = ?')
      .bind(canonicalOwner)
      .first<{ username: string; global_name: string | null; avatar_hash: string | null; last_active_at: number; level: number }>(),
    db
      .prepare('SELECT 1 AS has_prior FROM activity_sessions WHERE owner = ? LIMIT 1')
      .bind(canonicalOwner)
      .first<{ has_prior: number }>(),
  ]);

  const isReturning = Boolean(prevSessionRow);
  const dayKey = utcDayKey(input.now);
  const monthKey = utcMonthKey(input.now);

  stmts.push(
    db
      .prepare(
        `INSERT INTO activity_sessions (
           session_id, owner, discord_id, source, started_at, last_heartbeat_at,
           open_logged, close_logged, client_version
         ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)`
      )
      .bind(
        sessionId,
        canonicalOwner,
        input.discordId ?? (canonicalOwner.startsWith('discord:') ? canonicalOwner.slice(8) : null),
        input.source,
        input.now,
        input.now,
        input.clientVersion ?? 'web'
      ),
    db
      .prepare('UPDATE player_profiles SET last_active_at = ? WHERE owner = ?')
      .bind(input.now, canonicalOwner),
    db
      .prepare(
        `INSERT INTO activity_presence (period_type, period_key, owner, first_at, last_at)
         VALUES ('day', ?, ?, ?, ?)
         ON CONFLICT(period_type, period_key, owner) DO UPDATE SET last_at = excluded.last_at`
      )
      .bind(dayKey, canonicalOwner, input.now, input.now),
    db
      .prepare(
        `INSERT INTO activity_presence (period_type, period_key, owner, first_at, last_at)
         VALUES ('month', ?, ?, ?, ?)
         ON CONFLICT(period_type, period_key, owner) DO UPDATE SET last_at = excluded.last_at`
      )
      .bind(monthKey, canonicalOwner, input.now, input.now),
    db
      .prepare(
        `INSERT OR IGNORE INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
         VALUES (?, 'sessions', ?, ?, ?)`
      )
      .bind(
        randomHex(12),
        `start:${sessionId}`,
        JSON.stringify({
          event: isReturning ? 'session_returning' : 'session_start',
          owner: canonicalOwner,
          discordId: input.discordId ?? (canonicalOwner.startsWith('discord:') ? canonicalOwner.slice(8) : null),
          username: profile?.username ?? input.username ?? 'Rancher',
          globalName: profile?.global_name ?? input.globalName ?? null,
          avatarHash: profile?.avatar_hash ?? input.avatarHash ?? null,
          level: profile?.level ?? 1,
          sessionId,
          source: input.source,
          timestamp: input.now,
        }),
        input.now
      )
  );

  await db.batch(stmts);
  return {
    maintenance: false as const,
    sessionId,
    owner: canonicalOwner,
    coins: init.coins,
    walletSeq: init.walletSeq,
  };
}

export async function heartbeatActivitySession(
  db: D1Like,
  opts: { owner: string; sessionId: string; now: number }
) {
  const canonicalOwner = await resolveCanonicalOwner(db, opts.owner);
  const res = await db
    .prepare(
      `UPDATE activity_sessions
       SET last_heartbeat_at = ?, duration_sec = MAX(0, (? - started_at) / 1000)
       WHERE session_id = ? AND owner = ? AND ended_at IS NULL`
    )
    .bind(opts.now, opts.now, opts.sessionId, canonicalOwner)
    .run();

  if (!res.meta?.changes) {
    return { active: false as const };
  }

  const dayKey = utcDayKey(opts.now);
  const monthKey = utcMonthKey(opts.now);
  await db.batch([
    db.prepare('UPDATE player_profiles SET last_active_at = ? WHERE owner = ?').bind(opts.now, canonicalOwner),
    db
      .prepare(
        `INSERT INTO activity_presence (period_type, period_key, owner, first_at, last_at)
         VALUES ('day', ?, ?, ?, ?)
         ON CONFLICT(period_type, period_key, owner) DO UPDATE SET last_at = excluded.last_at`
      )
      .bind(dayKey, canonicalOwner, opts.now, opts.now),
    db
      .prepare(
        `INSERT INTO activity_presence (period_type, period_key, owner, first_at, last_at)
         VALUES ('month', ?, ?, ?, ?)
         ON CONFLICT(period_type, period_key, owner) DO UPDATE SET last_at = excluded.last_at`
      )
      .bind(monthKey, canonicalOwner, opts.now, opts.now),
  ]);

  const wallet = await db
    .prepare('SELECT coins, wallet_seq FROM player_wallets WHERE owner = ?')
    .bind(canonicalOwner)
    .first<{ coins: number; wallet_seq: number }>();

  const pendingRow = await db
    .prepare("SELECT COUNT(*) AS cnt FROM ranch_deliveries WHERE owner = ? AND status = 'pending'")
    .bind(canonicalOwner)
    .first<{ cnt: number }>();

  return {
    active: true as const,
    serverCoins: wallet?.coins ?? 0,
    walletSeq: wallet?.wallet_seq ?? 1,
    pendingDeliveryCount: Number(pendingRow?.cnt ?? 0),
  };
}

export async function endActivitySession(
  db: D1Like,
  opts: { owner: string; sessionId: string; now: number; reason?: 'explicit' | 'timeout' }
): Promise<{ closed: boolean; durationSec: number }> {
  const canonicalOwner = await resolveCanonicalOwner(db, opts.owner);
  const reason = opts.reason ?? 'explicit';

  const row = await db
    .prepare(
      `SELECT session_id, discord_id, started_at, open_logged, close_logged
       FROM activity_sessions
       WHERE session_id = ? AND owner = ? AND ended_at IS NULL`
    )
    .bind(opts.sessionId, canonicalOwner)
    .first<{ session_id: string; discord_id: string | null; started_at: number; open_logged: number; close_logged: number }>();

  if (!row) return { closed: false, durationSec: 0 };

  const durationSec = Math.max(0, Math.round((opts.now - row.started_at) / 1000));
  const upd = await db
    .prepare(
      `UPDATE activity_sessions
       SET ended_at = ?, duration_sec = ?, close_reason = ?, close_logged = 1
       WHERE session_id = ? AND ended_at IS NULL AND close_logged = 0`
    )
    .bind(opts.now, durationSec, reason, row.session_id)
    .run();

  if (!upd.meta?.changes) return { closed: false, durationSec: 0 };

  const prof = await db
    .prepare('SELECT username, global_name, avatar_hash FROM player_profiles WHERE owner = ?')
    .bind(canonicalOwner)
    .first<{ username: string; global_name: string | null; avatar_hash: string | null }>();

  const stmts: D1PreparedLike[] = [
    db
      .prepare('UPDATE player_profiles SET last_active_at = ?, total_play_seconds = total_play_seconds + ? WHERE owner = ?')
      .bind(opts.now, durationSec, canonicalOwner),
  ];

  if (row.open_logged === 1 && row.close_logged === 0) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
           VALUES (?, 'sessions', ?, ?, ?)`
        )
        .bind(
          randomHex(12),
          `end:${row.session_id}`,
          JSON.stringify({
            event: 'session_end',
            owner: canonicalOwner,
            discordId: row.discord_id,
            username: prof?.username ?? 'Rancher',
            globalName: prof?.global_name ?? null,
            avatarHash: prof?.avatar_hash ?? null,
            sessionId: row.session_id,
            durationSec,
            reason,
            timestamp: opts.now,
          }),
          opts.now
        )
    );
  }

  await db.batch(stmts);
  return { closed: true, durationSec };
}

export async function recordPlayerMilestone(
  db: D1Like,
  opts: { owner: string; milestoneKey: string; label: string; detail: string; now: number }
): Promise<{ recorded: boolean }> {
  const canonicalOwner = await resolveCanonicalOwner(db, opts.owner);
  const safeKey = opts.milestoneKey.replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 64);
  if (!safeKey) return { recorded: false };

  const prof = await db
    .prepare('SELECT discord_id, username, avatar_hash, milestones_json FROM player_profiles WHERE owner = ?')
    .bind(canonicalOwner)
    .first<{ discord_id: string | null; username: string; avatar_hash: string | null; milestones_json: string }>();
  if (!prof) return { recorded: false };

  let existing: string[] = [];
  try {
    existing = JSON.parse(prof.milestones_json) as string[];
  } catch {
    existing = [];
  }
  if (existing.includes(safeKey)) return { recorded: false };

  const updated = [...existing, safeKey].slice(-100);
  await db.batch([
    db
      .prepare('UPDATE player_profiles SET milestones_json = ?, last_active_at = ? WHERE owner = ?')
      .bind(JSON.stringify(updated), opts.now, canonicalOwner),
    db
      .prepare(
        `INSERT OR IGNORE INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
         VALUES (?, 'milestones', ?, ?, ?)`
      )
      .bind(
        randomHex(12),
        `ms:${canonicalOwner}:${safeKey}`,
        JSON.stringify({
          event: 'milestone',
          owner: canonicalOwner,
          discordId: prof.discord_id,
          username: prof.username,
          avatarHash: prof.avatar_hash,
          milestoneKey: safeKey,
          label: opts.label.slice(0, 120),
          detail: opts.detail.slice(0, 280),
          timestamp: opts.now,
        }),
        opts.now
      ),
  ]);
  return { recorded: true };
}

export async function createWebLinkCode(db: D1Like, webOwner: string, now: number): Promise<{ code: string; expiresAt: number }> {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rawBytes = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(rawBytes, (b) => alphabet[b % alphabet.length]).join('');
  const digest = await sha256Hex(code);
  const expiresAt = now + 10 * 60_000;

  await db.batch([
    db.prepare('DELETE FROM link_codes WHERE expires_at <= ? OR web_owner = ?').bind(now, webOwner),
    db
      .prepare('INSERT INTO link_codes (code_digest, web_owner, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .bind(digest, webOwner, expiresAt, now),
  ]);
  return { code, expiresAt };
}

export async function redeemWebLinkCode(
  db: D1Like,
  opts: { discordId: string; username?: string | null; avatarHash?: string | null; code: string; now: number }
): Promise<{ ok: true; mergedCoins: number; targetOwner: string } | { ok: false; error: string }> {
  const normalized = opts.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length !== 8) return { ok: false, error: 'Invalid link code format.' };
  const digest = await sha256Hex(normalized);

  const row = await db
    .prepare('SELECT code_digest, web_owner, expires_at, used_by_discord_id FROM link_codes WHERE code_digest = ?')
    .bind(digest)
    .first<{ code_digest: string; web_owner: string; expires_at: number; used_by_discord_id: string | null }>();

  if (!row || row.used_by_discord_id || row.expires_at <= opts.now) {
    return { ok: false, error: 'Link code is invalid or expired.' };
  }

  const targetOwner = `discord:${opts.discordId}`;
  const alreadyLinked = await db
    .prepare('SELECT owner FROM player_profiles WHERE web_owner = ?')
    .bind(row.web_owner)
    .first<{ owner: string }>();
  if (alreadyLinked && alreadyLinked.owner !== targetOwner) {
    return { ok: false, error: 'That web ranch is already linked to another Discord account.' };
  }

  // Mark code redeemed atomically first so concurrent redeems fail cleanly
  const mark = await db
    .prepare(
      'UPDATE link_codes SET used_by_discord_id = ? WHERE code_digest = ? AND used_by_discord_id IS NULL AND expires_at > ?'
    )
    .bind(opts.discordId, digest, opts.now)
    .run();
  if (!mark.meta?.changes) return { ok: false, error: 'Link code was already used.' };

  const webRanch = await db
    .prepare('SELECT revision, data FROM ranches WHERE owner = ?')
    .bind(row.web_owner)
    .first<{ revision: number; data: ArrayBuffer | number[] }>();
  const discordRanch = await db
    .prepare('SELECT revision FROM ranches WHERE owner = ?')
    .bind(targetOwner)
    .first<{ revision: number }>();

  await ensurePlayerInitialized(db, {
    owner: targetOwner,
    discordId: opts.discordId,
    username: opts.username,
    avatarHash: opts.avatarHash,
    now: opts.now,
    grantStarterIfRanch: false,
  });

  // Ensure web ranch wallet is initialized too so coins reconcile fairly without double starter bonus
  await ensurePlayerInitialized(db, { owner: row.web_owner, now: opts.now, grantStarterIfRanch: false });

  const webWallet = await db
    .prepare('SELECT coins FROM player_wallets WHERE owner = ?')
    .bind(row.web_owner)
    .first<{ coins: number }>();
  const discordWallet = await db
    .prepare('SELECT coins, starter_granted FROM player_wallets WHERE owner = ?')
    .bind(targetOwner)
    .first<{ coins: number; starter_granted: number }>();

  const stmts: D1PreparedLike[] = [];
  let finalCoins = discordWallet?.coins ?? 0;

  if (!discordRanch && webRanch) {
    // Move existing web save into discord:<id> seamlessly
    const webCoins = webWallet?.coins ?? 0;
    finalCoins = webCoins + (discordWallet?.coins ?? 0);
    const parsedData = await gunzipJson<Record<string, string>>(webRanch.data);
    if (parsedData.sunmeadow_ranch_save_v3) {
      const saveObj = JSON.parse(parsedData.sunmeadow_ranch_save_v3) as Record<string, unknown>;
      saveObj.coins = finalCoins;
      parsedData.sunmeadow_ranch_save_v3 = JSON.stringify(saveObj);
    }
    const recompressed = await gzipJson(parsedData);
    stmts.push(
      db.prepare('INSERT OR REPLACE INTO ranches VALUES (?, ?, ?, ?)').bind(targetOwner, webRanch.revision, recompressed, opts.now),
      db
        .prepare(
          'UPDATE player_wallets SET coins = ?, starter_granted = 1, last_synced_client_coins = ?, wallet_seq = wallet_seq + 1, updated_at = ? WHERE owner = ?'
        )
        .bind(finalCoins, finalCoins, opts.now, targetOwner),
      db.prepare('UPDATE player_wallets SET coins = 0, updated_at = ? WHERE owner = ?').bind(opts.now, row.web_owner)
    );
  }

  stmts.push(
    db
      .prepare('UPDATE player_profiles SET web_owner = ?, last_active_at = ? WHERE owner = ?')
      .bind(row.web_owner, opts.now, targetOwner),
    db
      .prepare(
        `INSERT OR IGNORE INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
         VALUES (?, 'accounts', ?, ?, ?)`
      )
      .bind(
        randomHex(12),
        `link:${targetOwner}:${digest}`,
        JSON.stringify({
          event: 'account_link',
          owner: targetOwner,
          discordId: opts.discordId,
          username: opts.username ?? 'Rancher',
          avatarHash: opts.avatarHash ?? null,
          webOwner: row.web_owner,
          mergedCoins: finalCoins,
          timestamp: opts.now,
        }),
        opts.now
      )
  );

  await db.batch(stmts);
  return { ok: true, mergedCoins: finalCoins, targetOwner };
}

export async function logBackendError(
  db: D1Like,
  opts: { source: string; code: string; message: string; context?: Record<string, unknown>; now: number }
): Promise<void> {
  const errId = randomHex(12);
  const safeMsg = opts.message.slice(0, 400);
  const ctxStr = opts.context ? JSON.stringify(opts.context).slice(0, 1200) : null;
  await db.batch([
    db
      .prepare('INSERT INTO error_logs (id, source, code, message, context_json, notified, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)')
      .bind(errId, opts.source, opts.code, safeMsg, ctxStr, opts.now),
    db
      .prepare(
        `INSERT OR IGNORE INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
         VALUES (?, 'errors', ?, ?, ?)`
      )
      .bind(
        randomHex(12),
        `err:${errId}`,
        JSON.stringify({
          event: 'backend_error',
          errorId: errId,
          source: opts.source,
          code: opts.code,
          message: safeMsg,
          timestamp: opts.now,
        }),
        opts.now
      ),
  ]);
}
