import type { D1Like, D1PreparedLike } from '../../../cloudflare/d1Types';
import {
  ensurePlayerInitialized,
  randomHex,
  resolveCanonicalOwner,
  utcDayKey,
} from '../../../cloudflare/ranchSync';
import { computeDailyReward } from '../../../shared/gameRules';
import type {
  BotEnv,
  DiscordUserPayload,
  PlayerProfileRow,
  PlayerWalletRow,
  TransactionRow,
} from '../types';
import { enqueueLogOutbox, getFeatureConfig } from './config';

export interface WalletMutationParams {
  owner: string;
  type: string;
  deltaCoins?: number;
  deltaEscrow?: number;
  source: string;
  refId?: string | null;
  idempotencyKey: string;
  meta?: Record<string, unknown>;
  nextDailyStreak?: number;
  nextLastDailyAt?: number;
  nowMs?: number;
  extraStmts?: D1PreparedLike[];
  guardCheck?: () => Promise<string | null>;
  guardSql?: { sql: string; binds: unknown[] };
}

export type WalletMutationResult =
  | {
      ok: true;
      idempotentHit: boolean;
      beforeCoins: number;
      afterCoins: number;
      beforeEscrow: number;
      afterEscrow: number;
      walletSeq: number;
      txId: string;
    }
  | {
      ok: false;
      reason: 'wallet_missing' | 'insufficient_funds' | 'insufficient_escrow' | 'conflict' | 'guard_failed';
      availableCoins?: number;
      guardReason?: string;
    };

/**
 * Ensures Discord user has initialized player_profiles + player_wallets and detects profile metadata changes.
 */
export async function syncDiscordUserProfile(
  db: D1Like,
  user: DiscordUserPayload,
  env?: BotEnv,
  nowMs = Date.now()
): Promise<{
  owner: string;
  profile: PlayerProfileRow;
  wallet: PlayerWalletRow;
  isFirstRegistration: boolean;
}> {
  const prevRow = await db
    .prepare('SELECT owner, username, global_name, avatar_hash FROM player_profiles WHERE discord_id = ?')
    .bind(user.id)
    .first<{
      owner: string;
      username: string;
      global_name: string | null;
      avatar_hash: string | null;
    }>();

  const init = await ensurePlayerInitialized(db, {
    owner: prevRow?.owner ?? `discord:${user.id}`,
    discordId: user.id,
    username: user.username ?? 'Rancher',
    globalName: user.global_name ?? null,
    avatarHash: user.avatar ?? null,
    now: nowMs,
    grantStarterIfRanch: false,
  });

  if (init.firstRegistration) {
    await enqueueLogOutbox(db, {
      category: 'registrations',
      dedupeKey: `reg:${init.owner}`,
      payload: {
        kind: 'registration',
        owner: init.owner,
        discordId: user.id,
        username: user.username ?? 'Rancher',
        globalName: user.global_name ?? null,
        avatarHash: user.avatar ?? null,
        timestamp: nowMs,
      },
      nowMs,
    });
  } else if (
    prevRow &&
    ((user.username && prevRow.username !== user.username) ||
      (user.global_name !== undefined && prevRow.global_name !== user.global_name) ||
      (user.avatar !== undefined && prevRow.avatar_hash !== user.avatar))
  ) {
    await enqueueLogOutbox(db, {
      category: 'accounts',
      dedupeKey: `acct_meta:${init.owner}:${user.username ?? ''}:${user.avatar ?? ''}:${Math.floor(nowMs / 60_000)}`,
      payload: {
        kind: 'profile_updated',
        owner: init.owner,
        discordId: user.id,
        previousUsername: prevRow.username,
        newUsername: user.username ?? prevRow.username,
        avatarHash: user.avatar ?? prevRow.avatar_hash,
        timestamp: nowMs,
      },
      nowMs,
    });
  }

  // Optional RPC ping to game worker when deployed with Service Binding
  if (env?.RANCH_SYNC && init.firstRegistration) {
    try {
      await env.RANCH_SYNC.ensurePlayer(user.id, user.username, user.avatar ?? undefined);
    } catch {
      // D1 already holds authoritative record synchronously
    }
  }

  const bundle = await loadPlayerBundle(db, init.owner);
  if (!bundle) {
    throw new Error(`Player bundle unavailable after initialization for ${init.owner}`);
  }
  return { ...bundle, owner: init.owner, isFirstRegistration: init.firstRegistration };
}

export async function loadPlayerBundle(
  db: D1Like,
  ownerOrDiscordId: string
): Promise<{ profile: PlayerProfileRow; wallet: PlayerWalletRow } | null> {
  const canonical =
    ownerOrDiscordId.includes(':')
      ? await resolveCanonicalOwner(db, ownerOrDiscordId)
      : await resolveCanonicalOwner(db, `discord:${ownerOrDiscordId}`);

  const [profile, wallet] = await Promise.all([
    db.prepare('SELECT * FROM player_profiles WHERE owner = ?').bind(canonical).first<PlayerProfileRow>(),
    db.prepare('SELECT * FROM player_wallets WHERE owner = ?').bind(canonical).first<PlayerWalletRow>(),
  ]);

  if (!profile || !wallet) return null;
  return { profile, wallet };
}

/**
 * Atomic CAS + single-SQL-transaction wallet mutation with strict idempotency protection.
 */
export async function applyWalletMutation(
  db: D1Like,
  params: WalletMutationParams
): Promise<WalletMutationResult> {
  const now = params.nowMs ?? Date.now();
  const deltaCoins = Math.trunc(params.deltaCoins ?? 0);
  const deltaEscrow = Math.trunc(params.deltaEscrow ?? 0);

  const existingTx = await db
    .prepare('SELECT * FROM transactions WHERE idempotency_key = ?')
    .bind(params.idempotencyKey)
    .first<TransactionRow>();

  if (existingTx) {
    const w = await db
      .prepare('SELECT wallet_seq FROM player_wallets WHERE owner = ?')
      .bind(params.owner)
      .first<{ wallet_seq: number }>();
    return {
      ok: true,
      idempotentHit: true,
      beforeCoins: existingTx.before_coins,
      afterCoins: existingTx.after_coins,
      beforeEscrow: existingTx.before_escrow,
      afterEscrow: existingTx.after_escrow,
      walletSeq: w?.wallet_seq ?? 0,
      txId: existingTx.id,
    };
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (params.guardCheck) {
      const failure = await params.guardCheck();
      if (failure) {
        return { ok: false, reason: 'guard_failed', guardReason: failure };
      }
    }

    const wallet = await db
      .prepare(
        'SELECT coins, escrow_coins, wallet_seq, daily_streak, last_daily_at FROM player_wallets WHERE owner = ?'
      )
      .bind(params.owner)
      .first<{
        coins: number;
        escrow_coins: number;
        wallet_seq: number;
        daily_streak: number;
        last_daily_at: number;
      }>();

    if (!wallet) return { ok: false, reason: 'wallet_missing' };

    const afterCoins = wallet.coins + deltaCoins;
    const afterEscrow = wallet.escrow_coins + deltaEscrow;
    if (afterCoins < 0) {
      return { ok: false, reason: 'insufficient_funds', availableCoins: wallet.coins };
    }
    if (afterEscrow < 0) {
      return { ok: false, reason: 'insufficient_escrow', availableCoins: wallet.escrow_coins };
    }

    const txId = randomHex(12);
    const earnPart = deltaCoins > 0 ? deltaCoins : 0;
    const spendPart = deltaCoins < 0 ? -deltaCoins : 0;

    const guardClause = params.guardSql ? ` AND (${params.guardSql.sql})` : '';
    const guardBinds = params.guardSql ? params.guardSql.binds : [];

    const stmtUpdate = db
      .prepare(
        `UPDATE player_wallets SET
           coins = coins + ?,
           escrow_coins = escrow_coins + ?,
           wallet_seq = wallet_seq + 1,
           total_earned = total_earned + ?,
           total_spent = total_spent + ?,
           daily_streak = COALESCE(?, daily_streak),
           last_daily_at = COALESCE(?, last_daily_at),
           updated_at = ?
         WHERE owner = ?
           AND wallet_seq = ?
           AND coins + ? >= 0
           AND escrow_coins + ? >= 0
           AND NOT EXISTS (SELECT 1 FROM transactions WHERE idempotency_key = ?)${guardClause}`
      )
      .bind(
        deltaCoins,
        deltaEscrow,
        earnPart,
        spendPart,
        params.nextDailyStreak ?? null,
        params.nextLastDailyAt ?? null,
        now,
        params.owner,
        wallet.wallet_seq,
        deltaCoins,
        deltaEscrow,
        params.idempotencyKey,
        ...guardBinds
      );

    const stmtTx = db
      .prepare(
        `INSERT INTO transactions (
           id, owner, type, delta, before_coins, after_coins,
           before_escrow, after_escrow, source, ref_id, idempotency_key, meta_json, created_at
         )
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE (SELECT changes()) = 1`
      )
      .bind(
        txId,
        params.owner,
        params.type,
        deltaCoins,
        wallet.coins,
        afterCoins,
        wallet.escrow_coins,
        afterEscrow,
        params.source,
        params.refId ?? null,
        params.idempotencyKey,
        params.meta ? JSON.stringify(params.meta) : null,
        now
      );

    const batchStmts = [stmtUpdate, stmtTx, ...(params.extraStmts ?? [])];
    const results = await db.batch(batchStmts);
    if ((results[0]?.meta?.changes ?? 0) === 1 && (results[1]?.meta?.changes ?? 0) === 1) {
      return {
        ok: true,
        idempotentHit: false,
        beforeCoins: wallet.coins,
        afterCoins,
        beforeEscrow: wallet.escrow_coins,
        afterEscrow,
        walletSeq: wallet.wallet_seq + 1,
        txId,
      };
    }

    const racedTx = await db
      .prepare('SELECT * FROM transactions WHERE idempotency_key = ?')
      .bind(params.idempotencyKey)
      .first<TransactionRow>();
    if (racedTx) {
      return {
        ok: true,
        idempotentHit: true,
        beforeCoins: racedTx.before_coins,
        afterCoins: racedTx.after_coins,
        beforeEscrow: racedTx.before_escrow,
        afterEscrow: racedTx.after_escrow,
        walletSeq: wallet.wallet_seq + 1,
        txId: racedTx.id,
      };
    }
  }

  return { ok: false, reason: 'conflict' };
}

export const DAILY_COOLDOWN_MS = 20 * 3600 * 1000;
export const DAILY_STREAK_GRACE_MS = 48 * 3600 * 1000;

export async function claimDailyBonus(
  db: D1Like,
  user: DiscordUserPayload,
  nowMs = Date.now()
): Promise<
  | {
      ok: true;
      coinsAwarded: number;
      streakBonus: number;
      streak: number;
      newBalance: number;
      nextDailyAt: number;
    }
  | {
      ok: false;
      reason: 'disabled' | 'cooldown' | 'conflict';
      message: string;
      nextDailyAt?: number;
    }
> {
  const features = await getFeatureConfig(db);
  if (features.maintenance) {
    return { ok: false, reason: 'disabled', message: features.maintenanceReason };
  }
  if (!features.economyDaily) {
    return { ok: false, reason: 'disabled', message: 'Daily check-ins are temporarily paused by ranch administrators.' };
  }

  const bundle = await syncDiscordUserProfile(db, user, undefined, nowMs);
  const { profile, wallet, owner } = bundle;
  const elapsed = nowMs - wallet.last_daily_at;
  if (wallet.last_daily_at > 0 && elapsed < DAILY_COOLDOWN_MS) {
    const nextAt = wallet.last_daily_at + DAILY_COOLDOWN_MS;
    return {
      ok: false,
      reason: 'cooldown',
      nextDailyAt: nextAt,
      message: `Already collected today's chore stipends. Next check-in available <t:${Math.ceil(nextAt / 1000)}:R>.`,
    };
  }

  const nextStreak =
    wallet.last_daily_at > 0 && elapsed <= DAILY_STREAK_GRACE_MS ? wallet.daily_streak + 1 : 1;
  const reward = computeDailyReward(profile.level, nextStreak);
  const dayKey = utcDayKey(nowMs);
  const idempotencyKey = `daily:${owner}:${dayKey}`;

  const res = await applyWalletMutation(db, {
    owner,
    type: 'daily',
    deltaCoins: reward.coins,
    source: 'discord_daily',
    refId: dayKey,
    idempotencyKey,
    meta: { level: profile.level, streak: nextStreak, streakBonus: reward.streakBonus },
    nextDailyStreak: nextStreak,
    nextLastDailyAt: nowMs,
    nowMs,
  });

  if (!res.ok) {
    return { ok: false, reason: 'conflict', message: 'Could not claim daily stipend right now. Please try again.' };
  }

  if (!res.idempotentHit) {
    await enqueueLogOutbox(db, {
      category: 'economy',
      dedupeKey: `tx:${idempotencyKey}`,
      payload: {
        kind: 'daily_claim',
        owner,
        discordId: user.id,
        username: profile.username,
        avatarHash: profile.avatar_hash,
        delta: reward.coins,
        afterCoins: res.afterCoins,
        streak: nextStreak,
        timestamp: nowMs,
      },
      nowMs,
    });
  }

  return {
    ok: true,
    coinsAwarded: reward.coins,
    streakBonus: reward.streakBonus,
    streak: nextStreak,
    newBalance: res.afterCoins,
    nextDailyAt: nowMs + DAILY_COOLDOWN_MS,
  };
}

export async function getTransactionsPage(
  db: D1Like,
  owner: string,
  page = 1,
  pageSize = 8
): Promise<{ rows: TransactionRow[]; page: number; totalPages: number; totalCount: number }> {
  const safePage = Math.max(1, Math.floor(page));
  const offset = (safePage - 1) * pageSize;

  const [countRow, listRes] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS cnt FROM transactions WHERE owner = ?').bind(owner).first<{ cnt: number }>(),
    db
      .prepare('SELECT * FROM transactions WHERE owner = ? ORDER BY created_at DESC LIMIT ? OFFSET ?')
      .bind(owner, pageSize, offset)
      .all<TransactionRow>(),
  ]);

  const totalCount = Number(countRow?.cnt ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  return {
    rows: listRes.results ?? [],
    page: Math.min(safePage, totalPages),
    totalPages,
    totalCount,
  };
}

export interface LeaderboardEntry {
  owner: string;
  discord_id: string | null;
  username: string;
  global_name: string | null;
  coins: number;
  level: number;
  xp: number;
  animal_count: number;
  plot_count: number;
}

export async function getLeaderboard(
  db: D1Like,
  metric: 'coins' | 'level' | 'animals' = 'coins',
  limit = 10
): Promise<LeaderboardEntry[]> {
  const orderBy =
    metric === 'level'
      ? 'p.level DESC, p.xp DESC, w.coins DESC'
      : metric === 'animals'
        ? 'p.animal_count DESC, p.level DESC, w.coins DESC'
        : 'w.coins DESC, p.level DESC, p.xp DESC';

  const res = await db
    .prepare(
      `SELECT p.owner, p.discord_id, p.username, p.global_name, w.coins, p.level, p.xp, p.animal_count, p.plot_count
       FROM player_profiles p
       JOIN player_wallets w ON w.owner = p.owner
       ORDER BY ${orderBy}
       LIMIT ?`
    )
    .bind(Math.max(1, Math.min(20, limit)))
    .all<LeaderboardEntry>();

  return res.results ?? [];
}
