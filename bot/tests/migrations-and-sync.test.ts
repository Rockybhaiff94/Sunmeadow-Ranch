import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ensurePlayerInitialized,
  gzipJson,
  gunzipJson,
  syncSaveAndReconcile,
} from '../../cloudflare/ranchSync';
import { claimDailyBonus } from '../src/services/economy';
import { applyMigrationFiles, createTestDb } from './d1TestHarness';

test('Test 10: Safe additive migration over existing legacy ranches + clean rollback', async () => {
  const db = createTestDb(false);
  // Start at pre-bot schema (0000_base.sql) with a legacy saved ranch
  applyMigrationFiles(db, ['0000_base.sql']);

  const legacySave = {
    version: 8,
    coins: 1240,
    level: 4,
    xp: 520,
    farmJobs: ['water'],
    animals: [{ instanceId: 'a1', species: 'cow', name: 'Daisy', ageDays: 5, stats: { health: 100 } }],
    plots: [{ id: 0, cropId: 'wheat' }],
    structures: [{ instanceId: 's1', type: 'barn' }],
    unlockedZones: ['starter', 'north'],
    inventorySlots: [{ itemId: 'hoe', count: 1 }],
  };
  const compressed = await gzipJson({
    sunmeadow_ranch_save_v3: JSON.stringify(legacySave),
  });
  const now = 1_760_000_000_000;
  await db
    .prepare('INSERT INTO ranches VALUES (?, ?, ?, ?)')
    .bind('discord:990011223344556677', 3, compressed, now)
    .run();

  // Apply additive bot migrations
  applyMigrationFiles(db, [
    '0001_bot_core.sql',
    '0002_workers_gambling_auctions.sql',
    '0003_audit_and_servers.sql',
  ]);

  const init = await ensurePlayerInitialized(db, {
    owner: 'discord:990011223344556677',
    discordId: '990011223344556677',
    username: 'Clara',
    now: now + 1000,
    grantStarterIfRanch: false,
  });

  assert.equal(init.hasRanch, true);
  assert.equal(init.coins, 1240);

  const prof = await db
    .prepare('SELECT level, xp, animal_count FROM player_profiles WHERE owner = ?')
    .bind('discord:990011223344556677')
    .first<{ level: number; xp: number; animal_count: number }>();
  assert.deepEqual(prof, { level: 4, xp: 520, animal_count: 1 });

  // Rollback 0003, 0002 and 0001 leaves original ranches table and gzipped save completely intact
  applyMigrationFiles(db, ['rollback/0003_down.sql', 'rollback/0002_down.sql', 'rollback/0001_down.sql']);
  const preserved = await db
    .prepare('SELECT revision, data FROM ranches WHERE owner = ?')
    .bind('discord:990011223344556677')
    .first<{ revision: number; data: Uint8Array }>();
  assert.equal(preserved?.revision, 3);
  const restored = await gunzipJson<Record<string, string>>(preserved!.data);
  assert.equal(JSON.parse(restored.sunmeadow_ranch_save_v3).coins, 1240);

  db.close();
});

test('Test 3: Simultaneous in-game save sync and Discord transactions reconcile without overwrite', async () => {
  const db = createTestDb(true);
  const owner = 'discord:112233445566778899';
  const discordId = '112233445566778899';
  const t0 = 1_760_100_000_000;

  const baseSave = {
    version: 8,
    coins: 500,
    level: 2,
    xp: 120,
    animals: [],
    structures: [{ instanceId: 'coop-1', type: 'chicken_coop' }],
    chestSlots: Array.from({ length: 18 }, () => null),
    farmJobs: [],
  };

  // Client performs initial save at revision 0 -> synced 500 coins at revision 1
  const sync1 = await syncSaveAndReconcile(db, {
    owner,
    revision: 0,
    data: { sunmeadow_ranch_save_v3: JSON.stringify(baseSave) },
    now: t0,
    discordId,
    username: 'Milo',
  });
  assert.equal(sync1.ok, true);
  if (!sync1.ok) throw new Error('expected ok');
  assert.equal(sync1.result.serverCoins, 500);

  // Player stays offline/in-session with client still at 500 base; earns +150 farming crops locally (650 total).
  // Meanwhile on Discord, player claims /daily (+70 at level 2 streak 1) -> authoritative wallet becomes 570.
  const daily = await claimDailyBonus(
    db,
    { id: discordId, username: 'Milo' },
    t0 + 5_000
  );
  assert.equal(daily.ok, true);
  if (!daily.ok) throw new Error('expected daily ok');
  assert.equal(daily.newBalance, 570);

  // Queue a pending crop item delivery and an auction chicken delivery
  await db
    .prepare(
      `INSERT INTO ranch_deliveries (id, owner, kind, payload_json, dedupe_key, status, created_at)
       VALUES ('d_item', ?, 'item', '{"itemId":"crop_wheat","count":4}', 'test_item_1', 'pending', ?),
              ('d_anim', ?, 'animal', '{"species":"chicken","name":"Pip","variant":1,"ageDays":2,"instanceId":"auc-pip-1"}', 'test_anim_1', 'pending', ?)`
    )
    .bind(owner, t0 + 6_000, owner, t0 + 6_000)
    .run();

  // Client flushes its stale-coin save (coins: 650, baseCoins: 500) -> delta is +150
  const save2 = { ...baseSave, coins: 650 };
  const sync2 = await syncSaveAndReconcile(db, {
    owner,
    revision: 1,
    data: { sunmeadow_ranch_save_v3: JSON.stringify(save2) },
    now: t0 + 10_000,
  });

  assert.equal(sync2.ok, true);
  if (!sync2.ok) throw new Error('expected sync2 ok');

  // Reconciled total MUST be 570 + 150 = 720 (Discord +70 was NOT overwritten!)
  assert.equal(sync2.result.serverCoins, 720);
  assert.equal(sync2.result.appliedDeliveries.length, 2);
  assert.equal(sync2.result.pendingDeliveryCount, 0);

  const parsedPatched = JSON.parse(sync2.result.patchedSaveRaw!) as {
    coins: number;
    animals: Array<{ instanceId: string }>;
    chestSlots: Array<{ itemId: string; count: number } | null>;
  };
  assert.equal(parsedPatched.coins, 720);
  assert.equal(parsedPatched.animals.some((a) => a.instanceId === 'auc-pip-1'), true);
  assert.equal(parsedPatched.chestSlots[0]?.itemId, 'crop_wheat');
  assert.equal(parsedPatched.chestSlots[0]?.count, 4);

  db.close();
});
