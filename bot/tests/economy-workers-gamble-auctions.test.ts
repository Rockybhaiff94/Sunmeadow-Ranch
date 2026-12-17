import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAuctionListing,
  getAuctionById,
  placeAuctionBid,
  settleDueAuctions,
} from '../src/services/auctions';
import { applyWalletMutation, syncDiscordUserProfile } from '../src/services/economy';
import {
  advanceBlackjackSession,
  playCoinFlip,
  playDice,
  playRoulette,
  playRps,
  playSlots,
  startBlackjackSession,
} from '../src/services/gamble';
import {
  collectCompletedShiftsForOwner,
  reassignWorkerShift,
  startWorkerShift,
  toggleWorkerAutoRule,
} from '../src/services/workers';
import { createTestDb } from './d1TestHarness';

async function seedRancher(
  db: ReturnType<typeof createTestDb>,
  discordId: string,
  username: string,
  coins: number,
  now = 1_760_500_000_000
) {
  const { owner } = await syncDiscordUserProfile(db, { id: discordId, username }, undefined, now);
  if (coins > 0) {
    await applyWalletMutation(db, {
      owner,
      type: 'test_seed',
      deltaCoins: coins,
      source: 'test_suite',
      idempotencyKey: `seed:${owner}:${coins}`,
      nowMs: now,
    });
  }
  return owner;
}

test('Test 4: Insufficient balance rejected across games & economy + all 6 entertainment games functional', async () => {
  const db = createTestDb(true);
  const now = 1_760_500_000_000;
  const user = { id: '501000000000000001', username: 'Sunny' };
  const owner = await seedRancher(db, user.id, user.username, 60, now);

  // Betting $100 with only $60 must fail atomically with zero wallet change
  const over = await playCoinFlip(db, user, 100, 'heads', 'ov1', now);
  assert.equal(over.ok, false);
  if (over.ok) throw new Error('expected overdraw reject');
  assert.equal(over.reason, 'insufficient_funds');

  // Fund generously and test all 6 games spaced by cooldown
  await applyWalletMutation(db, {
    owner,
    type: 'test_topup',
    deltaCoins: 2000,
    source: 'test_suite',
    idempotencyKey: 'topup_games',
    nowMs: now + 100,
  });

  const g1 = await playCoinFlip(db, user, 25, 'tails', 'g1', now + 10_000);
  const g2 = await playDice(db, user, 25, 'high', 'g2', now + 20_000);
  const g3 = await playSlots(db, user, 25, 'g3', now + 30_000);
  const g4 = await playRoulette(db, user, 25, 'red', 'g4', now + 40_000);
  const g5 = await playRps(db, user, 25, 'rock', 'g5', now + 50_000);
  assert.equal(g1.ok && g2.ok && g3.ok && g4.ok && g5.ok, true);

  // Blackjack interactive multi-turn session
  const bj = await startBlackjackSession(db, user, 50, 'bj1', now + 60_000);
  assert.equal(bj.ok, true);
  if (!bj.ok) throw new Error('expected bj');
  if (bj.state.status === 'active') {
    const stepped = await advanceBlackjackSession(db, bj.state.id, user.id, 'stand', now + 62_000);
    assert.equal(stepped.ok, true);
    if (stepped.ok) assert.equal(stepped.state.status, 'settled');
  }

  db.close();
});

test('Test 5 & Test 6: Concurrent auction bids, atomic outbid refunds, settlement & single animal delivery', async () => {
  const db = createTestDb(true);
  const t0 = 1_760_600_000_000;
  const u1 = { id: '601000000000000001', username: 'Ava' };
  const u2 = { id: '601000000000000002', username: 'Beau' };
  const u3 = { id: '601000000000000003', username: 'Cole' };

  const o1 = await seedRancher(db, u1.id, u1.username, 1000, t0);
  const o2 = await seedRancher(db, u2.id, u2.username, 1000, t0);
  const o3 = await seedRancher(db, u3.id, u3.username, 1000, t0);

  const created = await createAuctionListing(db, {
    species: 'cow',
    animalName: 'Starlight',
    startingBid: 200,
    minIncrement: 25,
    durationMin: 30,
    createdByDiscordId: '900000000000000001',
    nowMs: t0,
  });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error('expected auction created');
  const auctionId = created.auction.id;

  // Ava places opening bid of $200
  const b1 = await placeAuctionBid(db, { auctionId, user: u1, amount: 200, nowMs: t0 + 1000 });
  assert.equal(b1.ok, true);

  let w1 = await db.prepare('SELECT coins, escrow_coins FROM player_wallets WHERE owner = ?').bind(o1).first<{ coins: number; escrow_coins: number }>();
  assert.deepEqual(w1, { coins: 800, escrow_coins: 200 });

  // Beau and Cole simultaneously place competing identical $300 bids
  const [b2, b3] = await Promise.all([
    placeAuctionBid(db, { auctionId, user: u2, amount: 300, nowMs: t0 + 2000 }),
    placeAuctionBid(db, { auctionId, user: u3, amount: 300, nowMs: t0 + 2000 }),
  ]);

  const wins = [b2, b3].filter((r) => r.ok);
  const losses = [b2, b3].filter((r) => !r.ok);
  assert.equal(wins.length, 1);
  assert.equal(losses.length, 1);

  // Ava's $200 escrow MUST be refunded immediately to her wallet
  w1 = await db.prepare('SELECT coins, escrow_coins FROM player_wallets WHERE owner = ?').bind(o1).first<{ coins: number; escrow_coins: number }>();
  assert.deepEqual(w1, { coins: 1000, escrow_coins: 0 });

  // Winner has 700 coins + 300 escrow; loser still has 1000 coins + 0 escrow
  const winnerOwner = b2.ok ? o2 : o3;
  const loserOwner = b2.ok ? o3 : o2;
  const wWin = await db.prepare('SELECT coins, escrow_coins FROM player_wallets WHERE owner = ?').bind(winnerOwner).first<{ coins: number; escrow_coins: number }>();
  const wLose = await db.prepare('SELECT coins, escrow_coins FROM player_wallets WHERE owner = ?').bind(loserOwner).first<{ coins: number; escrow_coins: number }>();
  assert.deepEqual(wWin, { coins: 700, escrow_coins: 300 });
  assert.deepEqual(wLose, { coins: 1000, escrow_coins: 0 });

  // Advance past auction end and invoke double concurrent settlement -> must settle ONCE
  const afterEnd = created.auction.ends_at + 1000;
  const [set1, set2] = await Promise.all([
    settleDueAuctions(db, null, afterEnd),
    settleDueAuctions(db, null, afterEnd),
  ]);
  assert.equal(set1.settledCount + set2.settledCount, 1);
  assert.equal(set1.deliveredCount + set2.deliveredCount, 1);

  const settledAuc = await getAuctionById(db, auctionId);
  assert.equal(settledAuc?.status, 'settled');
  assert.equal(settledAuc?.high_bidder_owner, winnerOwner);

  const wWinFinal = await db.prepare('SELECT coins, escrow_coins FROM player_wallets WHERE owner = ?').bind(winnerOwner).first<{ coins: number; escrow_coins: number }>();
  assert.deepEqual(wWinFinal, { coins: 700, escrow_coins: 0 });

  const delivRows = await db
    .prepare("SELECT * FROM ranch_deliveries WHERE owner = ? AND kind = 'animal'")
    .bind(winnerOwner)
    .all<{ payload_json: string }>();
  assert.equal(delivRows.results?.length, 1);
  assert.equal(JSON.parse(delivRows.results![0].payload_json).name, 'Starlight');

  db.close();
});

test('Test 8: Worker assignment conflicts prevented, reassign pro-rata refund, auto-renew & reward collection', async () => {
  const db = createTestDb(true);
  const t0 = 1_760_700_000_000;
  const u = { id: '701000000000000001', username: 'Wren' };
  const owner = await seedRancher(db, u.id, u.username, 600, t0);

  // Two parallel shift dispatches for the SAME worker ('water') -> ONLY ONE succeeds
  const [sA, sB] = await Promise.all([
    startWorkerShift(db, {
      owner,
      discordId: u.id,
      workerId: 'water',
      durationMin: 120,
      idempotencySeed: 'parA',
      nowMs: t0,
    }),
    startWorkerShift(db, {
      owner,
      discordId: u.id,
      workerId: 'water',
      durationMin: 120,
      idempotencySeed: 'parB',
      nowMs: t0,
    }),
  ]);
  assert.equal([sA, sB].filter((r) => r.ok).length, 1);
  const activeShift = (sA.ok ? sA : sB).ok ? (sA.ok ? sA.shift : (sB as Extract<typeof sB, { ok: true }>).shift) : null;
  assert.ok(activeShift);

  // Reassign half-way through (60 min remaining of 120 min, fee $100 -> $50 refund) to 'harvest' (Rowan)
  const reassigned = await reassignWorkerShift(db, {
    owner,
    discordId: u.id,
    cancelShiftId: activeShift!.id,
    newWorkerId: 'harvest',
    newDurationMin: 120,
    idempotencySeed: 're1',
    nowMs: t0 + 60 * 60_000,
  });
  assert.equal(reassigned.ok, true);
  if (!reassigned.ok) throw new Error('expected reassign ok');
  assert.equal(reassigned.refunded, 50);
  assert.equal(reassigned.newShift?.worker_id, 'harvest');

  // Enable auto-renew for Rowan ('harvest')
  const rule = await toggleWorkerAutoRule(db, {
    owner,
    workerId: 'harvest',
    defaultDurationMin: 120,
    nowMs: t0 + 61 * 60_000,
  });
  assert.equal(rule.enabled, true);

  // Complete shift and collect rewards -> credits coins, XP, queues chest crop delivery, auto-starts next shift
  const collectTime = reassigned.newShift!.ends_at + 1000;
  const collected = await collectCompletedShiftsForOwner(db, owner, u.id, collectTime);
  assert.equal(collected.collectedCount, 1);
  assert.ok(collected.totalCoins > 0);
  assert.ok(collected.totalXp > 0);
  assert.equal(collected.deliveriesQueued, 1);
  assert.deepEqual(collected.autoRenewed, ['harvest']);

  db.close();
});
