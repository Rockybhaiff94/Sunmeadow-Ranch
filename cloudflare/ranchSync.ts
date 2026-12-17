import {
  ANIMAL_RULE_SPECS,
  ITEM_CATALOG_META,
  SHELTER_CAPACITIES,
  STARTING_COINS,
  levelFromXp,
  type AnimalSpecies,
} from '../shared/gameRules';
import type { D1Like, D1PreparedLike } from './d1Types';

export interface SaveMirrorInput {
  owner: string;
  discordId?: string | null;
  webOwner?: string | null;
  username?: string | null;
  globalName?: string | null;
  avatarHash?: string | null;
  saveJsonRaw?: string | null;
  now: number;
}

export interface AppliedDeliveryNotice {
  id: string;
  kind: 'animal' | 'item' | 'farm_job' | 'coins';
  payload: Record<string, unknown>;
}

export interface RanchReconcileResult {
  revision: number;
  serverCoins: number;
  walletSeq: number;
  appliedDeliveries: AppliedDeliveryNotice[];
  pendingDeliveryCount: number;
  savePatched: boolean;
  patchedSaveRaw: string | null;
}

export interface DeliveryRow {
  id: string;
  owner: string;
  kind: 'animal' | 'item' | 'farm_job' | 'coins';
  payload_json: string;
  dedupe_key: string;
  status: string;
  created_at: number;
}

export async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomHex(byteCount = 16): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteCount));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function utcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function utcMonthKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 7);
}

export async function gzipJson(data: unknown): Promise<Uint8Array> {
  const stream = new Response(JSON.stringify(data)).body!.pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function gunzipJson<T = Record<string, unknown>>(blob: ArrayBuffer | Uint8Array | number[]): Promise<T> {
  const bytes = blob instanceof Uint8Array ? blob : new Uint8Array(blob);
  const stream = new Response(bytes as unknown as BodyInit).body!.pipeThrough(new DecompressionStream('gzip'));
  return (await new Response(stream).json()) as T;
}

export function summarizeRanchSave(saveRaw: string | null | undefined) {
  if (!saveRaw) {
    return {
      parsed: null as Record<string, unknown> | null,
      coins: null as number | null,
      level: 1,
      xp: 0,
      farmJobs: [] as string[],
      animalCount: 0,
      plotCount: 0,
      unlockedZones: ['starter'] as string[],
      inventorySummary: {} as Record<string, number>,
      animalsSummary: [] as Array<{ id: string; species: string; name: string; ageDays: number; health: number }>,
      sheltersSummary: {} as Record<string, { built: number; capacity: number }>,
    };
  }
  try {
    const p = JSON.parse(saveRaw) as Record<string, unknown>;
    const coins = typeof p.coins === 'number' && Number.isFinite(p.coins) ? Math.max(0, Math.round(p.coins)) : null;
    const xp = typeof p.xp === 'number' && Number.isFinite(p.xp) ? Math.max(0, Math.floor(p.xp)) : 0;
    const parsedLevel = typeof p.level === 'number' && Number.isFinite(p.level) ? Math.max(1, Math.floor(p.level)) : 1;
    const level = Math.max(parsedLevel, levelFromXp(xp));
    const farmJobs = Array.isArray(p.farmJobs)
      ? p.farmJobs.filter((j): j is string => j === 'water' || j === 'harvest')
      : [];
    const plots = Array.isArray(p.plots) ? p.plots : [];
    const animals = Array.isArray(p.animals) ? (p.animals as Array<Record<string, unknown>>) : [];
    const structures = Array.isArray(p.structures) ? (p.structures as Array<Record<string, unknown>>) : [];
    const unlockedZones = Array.isArray(p.unlockedZones)
      ? p.unlockedZones.filter((z): z is string => typeof z === 'string')
      : ['starter'];

    const inventorySummary: Record<string, number> = {};
    for (const key of ['inventorySlots', 'chestSlots', 'shippingSlots'] as const) {
      const slots = p[key];
      if (!Array.isArray(slots)) continue;
      for (const s of slots) {
        if (s && typeof s === 'object' && typeof (s as Record<string, unknown>).itemId === 'string') {
          const itemId = (s as Record<string, unknown>).itemId as string;
          const cnt = Number((s as Record<string, unknown>).count ?? 0);
          if (cnt > 0) inventorySummary[itemId] = (inventorySummary[itemId] ?? 0) + Math.floor(cnt);
        }
      }
    }

    const sheltersSummary: Record<string, { built: number; capacity: number }> = {};
    for (const st of structures) {
      const t = typeof st.type === 'string' ? st.type : '';
      if (t in SHELTER_CAPACITIES) {
        const cap = SHELTER_CAPACITIES[t as keyof typeof SHELTER_CAPACITIES].capacity;
        const cur = sheltersSummary[t] ?? { built: 0, capacity: 0 };
        cur.built += 1;
        cur.capacity += cap;
        sheltersSummary[t] = cur;
      }
    }

    const animalsSummary = animals.slice(0, 60).map((a) => ({
      id: typeof a.instanceId === 'string' ? a.instanceId : '',
      species: typeof a.species === 'string' ? a.species : 'chicken',
      name: typeof a.name === 'string' ? a.name : 'Animal',
      ageDays: typeof a.ageDays === 'number' ? Number(a.ageDays.toFixed(1)) : 0,
      health:
        a.stats && typeof (a.stats as Record<string, unknown>).health === 'number'
          ? Math.round((a.stats as Record<string, unknown>).health as number)
          : 100,
    }));

    return {
      parsed: p,
      coins,
      level,
      xp,
      farmJobs,
      animalCount: animals.length,
      plotCount: plots.filter((pl) => !(pl as Record<string, unknown>)?.removed).length,
      unlockedZones,
      inventorySummary,
      animalsSummary,
      sheltersSummary,
    };
  } catch {
    return summarizeRanchSave(null);
  }
}

/**
 * Ensures player_profiles & player_wallets exist for an owner, lazily backfilling from ranches.data
 * if the player already played before the bot migration ran.
 */
export async function ensurePlayerInitialized(
  db: D1Like,
  opts: {
    owner: string;
    discordId?: string | null;
    username?: string | null;
    globalName?: string | null;
    avatarHash?: string | null;
    now: number;
    grantStarterIfRanch?: boolean;
  }
): Promise<{
  owner: string;
  coins: number;
  escrowCoins: number;
  walletSeq: number;
  hasRanch: boolean;
  firstRegistration: boolean;
}> {
  const existing = await db
    .prepare(
      `SELECT p.owner, p.has_ranch, p.username, w.coins, w.escrow_coins, w.wallet_seq, w.starter_granted
       FROM player_profiles p
       JOIN player_wallets w ON w.owner = p.owner
       WHERE p.owner = ?`
    )
    .bind(opts.owner)
    .first<{
      owner: string;
      has_ranch: number;
      username: string;
      coins: number;
      escrow_coins: number;
      wallet_seq: number;
      starter_granted: number;
    }>();

  if (existing) {
    if (opts.username || opts.avatarHash || opts.globalName || opts.discordId) {
      await db
        .prepare(
          `UPDATE player_profiles SET
             discord_id = COALESCE(?, discord_id),
             username = COALESCE(?, username),
             global_name = COALESCE(?, global_name),
             avatar_hash = COALESCE(?, avatar_hash)
           WHERE owner = ?`
        )
        .bind(
          opts.discordId ?? null,
          opts.username ?? null,
          opts.globalName ?? null,
          opts.avatarHash ?? null,
          opts.owner
        )
        .run();
    }
    return {
      owner: opts.owner,
      coins: existing.coins,
      escrowCoins: existing.escrow_coins,
      walletSeq: existing.wallet_seq,
      hasRanch: existing.has_ranch === 1,
      firstRegistration: false,
    };
  }

  // Check pre-existing ranch row for migration backfill
  const ranchRow = await db
    .prepare('SELECT revision, data, updated FROM ranches WHERE owner = ?')
    .bind(opts.owner)
    .first<{ revision: number; data: ArrayBuffer | number[]; updated: number }>();

  let initialCoins = 0;
  let starterGranted = 0;
  let hasRanch = 0;
  let summary = summarizeRanchSave(null);

  if (ranchRow) {
    try {
      const container = await gunzipJson<Record<string, string>>(ranchRow.data);
      const saveRaw = container?.sunmeadow_ranch_save_v3;
      summary = summarizeRanchSave(saveRaw);
      if (summary.coins !== null) {
        initialCoins = summary.coins;
        starterGranted = 1;
        hasRanch = 1;
      }
    } catch {
      // Malformed blob ignored gracefully; profile starts cleanly.
    }
  } else if (opts.grantStarterIfRanch) {
    initialCoins = STARTING_COINS;
    starterGranted = 1;
    hasRanch = 1;
  }

  const discordId = opts.discordId ?? (opts.owner.startsWith('discord:') ? opts.owner.slice(8) : null);
  const webOwner = opts.owner.startsWith('web:') ? opts.owner : null;
  const stmts: D1PreparedLike[] = [
    db
      .prepare(
        `INSERT OR IGNORE INTO player_profiles (
          owner, discord_id, web_owner, username, global_name, avatar_hash,
          level, xp, farm_jobs_json, animal_count, plot_count, unlocked_zones_json,
          inventory_summary_json, animals_summary_json, shelters_summary_json,
          has_ranch, first_seen_at, last_active_at, last_save_updated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        opts.owner,
        discordId,
        webOwner,
        opts.username ?? 'Rancher',
        opts.globalName ?? null,
        opts.avatarHash ?? null,
        summary.level,
        summary.xp,
        JSON.stringify(summary.farmJobs),
        summary.animalCount,
        summary.plotCount,
        JSON.stringify(summary.unlockedZones),
        JSON.stringify(summary.inventorySummary),
        JSON.stringify(summary.animalsSummary),
        JSON.stringify(summary.sheltersSummary),
        hasRanch,
        opts.now,
        opts.now,
        ranchRow?.updated ?? 0
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO player_wallets (
          owner, coins, escrow_coins, starter_granted, wallet_seq,
          last_synced_client_coins, total_earned, updated_at
        ) VALUES (?, ?, 0, ?, 1, ?, ?, ?)`
      )
      .bind(opts.owner, initialCoins, starterGranted, initialCoins, initialCoins, opts.now),
  ];

  if (starterGranted === 1) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO transactions (
            id, owner, type, delta, before_coins, after_coins,
            source, ref_id, idempotency_key, meta_json, created_at
          ) VALUES (?, ?, 'starter_grant', ?, 0, ?, 'ranch_init', ?, ?, ?, ?)`
        )
        .bind(
          randomHex(12),
          opts.owner,
          initialCoins,
          initialCoins,
          opts.owner,
          `init:${opts.owner}`,
          JSON.stringify({ backfilled: Boolean(ranchRow) }),
          opts.now
        )
    );
  }

  const outboxId = randomHex(12);
  stmts.push(
    db
      .prepare(
        `INSERT OR IGNORE INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
         VALUES (?, 'registrations', ?, ?, ?)`
      )
      .bind(
        outboxId,
        `reg:${opts.owner}`,
        JSON.stringify({
          event: 'registration',
          owner: opts.owner,
          discordId,
          username: opts.username ?? 'Rancher',
          globalName: opts.globalName ?? null,
          avatarHash: opts.avatarHash ?? null,
          coins: initialCoins,
          backfilled: Boolean(ranchRow),
          timestamp: opts.now,
        }),
        opts.now
      )
  );

  await db.batch(stmts);
  return {
    owner: opts.owner,
    coins: initialCoins,
    escrowCoins: 0,
    walletSeq: 1,
    hasRanch: hasRanch === 1,
    firstRegistration: true,
  };
}

/**
 * Resolves either `discord:<id>` or its linked `web:<digest>` canonical ranch owner.
 */
export async function resolveCanonicalOwner(db: D1Like, actorOwner: string): Promise<string> {
  if (actorOwner.startsWith('web:')) {
    const linked = await db
      .prepare('SELECT owner FROM player_profiles WHERE web_owner = ?')
      .bind(actorOwner)
      .first<{ owner: string }>();
    if (linked) return linked.owner;
  }
  return actorOwner;
}

function addItemToSlotArray(
  slots: Array<{ itemId: string; count: number } | null>,
  itemId: string,
  count: number
): boolean {
  const meta = ITEM_CATALOG_META[itemId];
  const maxStack = meta?.stackSize ?? 99;
  let remaining = count;
  for (let i = 0; i < slots.length && remaining > 0; i++) {
    const s = slots[i];
    if (s && s.itemId === itemId && s.count < maxStack) {
      const add = Math.min(maxStack - s.count, remaining);
      s.count += add;
      remaining -= add;
    }
  }
  for (let i = 0; i < slots.length && remaining > 0; i++) {
    if (!slots[i]) {
      const add = Math.min(maxStack, remaining);
      slots[i] = { itemId, count: add };
      remaining -= add;
    }
  }
  return remaining < count;
}

function canDeliverAnimalToSave(
  save: Record<string, unknown>,
  species: AnimalSpecies,
  animalPayload: Record<string, unknown>
): { fits: boolean; serializedAnimal: Record<string, unknown> | null } {
  const spec = ANIMAL_RULE_SPECS[species];
  if (!spec) return { fits: false, serializedAnimal: null };

  const animals = Array.isArray(save.animals) ? (save.animals as Array<Record<string, unknown>>) : [];
  const structures = Array.isArray(save.structures) ? (save.structures as Array<Record<string, unknown>>) : [];

  let shelterId: string | null = null;
  let homeX = 0;
  let homeZ = 6;
  let enclosed = species === 'dog';

  if (spec.shelterType !== 'none') {
    const matchingShelters = structures.filter((st) => st && st.type === spec.shelterType);
    const totalCapacity = matchingShelters.length * SHELTER_CAPACITIES[spec.shelterType].capacity;
    const occupied = animals.filter((a) => {
      const aSpec = ANIMAL_RULE_SPECS[a?.species as AnimalSpecies];
      return aSpec && aSpec.shelterType === spec.shelterType;
    }).length;
    if (matchingShelters.length === 0 || occupied >= totalCapacity) {
      return { fits: false, serializedAnimal: null };
    }
    const targetShelter = matchingShelters[0];
    shelterId = typeof targetShelter.instanceId === 'string' ? targetShelter.instanceId : null;
    homeX = typeof targetShelter.x === 'number' ? targetShelter.x : 0;
    homeZ = typeof targetShelter.z === 'number' ? targetShelter.z + 3 : 5;
    enclosed = true;
  }

  const instanceId =
    typeof animalPayload.instanceId === 'string' && animalPayload.instanceId
      ? animalPayload.instanceId
      : `auc-animal-${randomHex(6)}`;

  const existing = animals.some((a) => a && a.instanceId === instanceId);
  if (existing) return { fits: true, serializedAnimal: null };

  const serializedAnimal: Record<string, unknown> = {
    instanceId,
    species,
    name: typeof animalPayload.name === 'string' ? animalPayload.name : spec.defaultNames[0],
    variant:
      typeof animalPayload.variant === 'number'
        ? Math.max(0, Math.min(spec.variants - 1, Math.floor(animalPayload.variant)))
        : 0,
    x: homeX,
    z: homeZ,
    yaw: 0,
    ageDays: typeof animalPayload.ageDays === 'number' ? animalPayload.ageDays : spec.growthDays.youngToAdult,
    stats:
      animalPayload.stats && typeof animalPayload.stats === 'object'
        ? animalPayload.stats
        : { hunger: 95, thirst: 95, happiness: 92, health: 100, sick: false, cleanliness: 95 },
    homeArea: {
      x: homeX,
      z: homeZ,
      radius: 6.5,
      shelterId,
      enclosed,
    },
    woolProgress: species === 'sheep' ? 1 : 0,
    productTimerMinutes: 0,
    milkReady: species === 'cow' || species === 'goat',
    breedingCooldownDays: 0,
    dogStaying: false,
    fertilizedEggDays: 0,
  };

  return { fits: true, serializedAnimal };
}

/**
 * Reconciles game client `PUT /api/ranch` against authoritative D1 wallet state + pending bot deliveries
 * so game autosaves never erase newer Discord transactions (gambling, daily, auctions, worker rewards).
 */
export async function syncSaveAndReconcile(
  db: D1Like,
  params: {
    owner: string;
    revision: number;
    data: Record<string, string>;
    baseWalletSeq?: number;
    now: number;
    discordId?: string | null;
  }
): Promise<{ ok: true; result: RanchReconcileResult } | { ok: false; status: number; error: string }> {
  const { owner, revision, data, now } = params;
  await ensurePlayerInitialized(db, {
    owner,
    discordId: params.discordId,
    now,
    grantStarterIfRanch: true,
  });

  const wallet = await db
    .prepare(
      'SELECT coins, escrow_coins, wallet_seq, starter_granted, last_synced_client_coins FROM player_wallets WHERE owner = ?'
    )
    .bind(owner)
    .first<{
      coins: number;
      escrow_coins: number;
      wallet_seq: number;
      starter_granted: number;
      last_synced_client_coins: number;
    }>();

  if (!wallet) return { ok: false, status: 500, error: 'wallet_missing' };

  const rawSave = data.sunmeadow_ranch_save_v3;
  const saveSummary = summarizeRanchSave(rawSave);
  const clientCoins = saveSummary.coins ?? wallet.coins;

  // Compute only the delta earned/spent inside the game since the last cloud sync
  const baseCoins = revision === 0 && wallet.starter_granted === 1 && wallet.last_synced_client_coins === 0
    ? STARTING_COINS
    : wallet.last_synced_client_coins;

  let gameDelta = clientCoins - baseCoins;
  // Guard impossible client negative deltas below current authoritative coins
  const reconciledCoins = Math.max(0, Math.round(wallet.coins + gameDelta));
  gameDelta = reconciledCoins - wallet.coins;

  const pendingDeliveriesRes = await db
    .prepare(
      `SELECT id, owner, kind, payload_json, dedupe_key, status, created_at
       FROM ranch_deliveries WHERE owner = ? AND status = 'pending' ORDER BY created_at ASC LIMIT 25`
    )
    .bind(owner)
    .all<DeliveryRow>();

  const pendingDeliveries = pendingDeliveriesRes.results ?? [];
  const appliedIds: string[] = [];
  const appliedDeliveries: AppliedDeliveryNotice[] = [];
  let savePatched = reconciledCoins !== clientCoins;

  const mutableSave = saveSummary.parsed ? structuredClone(saveSummary.parsed) : null;
  if (mutableSave) {
    mutableSave.coins = reconciledCoins;
    for (const deliv of pendingDeliveries) {
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(deliv.payload_json) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (deliv.kind === 'farm_job' && typeof payload.jobId === 'string') {
        const jobs = Array.isArray(mutableSave.farmJobs) ? [...(mutableSave.farmJobs as string[])] : [];
        if (!jobs.includes(payload.jobId)) jobs.push(payload.jobId);
        mutableSave.farmJobs = jobs;
        appliedIds.push(deliv.id);
        appliedDeliveries.push({ id: deliv.id, kind: 'farm_job', payload });
        savePatched = true;
      } else if (deliv.kind === 'item' && typeof payload.itemId === 'string') {
        const chest = Array.isArray(mutableSave.chestSlots)
          ? ([...(mutableSave.chestSlots as Array<{ itemId: string; count: number } | null>)] as Array<{
              itemId: string;
              count: number;
            } | null>)
          : Array.from({ length: 18 }, () => null);
        const added = addItemToSlotArray(chest, payload.itemId, Math.max(1, Math.floor(Number(payload.count ?? 1))));
        if (added) {
          mutableSave.chestSlots = chest;
          appliedIds.push(deliv.id);
          appliedDeliveries.push({ id: deliv.id, kind: 'item', payload });
          savePatched = true;
        }
      } else if (deliv.kind === 'animal' && typeof payload.species === 'string') {
        const fit = canDeliverAnimalToSave(mutableSave, payload.species as AnimalSpecies, payload);
        if (fit.fits) {
          if (fit.serializedAnimal) {
            const animals = Array.isArray(mutableSave.animals) ? [...(mutableSave.animals as unknown[])] : [];
            animals.push(fit.serializedAnimal);
            mutableSave.animals = animals;
          }
          appliedIds.push(deliv.id);
          appliedDeliveries.push({
            id: deliv.id,
            kind: 'animal',
            payload: fit.serializedAnimal ?? payload,
          });
          savePatched = true;
        }
      } else if (deliv.kind === 'coins') {
        // Coins already live in authoritative player_wallets.coins; mark receipt delivered
        appliedIds.push(deliv.id);
        appliedDeliveries.push({ id: deliv.id, kind: 'coins', payload });
      }
    }
  }

  const finalData: Record<string, string> = { ...data };
  let patchedSaveRaw: string | null = null;
  if (mutableSave) {
    patchedSaveRaw = JSON.stringify(mutableSave);
    finalData.sunmeadow_ranch_save_v3 = patchedSaveRaw;
  }

  const finalSummary = summarizeRanchSave(finalData.sunmeadow_ranch_save_v3);
  const bytes = await gzipJson(finalData);
  if (bytes.byteLength > 1_900_000) {
    return { ok: false, status: 413, error: 'too_large' };
  }

  const casStmt =
    revision === 0
      ? db.prepare('INSERT OR IGNORE INTO ranches VALUES (?, 1, ?, ?)').bind(owner, bytes, now)
      : db
          .prepare('UPDATE ranches SET revision = revision + 1, data = ?, updated = ? WHERE owner = ? AND revision = ?')
          .bind(bytes, now, owner, revision);

  const ranchWrite = await casStmt.run();
  if (!ranchWrite.meta?.changes) {
    return { ok: false, status: 409, error: 'stale_save' };
  }

  const followStmts: D1PreparedLike[] = [
    db
      .prepare(
        `UPDATE player_wallets SET
           coins = ?,
           wallet_seq = wallet_seq + 1,
           last_synced_client_coins = ?,
           starter_granted = 1,
           total_earned = total_earned + CASE WHEN ? > 0 THEN ? ELSE 0 END,
           total_spent = total_spent + CASE WHEN ? < 0 THEN -? ELSE 0 END,
           updated_at = ?
         WHERE owner = ?`
      )
      .bind(reconciledCoins, reconciledCoins, gameDelta, gameDelta, gameDelta, gameDelta, now, owner),
    db
      .prepare(
        `UPDATE player_profiles SET
           has_ranch = 1,
           level = ?,
           xp = ?,
           farm_jobs_json = ?,
           animal_count = ?,
           plot_count = ?,
           unlocked_zones_json = ?,
           inventory_summary_json = ?,
           animals_summary_json = ?,
           shelters_summary_json = ?,
           last_active_at = ?,
           last_save_updated = ?
         WHERE owner = ?`
      )
      .bind(
        finalSummary.level,
        finalSummary.xp,
        JSON.stringify(finalSummary.farmJobs),
        finalSummary.animalCount,
        finalSummary.plotCount,
        JSON.stringify(finalSummary.unlockedZones),
        JSON.stringify(finalSummary.inventorySummary),
        JSON.stringify(finalSummary.animalsSummary),
        JSON.stringify(finalSummary.sheltersSummary),
        now,
        now,
        owner
      ),
  ];

  if (gameDelta !== 0) {
    followStmts.push(
      db
        .prepare(
          `INSERT INTO transactions (
             id, owner, type, delta, before_coins, after_coins,
             source, ref_id, idempotency_key, meta_json, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, 'ranch_game', ?, ?, ?, ?)`
        )
        .bind(
          randomHex(12),
          owner,
          gameDelta > 0 ? 'game_earn' : 'game_spend',
          gameDelta,
          wallet.coins,
          reconciledCoins,
          `rev:${revision + 1}`,
          `ranch_sync:${owner}:${revision + 1}`,
          JSON.stringify({ revision: revision + 1 }),
          now
        )
    );
  }

  for (const id of appliedIds) {
    followStmts.push(
      db
        .prepare("UPDATE ranch_deliveries SET status = 'delivered', delivered_at = ? WHERE id = ? AND status = 'pending'")
        .bind(now, id)
    );
  }

  await db.batch(followStmts);

  return {
    ok: true,
    result: {
      revision: revision + 1,
      serverCoins: reconciledCoins,
      walletSeq: wallet.wallet_seq + 1,
      appliedDeliveries,
      pendingDeliveryCount: Math.max(0, pendingDeliveries.length - appliedIds.length),
      savePatched,
      patchedSaveRaw: savePatched ? patchedSaveRaw : null,
    },
  };
}
