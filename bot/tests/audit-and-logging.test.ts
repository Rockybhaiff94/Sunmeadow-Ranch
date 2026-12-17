import assert from 'node:assert/strict';
import test from 'node:test';
import {
  endActivitySession,
  loadInitialRanchForClient,
  startActivitySession,
} from '../../cloudflare/activityService';
import { DiscordApiClient } from '../src/discordApi';
import { handleInteraction, prepareDeferredAudit, executeDeferredAuditPatch } from '../src/router';
import { flushLogOutbox } from '../src/services/activityLogger';
import { createAuctionListing, placeAuctionBid } from '../src/services/auctions';
import { syncKnownGuilds, updateFixedStatusPanel } from '../src/services/audit';
import { InteractionType, type BotEnv, type DiscordInteraction } from '../src/types';
import { assertV2ResponseShape, createTestDb } from './d1TestHarness';

interface MockDiscordState {
  guildChannels: Map<string, Array<{ id: string; name: string; type: number; parent_id?: string | null }>>;
  guildMeta: Map<string, { id: string; name: string; icon: string | null; approximate_member_count: number }>;
  channelMessages: Map<string, Array<{ id: string; payload: Record<string, unknown>; edits: number }>>;
  webhookEdits: Array<Record<string, unknown>>;
  nextId: number;
}

function makeMockApi(state: MockDiscordState): DiscordApiClient {
  return new DiscordApiClient({
    botToken: 'test-token',
    applicationId: '1581619500502220974',
    fetchImpl: async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      const path = url.replace('https://discord.com/api/v10', '');

      if (method === 'GET' && path === '/users/@me') {
        return new Response(JSON.stringify({ id: '1581619500502220974', username: 'Sunmeadow Ranch' }), { status: 200 });
      }
      if (method === 'GET' && path.startsWith('/users/@me/guilds')) {
        return new Response(JSON.stringify(Array.from(state.guildMeta.values())), { status: 200 });
      }
      const guildGet = path.match(/^\/guilds\/(\d+)\?with_counts=true$/);
      if (method === 'GET' && guildGet) {
        const g = state.guildMeta.get(guildGet[1]);
        return g ? new Response(JSON.stringify(g), { status: 200 }) : new Response('{}', { status: 404 });
      }
      const chanGet = path.match(/^\/guilds\/(\d+)\/channels$/);
      if (method === 'GET' && chanGet) {
        return new Response(JSON.stringify(state.guildChannels.get(chanGet[1]) ?? []), { status: 200 });
      }
      if (method === 'POST' && chanGet) {
        state.nextId += 1;
        const ch = {
          id: String(800000000000000000n + BigInt(state.nextId)),
          name: String(body.name ?? 'channel'),
          type: Number(body.type ?? 0),
          parent_id: typeof body.parent_id === 'string' ? body.parent_id : null,
        };
        const arr = state.guildChannels.get(chanGet[1]) ?? [];
        arr.push(ch);
        state.guildChannels.set(chanGet[1], arr);
        return new Response(JSON.stringify(ch), { status: 200 });
      }
      const msgPost = path.match(/^\/channels\/(\d+)\/messages$/);
      if (method === 'POST' && msgPost) {
        assertV2ResponseShape(body);
        state.nextId += 1;
        const msg = {
          id: String(900000000000000000n + BigInt(state.nextId)),
          payload: body,
          edits: 0,
        };
        const arr = state.channelMessages.get(msgPost[1]) ?? [];
        arr.push(msg);
        state.channelMessages.set(msgPost[1], arr);
        return new Response(JSON.stringify({ id: msg.id }), { status: 200 });
      }
      const msgPatch = path.match(/^\/channels\/(\d+)\/messages\/(\d+)$/);
      if (method === 'PATCH' && msgPatch) {
        assertV2ResponseShape(body);
        const arr = state.channelMessages.get(msgPatch[1]) ?? [];
        const found = arr.find((m) => m.id === msgPatch[2]);
        if (!found) return new Response(JSON.stringify({ message: 'Unknown Message', code: 10008 }), { status: 404 });
        found.payload = body;
        found.edits += 1;
        return new Response(JSON.stringify({ id: found.id }), { status: 200 });
      }
      if (method === 'PATCH' && path.includes('/messages/@original')) {
        state.webhookEdits.push(body);
        return new Response(JSON.stringify({ id: 'orig_1' }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    },
  });
}

test('/audit creates all 5 Components V2 channels, logs newcomers ("New user joined"), returns, actions, server X additions, and updates fixed status card in place', async () => {
  const db = createTestDb(true);
  const env: BotEnv = {
    DB: db,
    DISCORD_APPLICATION_ID: '1581619500502220974',
    DISCORD_PUBLIC_KEY: '0'.repeat(64),
    DISCORD_BOT_TOKEN: 'test-token',
    DISCORD_BOOTSTRAP_ADMIN_IDS: '900000000000000001',
  };

  const parentGuildId = '111000000000000001';
  const mockState: MockDiscordState = {
    guildChannels: new Map([[parentGuildId, []]]),
    guildMeta: new Map([
      [parentGuildId, { id: parentGuildId, name: 'Sunmeadow HQ', icon: 'hq_icon', approximate_member_count: 42 }],
    ]),
    channelMessages: new Map(),
    webhookEdits: [],
    nextId: 0,
  };
  const api = makeMockApi(mockState);
  const now = 1_760_900_000_000;

  // 1. Non-admin denied /audit
  const nonAdminIx: DiscordInteraction = {
    id: '2001',
    application_id: env.DISCORD_APPLICATION_ID,
    type: InteractionType.APPLICATION_COMMAND,
    token: 't1',
    guild_id: parentGuildId,
    member: { permissions: '0', user: { id: '222000000000000002', username: 'RegularUser' } },
    data: { name: 'audit' },
  };
  const prepDenied = await prepareDeferredAudit(db, env, nonAdminIx, now);
  assert.equal(prepDenied.ok, false);

  // 2. Authorized admin runs /audit -> creates 1 category + 5 channels & posts initial fixed Status panel
  const adminIx: DiscordInteraction = {
    id: '2002',
    application_id: env.DISCORD_APPLICATION_ID,
    type: InteractionType.APPLICATION_COMMAND,
    token: 'tok_audit',
    guild_id: parentGuildId,
    member: { permissions: '8', user: { id: '900000000000000001', username: 'Founder' } },
    data: { name: 'audit' },
  };
  const prepOk = await prepareDeferredAudit(db, env, adminIx, now + 100);
  assert.equal(prepOk.ok, true);
  if (!prepOk.ok) throw new Error('expected authorized');

  await executeDeferredAuditPatch(db, env, adminIx, prepOk.adminDiscordId, api, now + 200);
  assert.equal(mockState.guildChannels.get(parentGuildId)?.length, 6); // 1 category + 5 channels
  assert.equal(mockState.webhookEdits.length, 1);

  const createdChans = mockState.guildChannels.get(parentGuildId)!;
  const chByName = new Map(createdChans.map((c) => [c.name, c.id]));
  assert.ok(chByName.get('newcomers'));
  assert.ok(chByName.get('player-activity'));
  assert.ok(chByName.get('auctions-and-actions'));
  assert.ok(chByName.get('bot-servers'));
  assert.ok(chByName.get('game-status'));

  // Initial fixed Status message posted in #game-status
  const statusMsgs = mockState.channelMessages.get(chByName.get('game-status')!) ?? [];
  assert.equal(statusMsgs.length, 1);

  // Re-running /audit reuses all 5 channels cleanly with zero duplicate channel creation
  await handleInteraction(
    db,
    env,
    { ...adminIx, id: '2003' },
    api,
    now + 300
  );
  assert.equal(mockState.guildChannels.get(parentGuildId)?.length, 6);

  // 3. New player opens Sunmeadow Ranch (loadInitialRanchForClient + startActivitySession) -> "New user joined"
  const newPlayerDiscordId = '333000000000000003';
  const newOwner = `discord:${newPlayerDiscordId}`;
  await loadInitialRanchForClient(db, {
    actorOwner: newOwner,
    discordId: newPlayerDiscordId,
    username: 'DaisyFresh',
    now: now + 1_000,
  });
  const firstSess = await startActivitySession(db, {
    owner: newOwner,
    discordId: newPlayerDiscordId,
    username: 'DaisyFresh',
    source: 'discord',
    now: now + 1_200,
  });
  if (firstSess.maintenance) throw new Error('unexpected maintenance');

  await flushLogOutbox(db, api, now + 1_500, 25);
  const newcomerMsgs = mockState.channelMessages.get(chByName.get('newcomers')!) ?? [];
  assert.equal(newcomerMsgs.length, 1);
  assert.match(JSON.stringify(newcomerMsgs[0].payload), /New user joined/);
  assert.match(JSON.stringify(newcomerMsgs[0].payload), /DaisyFresh/);

  // Returning player session join & leave -> logs cleanly in #player-activity
  await endActivitySession(db, { owner: newOwner, sessionId: firstSess.sessionId, now: now + 10_000 });
  const returnSess = await startActivitySession(db, {
    owner: newOwner,
    discordId: newPlayerDiscordId,
    username: 'DaisyFresh',
    source: 'web',
    now: now + 20_000,
  });
  if (returnSess.maintenance) throw new Error('unexpected');

  // 4. Live Status Panel updates in place (1 edit from idempotent /audit re-run + 1 edit here = 2 edits, still 1 message!) and shows DaisyFresh online!
  await updateFixedStatusPanel(db, api, { discordPingMs: 18, nowMs: now + 25_000 });
  assert.equal(statusMsgs.length, 1);
  assert.equal(statusMsgs[0].edits, 2);
  assert.match(JSON.stringify(statusMsgs[0].payload), /Active Players:\*\* \*\*1\*\*/);
  assert.match(JSON.stringify(statusMsgs[0].payload), /DaisyFresh/);
  assert.match(JSON.stringify(statusMsgs[0].payload), /18ms/);

  // Clicking 🔄 Refresh Status button updates the exact message via UPDATE_MESSAGE
  const refreshReply = await handleInteraction(
    db,
    env,
    {
      id: '2004',
      application_id: env.DISCORD_APPLICATION_ID,
      type: InteractionType.MESSAGE_COMPONENT,
      token: 'tok_r',
      guild_id: parentGuildId,
      user: { id: newPlayerDiscordId, username: 'DaisyFresh' },
      data: { custom_id: 'sts:refresh' },
    },
    api,
    now + 30_000
  );
  assertV2ResponseShape(refreshReply);

  // 5. Auction added + Auction bid + User /daily command -> all appear in #auctions-and-actions
  const auc = await createAuctionListing(db, {
    species: 'sheep',
    animalName: 'Woolly',
    startingBid: 50,
    minIncrement: 10,
    durationMin: 60,
    createdByDiscordId: '900000000000000001',
    nowMs: now + 31_000,
  });
  if (!auc.ok) throw new Error('auction create failed');
  await handleInteraction(
    db,
    env,
    {
      id: '2005',
      application_id: env.DISCORD_APPLICATION_ID,
      type: InteractionType.APPLICATION_COMMAND,
      token: 'tok_d',
      guild_id: parentGuildId,
      user: { id: newPlayerDiscordId, username: 'DaisyFresh' },
      data: { name: 'daily' },
    },
    api,
    now + 32_000
  );
  const bidRes = await placeAuctionBid(db, {
    auctionId: auc.auction.id,
    user: { id: newPlayerDiscordId, username: 'DaisyFresh' },
    amount: 50,
    nowMs: now + 33_000,
  });
  assert.equal(bidRes.ok, true);

  // 6. Another Discord server "Clover Valley Ranch" adds our bot -> logged automatically to #bot-servers!
  const xGuildId = '444000000000000004';
  mockState.guildMeta.set(xGuildId, {
    id: xGuildId,
    name: 'Clover Valley Ranch',
    icon: 'clover_icon',
    approximate_member_count: 185,
  });
  const guildDiff = await syncKnownGuilds(db, api, now + 40_000);
  assert.equal(guildDiff.added, 1);

  await flushLogOutbox(db, api, now + 45_000, 25);

  const activityMsgs = mockState.channelMessages.get(chByName.get('player-activity')!) ?? [];
  assert.ok(activityMsgs.length >= 2);
  assert.match(JSON.stringify(activityMsgs), /Returning Player Joined/);
  assert.match(JSON.stringify(activityMsgs), /Player Left Game/);

  const actionMsgs = mockState.channelMessages.get(chByName.get('auctions-and-actions')!) ?? [];
  assert.ok(actionMsgs.some((m) => JSON.stringify(m.payload).includes('Auction Added')));
  assert.ok(actionMsgs.some((m) => JSON.stringify(m.payload).includes('Auction Bid Placed')));
  assert.ok(actionMsgs.some((m) => JSON.stringify(m.payload).includes('/daily')));

  const serverMsgs = mockState.channelMessages.get(chByName.get('bot-servers')!) ?? [];
  assert.equal(serverMsgs.length, 1);
  assert.match(JSON.stringify(serverMsgs[0].payload), /\*\*Clover Valley Ranch\*\* added Sunmeadow Ranch Bot in their server/);

  db.close();
});
