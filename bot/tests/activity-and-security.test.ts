import assert from 'node:assert/strict';
import test from 'node:test';
import {
  endActivitySession,
  heartbeatActivitySession,
  startActivitySession,
} from '../../cloudflare/activityService';
import { DiscordApiClient } from '../src/discordApi';
import { handleInteraction } from '../src/router';
import { verifyDiscordSignature } from '../src/security';
import { flushLogOutbox, getActivityStats, sweepInactiveSessions } from '../src/services/activityLogger';
import { setLogChannelForCategory } from '../src/services/admin';
import { updateConfigKey } from '../src/services/config';
import { InteractionType, type BotEnv, type DiscordInteraction } from '../src/types';
import { assertV2ResponseShape, createTestDb } from './d1TestHarness';

function makeTestEnv(db: ReturnType<typeof createTestDb>, overrides?: Partial<BotEnv>): BotEnv {
  return {
    DB: db,
    DISCORD_APPLICATION_ID: '1581619500502220974',
    DISCORD_PUBLIC_KEY: '0'.repeat(64),
    DISCORD_BOT_TOKEN: 'test-token-never-used',
    DISCORD_BOOTSTRAP_ADMIN_IDS: '900000000000000001',
    ...overrides,
  };
}

test('Test 1 & Test 2: First-time/returning player logs, unexpected disconnect sweep & zero duplicate logs', async () => {
  const db = createTestDb(true);
  const postedMessages: Array<{ url: string; body: Record<string, unknown> }> = [];
  const api = new DiscordApiClient({
    botToken: 'test-bot-token',
    applicationId: '1581619500502220974',
    fetchImpl: async (url, init) => {
      postedMessages.push({ url, body: JSON.parse(String(init?.body ?? '{}')) });
      return new Response(JSON.stringify({ id: `msg_${postedMessages.length}` }), { status: 200 });
    },
  });

  await setLogChannelForCategory(db, 'registrations', '100000000000000101', '900000000000000001', 1000);
  await setLogChannelForCategory(db, 'sessions', '100000000000000102', '900000000000000001', 1000);

  const t0 = 1_760_200_000_000;
  const s1 = await startActivitySession(db, {
    owner: 'discord:223344556677889900',
    discordId: '223344556677889900',
    username: 'Hazel',
    avatarHash: 'abc123avatar',
    source: 'discord',
    now: t0,
  });
  assert.equal(s1.maintenance, false);
  if (s1.maintenance) throw new Error('unexpected maintenance');

  // Heartbeat keeps session alive at t0 + 60s
  await heartbeatActivitySession(db, {
    owner: 'discord:223344556677889900',
    sessionId: s1.sessionId,
    now: t0 + 60_000,
  });

  // Flush logs once -> should send 1 registration + 1 session_start (total 2)
  const f1 = await flushLogOutbox(db, api, t0 + 61_000, 20);
  assert.equal(f1.sent, 2);
  for (const m of postedMessages) assertV2ResponseShape(m.body);

  // Explicit close called twice -> must log leave ONLY ONCE
  const e1 = await endActivitySession(db, {
    owner: 'discord:223344556677889900',
    sessionId: s1.sessionId,
    now: t0 + 120_000,
  });
  const e2 = await endActivitySession(db, {
    owner: 'discord:223344556677889900',
    sessionId: s1.sessionId,
    now: t0 + 121_000,
  });
  assert.equal(e1.closed, true);
  assert.equal(e2.closed, false);

  const f2 = await flushLogOutbox(db, api, t0 + 122_000, 20);
  assert.equal(f2.sent, 1);

  // Returning player starts second session 10 minutes later AND drops offline without logout
  const tReturn = t0 + 120_000 + 10 * 60_000;
  const s2 = await startActivitySession(db, {
    owner: 'discord:223344556677889900',
    discordId: '223344556677889900',
    username: 'Hazel',
    avatarHash: 'abc123avatar',
    source: 'web',
    now: tReturn,
  });
  if (s2.maintenance) throw new Error('unexpected');

  const statsActive = await getActivityStats(db, tReturn + 30_000);
  assert.equal(statsActive.activePlayers, 1);
  assert.equal(statsActive.dailyActivePlayers, 1);
  assert.equal(statsActive.monthlyActivePlayers, 1);
  assert.equal(statsActive.totalRegisteredPlayers, 1);

  // Advance past 150s inactivity window -> Cron sweep auto-closes session with timeout
  const sweep = await sweepInactiveSessions(db, tReturn + 200_000);
  assert.equal(sweep.closedCount, 1);
  const f3 = await flushLogOutbox(db, api, tReturn + 201_000, 20);
  assert.equal(f3.sent, 2); // 1 returning session_start + 1 timeout session_end

  const endStats = await getActivityStats(db, tReturn + 205_000);
  assert.equal(endStats.activePlayers, 0);
  assert.equal(endStats.dailyActivePlayers, 1);
  assert.equal(postedMessages.length, 5); // zero duplicate reg/join/leave messages

  db.close();
});

test('Test 7: Ed25519 signature verification, replay guard, and duplicate Discord interaction nonce dedupe', async () => {
  // Real Web Crypto Ed25519 keypair check
  const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const pubHex = Array.from(rawPub, (b) => b.toString(16).padStart(2, '0')).join('');

  const nowSec = 1_760_300_000;
  const body = JSON.stringify({ type: 1, id: '1' });
  const ts = String(nowSec);
  const sigBuf = await crypto.subtle.sign(
    'Ed25519',
    kp.privateKey,
    new TextEncoder().encode(ts + body)
  );
  const sigHex = Array.from(new Uint8Array(sigBuf), (b) => b.toString(16).padStart(2, '0')).join('');

  const validHeaders = new Headers({
    'X-Signature-Ed25519': sigHex,
    'X-Signature-Timestamp': ts,
  });
  assert.equal(await verifyDiscordSignature(validHeaders, body, pubHex, nowSec * 1000), true);
  assert.equal(await verifyDiscordSignature(validHeaders, '{"tampered":true}', pubHex, nowSec * 1000), false);
  // Stale timestamp (> 180s drift) fails replay check
  assert.equal(await verifyDiscordSignature(validHeaders, body, pubHex, (nowSec + 300) * 1000), false);

  // Duplicate interaction nonce test on /daily
  const db = createTestDb(true);
  const env = makeTestEnv(db, { DISCORD_PUBLIC_KEY: pubHex });
  const interaction: DiscordInteraction = {
    id: '987654321098765432',
    application_id: env.DISCORD_APPLICATION_ID,
    type: InteractionType.APPLICATION_COMMAND,
    token: 'tok',
    user: { id: '334455667788990011', username: 'Bram' },
    data: { name: 'daily' },
  };

  const r1 = await handleInteraction(db, env, interaction, null, nowSec * 1000);
  assertV2ResponseShape(r1);
  const r2 = await handleInteraction(db, env, interaction, null, nowSec * 1000 + 500);
  assertV2ResponseShape(r2);

  // Second duplicate delivery MUST be ignored without double daily coins (daily claimed once -> 1 tx row)
  const txRows = await db
    .prepare('SELECT COUNT(*) AS cnt FROM transactions WHERE owner = ?')
    .bind('discord:334455667788990011')
    .first<{ cnt: number }>();
  assert.equal(txRows?.cnt, 1);

  db.close();
});

test('Test 9: Unauthorized /admin commands denied & confirmed sensitive actions audited', async () => {
  const db = createTestDb(true);
  const env = makeTestEnv(db);
  const now = 1_760_400_000_000;

  // Non-admin tries /admin command AND admin button toggle
  const unauthCmd: DiscordInteraction = {
    id: '111000111000111001',
    application_id: env.DISCORD_APPLICATION_ID,
    type: InteractionType.APPLICATION_COMMAND,
    token: 'tok',
    guild_id: '555555555555555555',
    member: { permissions: '0', user: { id: '444444444444444444', username: 'Intruder' } },
    data: { name: 'admin' },
  };
  const denied1 = await handleInteraction(db, env, unauthCmd, null, now);
  assertV2ResponseShape(denied1);
  assert.match(JSON.stringify(denied1), /Administrator Permission Required/);

  const unauthBtn: DiscordInteraction = {
    id: '111000111000111002',
    application_id: env.DISCORD_APPLICATION_ID,
    type: InteractionType.MESSAGE_COMPONENT,
    token: 'tok',
    guild_id: '555555555555555555',
    member: { permissions: '0', user: { id: '444444444444444444', username: 'Intruder' } },
    data: { custom_id: 'adm:toggle:gambling' },
  };
  const denied2 = await handleInteraction(db, env, unauthBtn, null, now + 100);
  assert.match(JSON.stringify(denied2), /Permission Denied/);

  // Bootstrap admin toggles gambling & confirms maintenance mode
  const adminToggle: DiscordInteraction = {
    id: '111000111000111003',
    application_id: env.DISCORD_APPLICATION_ID,
    type: InteractionType.MESSAGE_COMPONENT,
    token: 'tok',
    user: { id: '900000000000000001', username: 'Owner' },
    data: { custom_id: 'adm:toggle:gambling' },
  };
  const admRes = await handleInteraction(db, env, adminToggle, null, now + 200);
  assertV2ResponseShape(admRes);

  const audits = await db.prepare('SELECT COUNT(*) AS cnt FROM admin_audit_logs').first<{ cnt: number }>();
  assert.equal(audits?.cnt, 1);

  db.close();
});

test('Test 11: Discord API 429 rate-limit response automatically retries via Retry-After', async () => {
  const db = createTestDb(true);
  await updateConfigKey(
    db,
    'channels',
    {
      registrations: '777777777777777777',
      sessions: null,
      milestones: null,
      economy: null,
      accounts: null,
      auctions: null,
      errors: null,
      admin: null,
    },
    '900000000000000001',
    1000
  );

  await db
    .prepare(
      `INSERT INTO discord_log_outbox (id, category, dedupe_key, payload_json, created_at)
       VALUES ('out1', 'registrations', 'rl_test_1', '{"kind":"registration","owner":"discord:123","discordId":"123","username":"Rae","timestamp":1000}', 1000)`
    )
    .run();

  let calls = 0;
  const api = new DiscordApiClient({
    botToken: 'test-token',
    applicationId: '1581619500502220974',
    sleepFn: async () => {},
    fetchImpl: async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(JSON.stringify({ message: 'You are being rate limited.', retry_after: 0.05 }), {
          status: 429,
          headers: { 'Retry-After': '0.05' },
        });
      }
      return new Response(JSON.stringify({ id: '999888' }), { status: 200 });
    },
  });

  const flushed = await flushLogOutbox(db, api, 2000, 10);
  assert.equal(flushed.sent, 1);
  assert.equal(flushed.failed, 0);
  assert.equal(calls, 3);

  db.close();
});
