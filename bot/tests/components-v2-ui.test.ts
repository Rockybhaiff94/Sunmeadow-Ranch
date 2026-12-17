import assert from 'node:assert/strict';
import test from 'node:test';
import { handleWorkerFetch } from '../src/workerHttp';
import { DiscordApiClient } from '../src/discordApi';
import { handleInteraction } from '../src/router';
import { createAuctionListing } from '../src/services/auctions';
import { executeConfirmedAdminAction, requestSensitiveConfirmation } from '../src/services/admin';
import { syncSlashCommandsIfNeeded } from '../src/services/commandSync';
import { InteractionType, type BotEnv, type DiscordInteraction } from '../src/types';
import { assertV2ResponseShape, createTestDb } from './d1TestHarness';

function makeEnv(db: ReturnType<typeof createTestDb>, pubHex = '0'.repeat(64)): BotEnv {
  return {
    DB: db,
    DISCORD_APPLICATION_ID: '1581619500502220974',
    DISCORD_PUBLIC_KEY: pubHex,
    DISCORD_BOT_TOKEN: '',
    DISCORD_BOOTSTRAP_ADMIN_IDS: '900000000000000001',
  };
}

test('End-to-end HTTP Worker Ed25519 endpoint + PING + Components V2 compliance across all commands & admin tabs', async () => {
  const db = createTestDb(true);
  const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const pubHex = Array.from(rawPub, (b) => b.toString(16).padStart(2, '0')).join('');
  const env = makeEnv(db, pubHex);

  const ctx = {
    waitUntil: () => {},
    passThroughOnException: () => {},
  } as unknown as ExecutionContext;

  // Health endpoint exposes no secrets
  const healthRes = await handleWorkerFetch(new Request('https://bot.example/health'), env, ctx);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as {
    ok: boolean;
    bot: string;
    configured: { publicKey: boolean; botToken: boolean; bootstrapAdmins: boolean };
  };
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.configured.publicKey, true);
  assert.equal(healthJson.configured.botToken, false);

  // Unsigned request rejected 401
  const badRes = await handleWorkerFetch(
    new Request('https://bot.example/interactions', { method: 'POST', body: '{"type":1}' }),
    env,
    ctx
  );
  assert.equal(badRes.status, 401);

  // Signed PING returns PONG
  const nowSec = Math.floor(Date.now() / 1000);
  const pingBody = JSON.stringify({ id: '9001', application_id: env.DISCORD_APPLICATION_ID, type: 1 });
  const ts = String(nowSec);
  const sigBuf = await crypto.subtle.sign('Ed25519', kp.privateKey, new TextEncoder().encode(ts + pingBody));
  const sigHex = Array.from(new Uint8Array(sigBuf), (b) => b.toString(16).padStart(2, '0')).join('');
  const pingRes = await handleWorkerFetch(
    new Request('https://bot.example/interactions', {
      method: 'POST',
      headers: { 'X-Signature-Ed25519': sigHex, 'X-Signature-Timestamp': ts },
      body: pingBody,
    }),
    env,
    ctx
  );
  assert.equal(pingRes.status, 200);
  assert.deepEqual(await pingRes.json(), { type: 1 });

  // Seed live auction for /auction browse coverage
  await createAuctionListing(db, {
    species: 'horse',
    animalName: 'Chestnut',
    startingBid: 400,
    minIncrement: 25,
    durationMin: 60,
    createdByDiscordId: '900000000000000001',
    nowMs: nowSec * 1000,
  });

  // Exercise all user commands & inspect every Components V2 structure
  let idSeq = 100;
  const sendCmd = async (name: string, options?: DiscordInteraction['data']) => {
    idSeq += 1;
    const ix: DiscordInteraction = {
      id: `999000${idSeq}`,
      application_id: env.DISCORD_APPLICATION_ID,
      type: InteractionType.APPLICATION_COMMAND,
      token: 'tok',
      user: { id: '900000000000000001', username: 'OwnerRancher' },
      data: { name, ...(options ?? {}) },
    };
    const res = await handleInteraction(db, env, ix, null, nowSec * 1000 + idSeq * 100);
    assertV2ResponseShape(res);
    return res;
  };

  await sendCmd('profile');
  await sendCmd('balance');
  await sendCmd('inventory');
  await sendCmd('transactions');
  await sendCmd('leaderboard');
  await sendCmd('daily');
  await sendCmd('workers');
  await sendCmd('games', { options: [{ name: 'hub', type: 1 }] });
  await sendCmd('auction', { options: [{ name: 'browse', type: 1 }] });
  await sendCmd('auction', { options: [{ name: 'history', type: 1 }] });
  await sendCmd('admin');

  // Exercise every Admin tab via select menu & explicit confirmation for maintenance mode
  for (const tab of ['overview', 'players', 'economy', 'auctions', 'gambling', 'channels', 'errors']) {
    idSeq += 1;
    const res = await handleInteraction(
      db,
      env,
      {
        id: `999100${idSeq}`,
        application_id: env.DISCORD_APPLICATION_ID,
        type: InteractionType.MESSAGE_COMPONENT,
        token: 'tok',
        user: { id: '900000000000000001', username: 'OwnerRancher' },
        data: { custom_id: 'adm:tab_select', values: [tab] },
      },
      null,
      nowSec * 1000 + idSeq * 100
    );
    assertV2ResponseShape(res);
  }

  // Confirmed maintenance mode toggle
  const tok = await requestSensitiveConfirmation(db, '900000000000000001', 'maintenance_toggle', { enable: true }, nowSec * 1000);
  const exec = await executeConfirmedAdminAction(db, null, {
    token: tok,
    adminDiscordId: '900000000000000001',
    action: 'maintenance_toggle',
    nowMs: nowSec * 1000 + 1000,
  });
  assert.equal(exec.ok, true);
  // Single-use confirmation token cannot be replayed
  const replay = await executeConfirmedAdminAction(db, null, {
    token: tok,
    adminDiscordId: '900000000000000001',
    action: 'maintenance_toggle',
    nowMs: nowSec * 1000 + 1200,
  });
  assert.equal(replay.ok, false);

  db.close();
});

test('Automatic slash command registration caches schema hash and preserves Activity Entry Point commands', async () => {
  const db = createTestDb(true);
  let putCalls = 0;
  let lastPutBody: Array<{ name: string; type?: number }> = [];
  const api = new DiscordApiClient({
    botToken: 'mock-token',
    applicationId: '1581619500502220974',
    fetchImpl: async (url, init) => {
      if (init?.method === 'GET' && url.endsWith('/commands')) {
        return new Response(
          JSON.stringify([{ id: 'ep1', type: 4, name: 'launch', description: 'Launch Sunmeadow Ranch', handler: 2 }]),
          { status: 200 }
        );
      }
      if (init?.method === 'PUT' && url.includes('/commands')) {
        putCalls += 1;
        const list = JSON.parse(String(init.body ?? '[]')) as Array<{ name: string; type?: number }>;
        lastPutBody = list;
        return new Response(JSON.stringify(list.map((c, idx) => ({ id: String(idx + 1), name: c.name, type: c.type }))), {
          status: 200,
        });
      }
      if (url.endsWith('/users/@me')) {
        return new Response(JSON.stringify({ id: '1581619500502220974', username: 'Sunmeadow Ranch Bot' }), {
          status: 200,
        });
      }
      if (url.endsWith('/users/@me/guilds')) {
        return new Response(JSON.stringify([{ id: '1' }]), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    },
  });

  const first = await syncSlashCommandsIfNeeded(db, api, { nowMs: 1_760_800_000_000 });
  assert.equal(first.synced, true);
  assert.equal(first.state?.count, 13);
  assert.equal(lastPutBody.some((c) => c.type === 4 && c.name === 'launch'), true);
  assert.equal(first.state?.guildCount, 1);
  assert.equal(putCalls, 1);

  const second = await syncSlashCommandsIfNeeded(db, api, { nowMs: 1_760_800_010_000 });
  assert.equal(second.synced, false);
  assert.equal(putCalls, 1);

  db.close();
});
