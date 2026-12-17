import type { D1Like } from '../../../cloudflare/d1Types';
import { randomHex } from '../../../cloudflare/ranchSync';
import {
  FARM_JOB_SPECS,
  SHIFT_DURATIONS_MIN,
  WORKER_TIER_SPECS,
  computeWorkerShiftReward,
  levelFromXp,
  type CropId,
  type FarmWorkerId,
  type ShiftDurationMin,
} from '../../../shared/gameRules';
import type {
  DiscordUserPayload,
  PlayerProfileRow,
  PlayerWalletRow,
  WorkerShiftRow,
} from '../types';
import { enqueueLogOutbox, getFeatureConfig } from './config';
import { applyWalletMutation, syncDiscordUserProfile } from './economy';

export interface WorkerAutoRuleRow {
  owner: string;
  worker_id: FarmWorkerId;
  enabled: number;
  default_duration_min: number;
  tier: number;
  updated_at: number;
}

export interface WorkerStatsRow {
  worker_id: FarmWorkerId;
  completedShifts: number;
  totalCoins: number;
  totalXp: number;
}

export interface WorkersOverview {
  profile: PlayerProfileRow;
  wallet: PlayerWalletRow;
  hiredJobs: string[];
  activeShifts: WorkerShiftRow[];
  autoRules: Record<FarmWorkerId, WorkerAutoRuleRow | null>;
  stats: Record<FarmWorkerId, WorkerStatsRow>;
  recentHistory: WorkerShiftRow[];
}

export function computeShiftFee(
  workerId: FarmWorkerId,
  durationMin: ShiftDurationMin,
  tier: number,
  alreadyHired: boolean
): { fee: number; includesHire: boolean } {
  const blocks = Math.max(1, Math.round(durationMin / 120));
  if (workerId === 'water') {
    if (!alreadyHired) return { fee: FARM_JOB_SPECS.water.hireFee, includesHire: true };
    return { fee: 20 * blocks, includesHire: false };
  }
  if (workerId === 'harvest') {
    if (!alreadyHired) return { fee: FARM_JOB_SPECS.harvest.hireFee, includesHire: true };
    return { fee: 30 * blocks, includesHire: false };
  }
  const safeTier = Math.max(1, Math.min(3, Math.floor(tier || 1)));
  return { fee: WORKER_TIER_SPECS[safeTier].fee * blocks, includesHire: false };
}

export async function markDueShiftsReady(db: D1Like, nowMs = Date.now(), owner?: string): Promise<number> {
  const stmt = owner
    ? db
        .prepare(
          "UPDATE worker_shifts SET status = 'ready' WHERE owner = ? AND status = 'running' AND ends_at <= ?"
        )
        .bind(owner, nowMs)
    : db
        .prepare("UPDATE worker_shifts SET status = 'ready' WHERE status = 'running' AND ends_at <= ?")
        .bind(nowMs);
  const res = await stmt.run();
  return res.meta?.changes ?? 0;
}

export async function getWorkersOverview(
  db: D1Like,
  user: DiscordUserPayload,
  nowMs = Date.now()
): Promise<WorkersOverview> {
  const { profile, wallet, owner } = await syncDiscordUserProfile(db, user, undefined, nowMs);
  await markDueShiftsReady(db, nowMs, owner);

  const [shiftsRes, rulesRes, statsRes, histRes] = await Promise.all([
    db
      .prepare("SELECT * FROM worker_shifts WHERE owner = ? AND status IN ('running', 'ready') ORDER BY started_at DESC")
      .bind(owner)
      .all<WorkerShiftRow>(),
    db.prepare('SELECT * FROM worker_auto_rules WHERE owner = ?').bind(owner).all<WorkerAutoRuleRow>(),
    db
      .prepare(
        `SELECT worker_id,
                COUNT(*) AS completed_cnt,
                COALESCE(SUM(reward_coins), 0) AS total_coins,
                COALESCE(SUM(reward_xp), 0) AS total_xp
         FROM worker_shifts
         WHERE owner = ? AND status = 'collected'
         GROUP BY worker_id`
      )
      .bind(owner)
      .all<{ worker_id: FarmWorkerId; completed_cnt: number; total_coins: number; total_xp: number }>(),
    db
      .prepare(
        "SELECT * FROM worker_shifts WHERE owner = ? AND status IN ('collected', 'cancelled') ORDER BY started_at DESC LIMIT 8"
      )
      .bind(owner)
      .all<WorkerShiftRow>(),
  ]);

  let hiredJobs: string[] = [];
  try {
    hiredJobs = JSON.parse(profile.farm_jobs_json || '[]') as string[];
  } catch {
    hiredJobs = [];
  }

  const autoRules: Record<FarmWorkerId, WorkerAutoRuleRow | null> = {
    water: null,
    harvest: null,
    builders: null,
  };
  for (const r of rulesRes.results ?? []) {
    autoRules[r.worker_id] = r;
  }

  const stats: Record<FarmWorkerId, WorkerStatsRow> = {
    water: { worker_id: 'water', completedShifts: 0, totalCoins: 0, totalXp: 0 },
    harvest: { worker_id: 'harvest', completedShifts: 0, totalCoins: 0, totalXp: 0 },
    builders: { worker_id: 'builders', completedShifts: 0, totalCoins: 0, totalXp: 0 },
  };
  for (const s of statsRes.results ?? []) {
    stats[s.worker_id] = {
      worker_id: s.worker_id,
      completedShifts: Number(s.completed_cnt ?? 0),
      totalCoins: Number(s.total_coins ?? 0),
      totalXp: Number(s.total_xp ?? 0),
    };
  }

  return {
    profile,
    wallet,
    hiredJobs,
    activeShifts: shiftsRes.results ?? [],
    autoRules,
    stats,
    recentHistory: histRes.results ?? [],
  };
}

export async function startWorkerShift(
  db: D1Like,
  opts: {
    owner: string;
    discordId: string | null;
    workerId: FarmWorkerId;
    durationMin: ShiftDurationMin;
    tier?: number;
    cropId?: CropId | null;
    autoRenew?: boolean;
    idempotencySeed: string;
    nowMs?: number;
  }
): Promise<
  | { ok: true; shift: WorkerShiftRow; newBalance: number }
  | { ok: false; reason: 'disabled' | 'worker_busy' | 'insufficient_funds' | 'conflict'; message: string }
> {
  const now = opts.nowMs ?? Date.now();
  const features = await getFeatureConfig(db);
  if (features.maintenance) return { ok: false, reason: 'disabled', message: features.maintenanceReason };
  if (!features.workers) {
    return { ok: false, reason: 'disabled', message: 'Worker dispatch is currently disabled by administrators.' };
  }

  await markDueShiftsReady(db, now, opts.owner);

  const profile = await db
    .prepare('SELECT level, plot_count, farm_jobs_json, username, avatar_hash FROM player_profiles WHERE owner = ?')
    .bind(opts.owner)
    .first<{ level: number; plot_count: number; farm_jobs_json: string; username: string; avatar_hash: string | null }>();
  if (!profile) {
    return { ok: false, reason: 'conflict', message: 'Player profile missing. Run /profile first.' };
  }

  let hiredJobs: string[] = [];
  try {
    hiredJobs = JSON.parse(profile.farm_jobs_json || '[]') as string[];
  } catch {
    hiredJobs = [];
  }

  const tier = opts.workerId === 'builders' ? Math.max(1, Math.min(3, Math.floor(opts.tier ?? 1))) : 1;
  const durationMin: ShiftDurationMin = SHIFT_DURATIONS_MIN.includes(opts.durationMin) ? opts.durationMin : 120;
  const alreadyHired = opts.workerId === 'builders' ? true : hiredJobs.includes(opts.workerId);
  const { fee, includesHire } = computeShiftFee(opts.workerId, durationMin, tier, alreadyHired);
  const reward = computeWorkerShiftReward({
    workerId: opts.workerId,
    durationMin,
    tier,
    level: profile.level,
    plotCount: profile.plot_count || 9,
    cropId: opts.cropId ?? null,
  });

  const shiftId = randomHex(10);
  const endsAt = now + durationMin * 60_000;
  const summary = {
    tendedPlots: reward.tendedPlots,
    harvestedItems: reward.harvestedItems,
    cropItemId: reward.cropItemId,
    cropName: reward.cropName,
    includesHire,
  };

  const extraStmts = [
    db
      .prepare(
        `INSERT INTO worker_shifts (
           id, owner, worker_id, tier, duration_min, fee_paid, auto_renew,
           started_at, ends_at, status, reward_coins, reward_xp, summary_json
         )
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'running', ?, ?, ?
         WHERE (SELECT changes()) = 1
           AND NOT EXISTS (
             SELECT 1 FROM worker_shifts
             WHERE owner = ? AND worker_id = ? AND status IN ('running', 'ready')
           )`
      )
      .bind(
        shiftId,
        opts.owner,
        opts.workerId,
        tier,
        durationMin,
        fee,
        opts.autoRenew ? 1 : 0,
        now,
        endsAt,
        reward.rewardCoins,
        reward.rewardXp,
        JSON.stringify(summary),
        opts.owner,
        opts.workerId
      ),
  ];

  if (includesHire && (opts.workerId === 'water' || opts.workerId === 'harvest')) {
    const nextJobs = Array.from(new Set([...hiredJobs, opts.workerId]));
    extraStmts.push(
      db
        .prepare('UPDATE player_profiles SET farm_jobs_json = ? WHERE owner = ?')
        .bind(JSON.stringify(nextJobs), opts.owner),
      db
        .prepare(
          `INSERT OR IGNORE INTO ranch_deliveries (id, owner, kind, payload_json, dedupe_key, status, created_at)
           VALUES (?, ?, 'farm_job', ?, ?, 'pending', ?)`
        )
        .bind(
          randomHex(10),
          opts.owner,
          JSON.stringify({ jobId: opts.workerId }),
          `farm_job:${opts.owner}:${opts.workerId}`,
          now
        )
    );
  }

  const mutRes = await applyWalletMutation(db, {
    owner: opts.owner,
    type: 'worker_shift_fee',
    deltaCoins: -fee,
    source: 'worker_dispatch',
    refId: shiftId,
    idempotencyKey: `worker_start:${opts.owner}:${opts.workerId}:${opts.idempotencySeed}`,
    meta: { workerId: opts.workerId, tier, durationMin, includesHire },
    nowMs: now,
    extraStmts,
    guardSql: {
      sql: "NOT EXISTS (SELECT 1 FROM worker_shifts WHERE owner = ? AND worker_id = ? AND status IN ('running', 'ready'))",
      binds: [opts.owner, opts.workerId],
    },
    guardCheck: async () => {
      const conflictRow = await db
        .prepare(
          "SELECT id, status, ends_at FROM worker_shifts WHERE owner = ? AND worker_id = ? AND status IN ('running', 'ready') LIMIT 1"
        )
        .bind(opts.owner, opts.workerId)
        .first<{ id: string; status: string; ends_at: number }>();
      return conflictRow ? `worker_busy:${conflictRow.status}` : null;
    },
  });

  if (!mutRes.ok) {
    if (mutRes.reason === 'guard_failed') {
      return {
        ok: false,
        reason: 'worker_busy',
        message: 'That worker already has an active or uncollected shift. Reassign or collect it first!',
      };
    }
    if (mutRes.reason === 'insufficient_funds') {
      return {
        ok: false,
        reason: 'insufficient_funds',
        message: `Need **$${fee}** to dispatch this shift (you have **$${mutRes.availableCoins ?? 0}**).`,
      };
    }
    return {
      ok: false,
      reason: 'conflict',
      message: 'Could not dispatch worker due to a concurrent update. Please try again.',
    };
  }

  const created = await db
    .prepare('SELECT * FROM worker_shifts WHERE id = ?')
    .bind(shiftId)
    .first<WorkerShiftRow>();

  await enqueueLogOutbox(db, {
    category: 'economy',
    dedupeKey: `worker_start_log:${shiftId}`,
    payload: {
      kind: 'worker_dispatched',
      owner: opts.owner,
      discordId: opts.discordId,
      username: profile.username,
      avatarHash: profile.avatar_hash,
      delta: -fee,
      afterCoins: mutRes.afterCoins,
      detail: `${opts.workerId} (${durationMin}m)`,
      timestamp: now,
    },
    nowMs: now,
  });

  return {
    ok: true,
    shift: created!,
    newBalance: mutRes.afterCoins,
  };
}

/**
 * Cancels an existing active shift (with pro-rata refund of remaining duration) and optionally starts a new shift.
 */
export async function reassignWorkerShift(
  db: D1Like,
  opts: {
    owner: string;
    discordId: string | null;
    cancelShiftId: string;
    newWorkerId?: FarmWorkerId;
    newDurationMin?: ShiftDurationMin;
    newTier?: number;
    idempotencySeed: string;
    nowMs?: number;
  }
): Promise<
  | { ok: true; refunded: number; newShift?: WorkerShiftRow; newBalance: number }
  | { ok: false; message: string }
> {
  const now = opts.nowMs ?? Date.now();
  const claimed = await db
    .prepare(
      `UPDATE worker_shifts SET status = 'cancelled', collected_at = ?
       WHERE id = ? AND owner = ? AND status = 'running' AND ends_at > ?
       RETURNING *`
    )
    .bind(now, opts.cancelShiftId, opts.owner, now)
    .first<WorkerShiftRow>();

  if (!claimed) {
    return {
      ok: false,
      message: 'Shift is already finished or no longer running. Collect ready rewards instead!',
    };
  }

  const totalMs = Math.max(1, claimed.ends_at - claimed.started_at);
  const remainMs = Math.max(0, claimed.ends_at - now);
  const refund = claimed.fee_paid > 0 ? Math.floor((claimed.fee_paid * remainMs) / totalMs) : 0;

  let latestBalance = 0;
  if (refund > 0) {
    const mut = await applyWalletMutation(db, {
      owner: opts.owner,
      type: 'worker_reassign_refund',
      deltaCoins: refund,
      source: 'worker_reassign',
      refId: claimed.id,
      idempotencyKey: `worker_refund:${claimed.id}`,
      meta: { workerId: claimed.worker_id, remainMs },
      nowMs: now,
    });
    if (mut.ok) latestBalance = mut.afterCoins;
  } else {
    const w = await db
      .prepare('SELECT coins FROM player_wallets WHERE owner = ?')
      .bind(opts.owner)
      .first<{ coins: number }>();
    latestBalance = w?.coins ?? 0;
  }

  if (opts.newWorkerId) {
    const started = await startWorkerShift(db, {
      owner: opts.owner,
      discordId: opts.discordId,
      workerId: opts.newWorkerId,
      durationMin: opts.newDurationMin ?? 120,
      tier: opts.newTier,
      idempotencySeed: opts.idempotencySeed,
      nowMs: now,
    });
    if (!started.ok) {
      return { ok: false, message: `Cancelled old shift (refunded $${refund}), but: ${started.message}` };
    }
    return { ok: true, refunded: refund, newShift: started.shift, newBalance: started.newBalance };
  }

  return { ok: true, refunded: refund, newBalance: latestBalance };
}

export async function toggleWorkerAutoRule(
  db: D1Like,
  opts: {
    owner: string;
    workerId: FarmWorkerId;
    defaultDurationMin?: ShiftDurationMin;
    tier?: number;
    nowMs?: number;
  }
): Promise<{ enabled: boolean; durationMin: number; tier: number }> {
  const now = opts.nowMs ?? Date.now();
  const row = await db
    .prepare('SELECT * FROM worker_auto_rules WHERE owner = ? AND worker_id = ?')
    .bind(opts.owner, opts.workerId)
    .first<WorkerAutoRuleRow>();

  const nextEnabled = row ? (row.enabled === 1 ? 0 : 1) : 1;
  const nextDuration = opts.defaultDurationMin ?? row?.default_duration_min ?? 120;
  const nextTier = opts.tier ?? row?.tier ?? 1;

  await db
    .prepare(
      `INSERT INTO worker_auto_rules (owner, worker_id, enabled, default_duration_min, tier, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner, worker_id) DO UPDATE SET
         enabled = excluded.enabled,
         default_duration_min = excluded.default_duration_min,
         tier = excluded.tier,
         updated_at = excluded.updated_at`
    )
    .bind(opts.owner, opts.workerId, nextEnabled, nextDuration, nextTier, now)
    .run();

  return { enabled: nextEnabled === 1, durationMin: nextDuration, tier: nextTier };
}

/**
 * Atomically collects all finished worker shifts for an owner, delivering coins, XP, harvest chest items,
 * and triggering auto-renew if configured and affordable.
 */
export async function collectCompletedShiftsForOwner(
  db: D1Like,
  owner: string,
  discordId: string | null,
  nowMs = Date.now()
): Promise<{
  collectedCount: number;
  totalCoins: number;
  totalXp: number;
  deliveriesQueued: number;
  autoRenewed: FarmWorkerId[];
  newBalance: number;
}> {
  await markDueShiftsReady(db, nowMs, owner);

  const readyRes = await db
    .prepare("SELECT * FROM worker_shifts WHERE owner = ? AND status = 'ready' ORDER BY ends_at ASC")
    .bind(owner)
    .all<WorkerShiftRow>();

  const ready = readyRes.results ?? [];
  let collectedCount = 0;
  let totalCoins = 0;
  let totalXp = 0;
  let deliveriesQueued = 0;
  const autoRenewed: FarmWorkerId[] = [];
  let latestBalance = 0;

  for (const shift of ready) {
    const claimed = await db
      .prepare(
        `UPDATE worker_shifts SET status = 'collected', collected_at = ?
         WHERE id = ? AND status = 'ready'
         RETURNING *`
      )
      .bind(nowMs, shift.id)
      .first<WorkerShiftRow>();
    if (!claimed) continue;

    const mut = await applyWalletMutation(db, {
      owner,
      type: 'worker_reward',
      deltaCoins: claimed.reward_coins,
      source: `worker_${claimed.worker_id}`,
      refId: claimed.id,
      idempotencyKey: `worker_collect:${claimed.id}`,
      meta: { workerId: claimed.worker_id, xp: claimed.reward_xp },
      nowMs,
    });

    if (mut.ok) {
      collectedCount += 1;
      totalCoins += claimed.reward_coins;
      totalXp += claimed.reward_xp;
      latestBalance = mut.afterCoins;

      const summary = JSON.parse(claimed.summary_json || '{}') as {
        harvestedItems?: number;
        cropItemId?: string | null;
      };
      if (summary.cropItemId && (summary.harvestedItems ?? 0) > 0) {
        const resDeliv = await db
          .prepare(
            `INSERT OR IGNORE INTO ranch_deliveries (id, owner, kind, payload_json, dedupe_key, status, created_at)
             VALUES (?, ?, 'item', ?, ?, 'pending', ?)`
          )
          .bind(
            randomHex(10),
            owner,
            JSON.stringify({ itemId: summary.cropItemId, count: summary.harvestedItems }),
            `worker_crop:${claimed.id}`,
            nowMs
          )
          .run();
        if ((resDeliv.meta?.changes ?? 0) === 1) deliveriesQueued += 1;
      }
    }
  }

  if (totalXp > 0) {
    const prof = await db
      .prepare('SELECT level, xp, username, avatar_hash FROM player_profiles WHERE owner = ?')
      .bind(owner)
      .first<{ level: number; xp: number; username: string; avatar_hash: string | null }>();
    if (prof) {
      const nextXp = prof.xp + totalXp;
      const nextLevel = levelFromXp(nextXp);
      await db
        .prepare('UPDATE player_profiles SET xp = ?, level = ? WHERE owner = ?')
        .bind(nextXp, nextLevel, owner)
        .run();

      if (nextLevel > prof.level) {
        await enqueueLogOutbox(db, {
          category: 'milestones',
          dedupeKey: `milestone:${owner}:level_${nextLevel}`,
          payload: {
            kind: 'milestone',
            milestoneKey: `level_${nextLevel}`,
            label: `Reached Ranch Level ${nextLevel}`,
            detail: `Earned through ranch worker shift XP (${nextXp} total XP)`,
            owner,
            discordId,
            username: prof.username,
            avatarHash: prof.avatar_hash,
            timestamp: nowMs,
          },
          nowMs,
        });
      }
    }
  }

  // Auto-renew eligible workers
  if (collectedCount > 0) {
    const autoRes = await db
      .prepare('SELECT * FROM worker_auto_rules WHERE owner = ? AND enabled = 1')
      .bind(owner)
      .all<WorkerAutoRuleRow>();
    for (const rule of autoRes.results ?? []) {
      const activeCheck = await db
        .prepare(
          "SELECT 1 FROM worker_shifts WHERE owner = ? AND worker_id = ? AND status IN ('running', 'ready') LIMIT 1"
        )
        .bind(owner, rule.worker_id)
        .first();
      if (!activeCheck) {
        const resStart = await startWorkerShift(db, {
          owner,
          discordId,
          workerId: rule.worker_id,
          durationMin: (SHIFT_DURATIONS_MIN.includes(rule.default_duration_min as ShiftDurationMin)
            ? rule.default_duration_min
            : 120) as ShiftDurationMin,
          tier: rule.tier,
          autoRenew: true,
          idempotencySeed: `auto:${rule.worker_id}:${Math.floor(nowMs / 1000)}`,
          nowMs,
        });
        if (resStart.ok) {
          autoRenewed.push(rule.worker_id);
          latestBalance = resStart.newBalance;
        }
      }
    }
  }

  if (collectedCount > 0 && !latestBalance) {
    const w = await db.prepare('SELECT coins FROM player_wallets WHERE owner = ?').bind(owner).first<{ coins: number }>();
    latestBalance = w?.coins ?? 0;
  }

  return {
    collectedCount,
    totalCoins,
    totalXp,
    deliveriesQueued,
    autoRenewed,
    newBalance: latestBalance,
  };
}

export async function processWorkerCronTick(db: D1Like, nowMs = Date.now()): Promise<{ markedReady: number; autoRenewed: number }> {
  const markedReady = await markDueShiftsReady(db, nowMs);
  let autoRenewed = 0;

  // Notify or auto-renew owners with auto_renew enabled whose shift just finished cleanly
  const readyAutoRes = await db
    .prepare(
      `SELECT DISTINCT s.owner, p.discord_id
       FROM worker_shifts s
       JOIN player_profiles p ON p.owner = s.owner
       JOIN worker_auto_rules a ON a.owner = s.owner AND a.worker_id = s.worker_id AND a.enabled = 1
       WHERE s.status = 'ready'
       LIMIT 20`
    )
    .all<{ owner: string; discord_id: string | null }>();

  for (const row of readyAutoRes.results ?? []) {
    const res = await collectCompletedShiftsForOwner(db, row.owner, row.discord_id, nowMs);
    autoRenewed += res.autoRenewed.length;
  }

  return { markedReady, autoRenewed };
}
