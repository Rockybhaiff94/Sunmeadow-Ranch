import type { D1Like } from '../../cloudflare/d1Types';
import { logBackendError, redeemWebLinkCode } from '../../cloudflare/activityService';
import {
  ANIMAL_SPECIES_LIST,
  SHIFT_DURATIONS_MIN,
  type AnimalSpecies,
  type FarmWorkerId,
  type ShiftDurationMin,
} from '../../shared/gameRules';
import type { DiscordApiClient } from './discordApi';
import {
  checkAdminPermission,
  claimInteractionNonce,
  consumeRateLimit,
  extractDiscordUser,
  parsePositiveInt,
  sanitizeText,
} from './security';
import { flushLogOutbox } from './services/activityLogger';
import {
  executeConfirmedAdminAction,
  getAdminSnapshot,
  requestSensitiveConfirmation,
  searchPlayerForAdmin,
  setLogChannelForCategory,
  toggleFeatureFlag,
  toggleGamblingGame,
  updateGamblingLimits,
} from './services/admin';
import {
  createAuctionListing,
  getAuctionById,
  getBidsForAuction,
  listAuctions,
  placeAuctionBid,
  settleDueAuctions,
} from './services/auctions';
import { getGamblingConfig, enqueueLogOutbox, getStatusPanelConfig, updateConfigKey } from './services/config';
import {
  buildLiveStatusSnapshot,
  runGuildAuditSetup,
} from './services/audit';
import {
  claimDailyBonus,
  getLeaderboard,
  getTransactionsPage,
  syncDiscordUserProfile,
} from './services/economy';
import {
  advanceBlackjackSession,
  playCoinFlip,
  playDice,
  playRoulette,
  playRps,
  playSlots,
  startBlackjackSession,
} from './services/gamble';
import {
  collectCompletedShiftsForOwner,
  getWorkersOverview,
  reassignWorkerShift,
  startWorkerShift,
  toggleWorkerAutoRule,
} from './services/workers';
import {
  InteractionCallbackType,
  InteractionType,
  type BotEnv,
  type DiscordInteraction,
  type DiscordInteractionOption,
  type DiscordModalComponentPayload,
  type DiscordUserPayload,
  type GamblingGameId,
  type LogCategory,
} from './types';
import {
  renderAdjustCoinsModalV2,
  renderAdminConfirmationV2,
  renderAdminPanelV2,
  renderCreateAuctionModalV2,
  renderGamblingLimitsModalV2,
  renderPlayerSearchModalV2,
  type AdminTab,
} from './ui/adminUi';
import { renderAuctionBidModalV2, renderAuctionBrowserV2 } from './ui/auctionUi';
import {
  renderBlackjackV2,
  renderCustomWagerModalV2,
  renderGamblingHubV2,
  renderGamblingResultV2,
} from './ui/gambleUi';
import {
  renderBalanceV2,
  renderDailyResultV2,
  renderInventoryV2,
  renderLeaderboardV2,
  renderProfileV2,
  renderTransactionsV2,
} from './ui/profileUi';
import {
  RANCH_COLORS,
  container,
  errorNoticeV2,
  text,
  v2InteractionReply,
  v2MessagePayload,
} from './ui/v2';
import { renderServerStatusV2 } from './ui/logsUi';
import { renderWorkersV2 } from './ui/workersUi';

function readSubcommand(options: DiscordInteractionOption[] | undefined): {
  sub?: string;
  opts: DiscordInteractionOption[];
} {
  if (!options || options.length === 0) return { opts: [] };
  if (options[0].type === 1) {
    return { sub: options[0].name, opts: options[0].options ?? [] };
  }
  return { opts: options };
}

function optVal(opts: DiscordInteractionOption[], name: string): string | number | boolean | undefined {
  return opts.find((o) => o.name === name)?.value;
}

function extractModalFields(interaction: DiscordInteraction): Record<string, string> {
  const out: Record<string, string> = {};
  function walk(node: DiscordModalComponentPayload): void {
    if (node.component) walk(node.component);
    if (Array.isArray(node.components)) {
      for (const ch of node.components) walk(ch);
    }
    if (node.custom_id) {
      if (typeof node.value === 'string') out[node.custom_id] = node.value;
      else if (Array.isArray(node.values) && node.values.length > 0) out[node.custom_id] = node.values[0];
    }
  }
  for (const root of interaction.data?.components ?? []) walk(root);
  return out;
}

async function countPendingDeliveries(db: D1Like, owner: string): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS cnt FROM ranch_deliveries WHERE owner = ? AND status = 'pending'")
    .bind(owner)
    .first<{ cnt: number }>();
  return Number(row?.cnt ?? 0);
}

function renderGamblingOutcomeOrError(
  user: DiscordUserPayload,
  res: Awaited<ReturnType<typeof playCoinFlip>>,
  updateMsg: boolean
) {
  if (!res.ok) {
    return v2InteractionReply(errorNoticeV2('Mini-Game Unavailable', res.message), { ephemeral: true });
  }
  return v2InteractionReply(renderGamblingResultV2(user, res), { update: updateMsg });
}

export async function handleInteraction(
  db: D1Like,
  env: BotEnv,
  interaction: DiscordInteraction,
  api: DiscordApiClient | null,
  nowMs = Date.now()
): Promise<Record<string, unknown>> {
  if (interaction.type === InteractionType.PING) {
    return { type: InteractionCallbackType.PONG };
  }

  const user = extractDiscordUser(interaction);
  if (!user) {
    return v2InteractionReply(errorNoticeV2('Authentication Error', 'Missing valid Discord user identity.'), {
      ephemeral: true,
    });
  }

  try {
    // 1. Atomic interaction deduplication (zero double execution on network retries)
    const freshNonce = await claimInteractionNonce(db, interaction.id, user.id, nowMs);
    if (!freshNonce) {
      return v2InteractionReply(
        errorNoticeV2('Duplicate Interaction Ignored', 'That interaction was already processed safely.'),
        { ephemeral: true }
      );
    }

    // 2. Per-user sliding window rate limit
    const rl = await consumeRateLimit(db, `ix:${user.id}`, 30, 60_000, nowMs);
    if (!rl.allowed) {
      return v2InteractionReply(
        errorNoticeV2(
          'Too Many Requests',
          `Please wait **${rl.retryAfterSec}s** before sending another command.`
        ),
        { ephemeral: true }
      );
    }

    // Route slash commands
    if (interaction.type === InteractionType.APPLICATION_COMMAND) {
      return await routeCommand(db, env, interaction, user, api, nowMs);
    }

    // Route Components V2 buttons / select menus
    if (interaction.type === InteractionType.MESSAGE_COMPONENT) {
      return await routeComponent(db, env, interaction, user, api, nowMs);
    }

    // Route Modal submissions
    if (interaction.type === InteractionType.MODAL_SUBMIT) {
      return await routeModal(db, env, interaction, user, api, nowMs);
    }

    return v2InteractionReply(errorNoticeV2('Unsupported Interaction', 'Unhandled Discord interaction type.'), {
      ephemeral: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await logBackendError(db, {
      source: 'sunmeadow-bot',
      code: 'INTERACTION_ERR',
      message: msg,
      context: {
        interactionId: interaction.id,
        type: interaction.type,
        name: interaction.data?.name ?? interaction.data?.custom_id ?? 'unknown',
      },
      now: nowMs,
    }).catch(() => {});

    return v2InteractionReply(
      errorNoticeV2(
        'Unexpected Ranch Glitch',
        'An unexpected error occurred and was logged for administrators. Your balance was left untouched.'
      ),
      { ephemeral: true }
    );
  }
}

async function routeCommand(
  db: D1Like,
  env: BotEnv,
  interaction: DiscordInteraction,
  user: DiscordUserPayload,
  api: DiscordApiClient | null,
  nowMs: number
) {
  const name = interaction.data?.name ?? '';

  if (name === 'audit') {
    return await executeAuditCommand(db, env, interaction, api, nowMs);
  }

  if (name === 'admin') {
    const perm = await checkAdminPermission(db, env, interaction);
    if (!perm.authorized) {
      return v2InteractionReply(
        errorNoticeV2(
          'Administrator Permission Required',
          'You do not have administrator permissions for the Sunmeadow Ranch Bot panel.'
        ),
        { ephemeral: true }
      );
    }
    const snap = await getAdminSnapshot(db, nowMs);
    return v2InteractionReply(
      renderAdminPanelV2(snap, { tab: 'overview', notice: `Signed in as **${perm.roleLabel}**` }),
      { ephemeral: true }
    );
  }

  const { owner, profile, wallet } = await syncDiscordUserProfile(db, user, env, nowMs);

  const subInfo = readSubcommand(interaction.data?.options);
  const cmdLabel = subInfo.sub ? `/${name} ${subInfo.sub}` : `/${name}`;
  await enqueueLogOutbox(db, {
    category: 'commands',
    dedupeKey: `cmd:${interaction.id}`,
    payload: {
      command: cmdLabel,
      owner,
      discordId: user.id,
      username: profile.username,
      avatarHash: profile.avatar_hash,
      guildId: interaction.guild_id ?? null,
      summary: `Ran ${cmdLabel} in ${interaction.guild_id ? 'server' : 'DM'}`,
      timestamp: nowMs,
    },
    nowMs,
  }).catch(() => {});

  if (name === 'profile') {
    const pendingCnt = await countPendingDeliveries(db, owner);
    return v2InteractionReply(renderProfileV2(profile, wallet, pendingCnt));
  }

  if (name === 'balance') {
    return v2InteractionReply(renderBalanceV2(profile, wallet));
  }

  if (name === 'inventory') {
    return v2InteractionReply(renderInventoryV2(profile));
  }

  if (name === 'transactions') {
    const page = Number(optVal(interaction.data?.options ?? [], 'page') ?? 1);
    const txPage = await getTransactionsPage(db, owner, page, 8);
    return v2InteractionReply(
      renderTransactionsV2(profile, txPage.rows, txPage.page, txPage.totalPages, txPage.totalCount)
    );
  }

  if (name === 'leaderboard') {
    const rawMetric = String(optVal(interaction.data?.options ?? [], 'metric') ?? 'coins');
    const metric = rawMetric === 'level' || rawMetric === 'animals' ? rawMetric : 'coins';
    const entries = await getLeaderboard(db, metric, 10);
    return v2InteractionReply(renderLeaderboardV2(metric, entries));
  }

  if (name === 'daily') {
    const res = await claimDailyBonus(db, user, nowMs);
    if (!res.ok) {
      return v2InteractionReply(errorNoticeV2('Daily Stipend', res.message), { ephemeral: true });
    }
    return v2InteractionReply(
      renderDailyResultV2({
        username: profile.global_name || profile.username,
        discordId: user.id,
        avatarHash: profile.avatar_hash,
        ...res,
      })
    );
  }

  if (name === 'link') {
    const code = String(optVal(interaction.data?.options ?? [], 'code') ?? '');
    const linked = await redeemWebLinkCode(db, {
      discordId: user.id,
      username: user.username ?? 'Rancher',
      avatarHash: user.avatar ?? null,
      code,
      now: nowMs,
    });
    if (!linked.ok) {
      return v2InteractionReply(errorNoticeV2('Ranch Link Failed', linked.error), { ephemeral: true });
    }
    return v2InteractionReply(
      [
        container(
          [
            text(
              `### 🔗 Browser Ranch Linked Successfully!\nYour browser cloud save is now unified with your Discord ranch account (\`${linked.targetOwner}\`).\nSynced ranch balance: **$${linked.mergedCoins.toLocaleString()}** coins.`
            ),
          ],
          { accentColor: RANCH_COLORS.meadow }
        ),
      ],
      { ephemeral: true }
    );
  }

  if (name === 'workers') {
    const overview = await getWorkersOverview(db, user, nowMs);
    return v2InteractionReply(renderWorkersV2(overview, { nowMs }));
  }

  if (name === 'games') {
    const { sub, opts } = readSubcommand(interaction.data?.options);
    if (!sub || sub === 'hub') {
      const cfg = await getGamblingConfig(db);
      return v2InteractionReply(renderGamblingHubV2(user, wallet.coins, cfg));
    }
    const wager = parsePositiveInt(optVal(opts, 'wager')) ?? 0;
    if (sub === 'coinflip') {
      const side = optVal(opts, 'side') === 'tails' ? 'tails' : 'heads';
      return renderGamblingOutcomeOrError(
        user,
        await playCoinFlip(db, user, wager, side, interaction.id, nowMs),
        false
      );
    }
    if (sub === 'dice') {
      const pick = String(optVal(opts, 'pick') ?? 'high') as Parameters<typeof playDice>[3];
      return renderGamblingOutcomeOrError(
        user,
        await playDice(db, user, wager, pick, interaction.id, nowMs),
        false
      );
    }
    if (sub === 'slots') {
      return renderGamblingOutcomeOrError(
        user,
        await playSlots(db, user, wager, interaction.id, nowMs),
        false
      );
    }
    if (sub === 'roulette') {
      const bet = String(optVal(opts, 'bet') ?? 'red').trim().toLowerCase();
      return renderGamblingOutcomeOrError(
        user,
        await playRoulette(db, user, wager, bet, interaction.id, nowMs),
        false
      );
    }
    if (sub === 'blackjack') {
      const bj = await startBlackjackSession(db, user, wager, interaction.id, nowMs);
      if (!bj.ok) return v2InteractionReply(errorNoticeV2('Blackjack Unavailable', bj.message), { ephemeral: true });
      return v2InteractionReply(renderBlackjackV2(user, bj.state));
    }
    if (sub === 'rps') {
      const mv = String(optVal(opts, 'move') ?? 'rock');
      const move = mv === 'paper' || mv === 'scissors' ? mv : 'rock';
      return renderGamblingOutcomeOrError(
        user,
        await playRps(db, user, wager, move, interaction.id, nowMs),
        false
      );
    }
  }

  if (name === 'auction') {
    const { sub, opts } = readSubcommand(interaction.data?.options);
    if (sub === 'bid') {
      const auctionId = String(optVal(opts, 'auction_id') ?? '').trim();
      const amount = parsePositiveInt(optVal(opts, 'amount')) ?? 0;
      const bidRes = await placeAuctionBid(db, { auctionId, user, amount, api, nowMs });
      if (!bidRes.ok) {
        return v2InteractionReply(errorNoticeV2('Bid Rejected', bidRes.message), { ephemeral: true });
      }
      const [auctions, bids] = await Promise.all([
        listAuctions(db, 'active', nowMs),
        getBidsForAuction(db, auctionId),
      ]);
      return v2InteractionReply(
        renderAuctionBrowserV2(auctions, {
          selected: bidRes.auction,
          bids,
          mode: 'active',
          userCoins: bidRes.newAvailableCoins,
          notice: `✅ Bid of **$${bidRes.bidAmount.toLocaleString()}** accepted into escrow!`,
        })
      );
    }

    const mode = sub === 'history' ? 'history' : 'active';
    const auctions = await listAuctions(db, mode, nowMs);
    const bids = auctions[0] ? await getBidsForAuction(db, auctions[0].id) : [];
    return v2InteractionReply(
      renderAuctionBrowserV2(auctions, { selected: auctions[0], bids, mode, userCoins: wallet.coins })
    );
  }

  return v2InteractionReply(errorNoticeV2('Unknown Command', `Command \`/${name}\` is not registered.`), {
    ephemeral: true,
  });
}

async function routeComponent(
  db: D1Like,
  env: BotEnv,
  interaction: DiscordInteraction,
  user: DiscordUserPayload,
  api: DiscordApiClient | null,
  nowMs: number
) {
  const customId = interaction.data?.custom_id ?? '';
  const values = interaction.data?.values ?? [];
  const parts = customId.split(':');
  const ns = parts[0];

  if (ns === 'sts') {
    const rl = await consumeRateLimit(db, 'sts_refresh', 2, 10_000, nowMs);
    if (!rl.allowed) {
      return v2InteractionReply(
        errorNoticeV2('Status Cooldown', `Status was just refreshed. Try again in **${rl.retryAfterSec}s**.`),
        { ephemeral: true }
      );
    }
    const panel = await getStatusPanelConfig(db);
    const snap = await buildLiveStatusSnapshot(db, panel.lastDiscordPingMs ?? null, nowMs);
    await updateConfigKey(
      db,
      'status_panel',
      {
        ...panel,
        lastUpdatedAt: nowMs,
        lastDbPingMs: snap.dbPingMs,
      },
      user.id,
      nowMs
    );
    return {
      type: InteractionCallbackType.UPDATE_MESSAGE,
      data: renderServerStatusV2(snap),
    };
  }

  if (ns === 'adm') {
    const perm = await checkAdminPermission(db, env, interaction);
    if (!perm.authorized || !perm.discordId) {
      return v2InteractionReply(
        errorNoticeV2('Permission Denied', 'Administrator authorization is required for this control.'),
        { ephemeral: true }
      );
    }
    const adminId = perm.discordId;
    const action = parts[1];

    if (action === 'tab' || action === 'tab_select') {
      const tab = (action === 'tab_select' ? values[0] : parts[2]) as AdminTab;
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(renderAdminPanelV2(snap, { tab }), { update: true });
    }
    if (action === 'toggle') {
      const flag = parts[2] as 'economyDaily' | 'workers' | 'auctions' | 'gambling' | 'activityLogs';
      await toggleFeatureFlag(db, flag, adminId, nowMs);
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, { tab: 'overview', notice: `Toggled feature \`${flag}\`.` }),
        { update: true }
      );
    }
    if (action === 'gmb_toggle') {
      const game = parts[2] as GamblingGameId;
      await toggleGamblingGame(db, game, adminId, nowMs);
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, { tab: 'gambling', notice: `Toggled **${game}**.` }),
        { update: true }
      );
    }
    if (action === 'chan_cat') {
      const selectedCat = values[0] as LogCategory;
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, { tab: 'channels', selectedChannelCat: selectedCat }),
        { update: true }
      );
    }
    if (action === 'chan_set') {
      const cat = parts[2] as LogCategory;
      const channelId = values[0] ?? null;
      await setLogChannelForCategory(db, cat, channelId, adminId, nowMs);
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, {
          tab: 'channels',
          selectedChannelCat: cat,
          notice: `Bound \`${cat}\` logs to <#${channelId}>.`,
        }),
        { update: true }
      );
    }
    if (action === 'chan_clear') {
      const cat = parts[2] as LogCategory;
      await setLogChannelForCategory(db, cat, null, adminId, nowMs);
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, { tab: 'channels', selectedChannelCat: cat, notice: `Cleared \`${cat}\` channel.` }),
        { update: true }
      );
    }
    if (action === 'auc_settle_now') {
      const res = await settleDueAuctions(db, api, nowMs);
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, {
          tab: 'auctions',
          notice: `Settled ${res.settledCount} expired auctions (${res.deliveredCount} deliveries queued).`,
        }),
        { update: true }
      );
    }
    if (action === 'auc_cancel_pick') {
      const auctionId = values[0];
      const auc = await getAuctionById(db, auctionId);
      if (!auc) {
        return v2InteractionReply(errorNoticeV2('Not Found', 'Selected auction does not exist.'), { ephemeral: true });
      }
      const token = await requestSensitiveConfirmation(db, adminId, 'cancel_auction', { auctionId }, nowMs);
      return v2InteractionReply(
        renderAdminConfirmationV2({
          token,
          action: 'cancel_auction',
          summary: `Cancel auction \`${auctionId}\` (**${auc.animal_name}**) and refund high bid **$${auc.high_bid.toLocaleString()}**?`,
        }),
        { update: true }
      );
    }
    if (action === 'flush_outbox') {
      const res = await flushLogOutbox(db, api, nowMs, 25);
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, {
          tab: 'errors',
          notice: `Outbox flush: ${res.sent} sent, ${res.skipped} skipped, ${res.failed} failed.`,
        }),
        { update: true }
      );
    }
    if (action === 'confirm_req') {
      const reqAction = parts[2] as 'maintenance_toggle' | 'purge_sessions';
      const token = await requestSensitiveConfirmation(db, adminId, reqAction, {}, nowMs);
      const desc =
        reqAction === 'maintenance_toggle'
          ? 'Toggle global **Maintenance Mode** for Sunmeadow Ranch & Discord Bot features?'
          : 'Sweep inactive player sessions (> 60s), settle expired auctions, and flush outbox?';
      return v2InteractionReply(
        renderAdminConfirmationV2({ token, action: reqAction, summary: desc }),
        { update: true }
      );
    }
    if (action === 'confirm_exec') {
      const execAction = parts[2] as 'maintenance_toggle' | 'adjust_coins' | 'cancel_auction' | 'purge_sessions';
      const token = parts[3];
      const execRes = await executeConfirmedAdminAction(db, api, {
        token,
        adminDiscordId: adminId,
        action: execAction,
        nowMs,
      });
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, {
          tab: 'overview',
          notice: execRes.ok ? execRes.summary : execRes.message,
        }),
        { update: true }
      );
    }
    if (action === 'modal') {
      const kind = parts[2];
      if (kind === 'player_search') return renderPlayerSearchModalV2();
      if (kind === 'adjust_coins') return renderAdjustCoinsModalV2();
      if (kind === 'create_auction') return renderCreateAuctionModalV2();
      if (kind === 'gmb_limits') {
        const cfg = await getGamblingConfig(db);
        return renderGamblingLimitsModalV2(cfg);
      }
    }
  }

  const { owner, profile, wallet } = await syncDiscordUserProfile(db, user, env, nowMs);

  if (ns === 'nav') {
    const dest = parts[1];
    if (dest === 'profile') {
      return v2InteractionReply(renderProfileV2(profile, wallet, await countPendingDeliveries(db, owner)), {
        update: true,
      });
    }
    if (dest === 'balance') {
      return v2InteractionReply(renderBalanceV2(profile, wallet), { update: true });
    }
    if (dest === 'inventory') {
      return v2InteractionReply(renderInventoryV2(profile), { update: true });
    }
    if (dest === 'daily') {
      const res = await claimDailyBonus(db, user, nowMs);
      if (!res.ok) return v2InteractionReply(errorNoticeV2('Daily Stipend', res.message), { ephemeral: true });
      return v2InteractionReply(
        renderDailyResultV2({
          username: profile.global_name || profile.username,
          discordId: user.id,
          avatarHash: profile.avatar_hash,
          ...res,
        }),
        { update: true }
      );
    }
    if (dest === 'transactions') {
      const pg = Number(parts[2] ?? 1);
      const txPage = await getTransactionsPage(db, owner, pg, 8);
      return v2InteractionReply(
        renderTransactionsV2(profile, txPage.rows, txPage.page, txPage.totalPages, txPage.totalCount),
        { update: true }
      );
    }
    if (dest === 'workers') {
      return v2InteractionReply(renderWorkersV2(await getWorkersOverview(db, user, nowMs), { nowMs }), {
        update: true,
      });
    }
    if (dest === 'games') {
      return v2InteractionReply(renderGamblingHubV2(user, wallet.coins, await getGamblingConfig(db)), {
        update: true,
      });
    }
    if (dest === 'auctions') {
      const auctions = await listAuctions(db, 'active', nowMs);
      const bids = auctions[0] ? await getBidsForAuction(db, auctions[0].id) : [];
      return v2InteractionReply(
        renderAuctionBrowserV2(auctions, { selected: auctions[0], bids, mode: 'active', userCoins: wallet.coins }),
        { update: true }
      );
    }
  }

  if (ns === 'lb') {
    const metric = parts[1] === 'level' || parts[1] === 'animals' ? parts[1] : 'coins';
    return v2InteractionReply(renderLeaderboardV2(metric, await getLeaderboard(db, metric, 10)), {
      update: true,
    });
  }

  if (ns === 'wrk') {
    const op = parts[1];
    if (op === 'home' || op === 'history') {
      const ov = await getWorkersOverview(db, user, nowMs);
      return v2InteractionReply(renderWorkersV2(ov, { showHistory: op === 'history', nowMs }), { update: true });
    }
    if (op === 'collect') {
      const col = await collectCompletedShiftsForOwner(db, owner, user.id, nowMs);
      const ov = await getWorkersOverview(db, user, nowMs);
      const note =
        col.collectedCount > 0
          ? `🎁 Collected **${col.collectedCount}** shift(s): **+$${col.totalCoins}**, **+${col.totalXp} XP**${
              col.deliveriesQueued ? `, ${col.deliveriesQueued} chest bundle(s) queued` : ''
            }.`
          : 'No finished shifts ready to collect yet.';
      return v2InteractionReply(renderWorkersV2(ov, { notice: note, nowMs }), { update: true });
    }
    if (op === 'assign') {
      const [wIdRaw, durRaw, tierRaw] = (values[0] ?? '').split(':');
      const workerId = wIdRaw as FarmWorkerId;
      const durNum = Number(durRaw);
      const durationMin = (SHIFT_DURATIONS_MIN.includes(durNum as ShiftDurationMin) ? durNum : 120) as ShiftDurationMin;
      const tier = Number(tierRaw ?? 1);
      const res = await startWorkerShift(db, {
        owner,
        discordId: user.id,
        workerId,
        durationMin,
        tier,
        idempotencySeed: interaction.id,
        nowMs,
      });
      const ov = await getWorkersOverview(db, user, nowMs);
      return v2InteractionReply(
        renderWorkersV2(ov, {
          notice: res.ok ? `✅ Dispatched **${workerId}** (${durationMin}m)!` : `⚠️ ${res.message}`,
          nowMs,
        }),
        { update: true }
      );
    }
    if (op === 'auto') {
      const wId = parts[2] as FarmWorkerId;
      const toggled = await toggleWorkerAutoRule(db, { owner, workerId: wId, nowMs });
      const ov = await getWorkersOverview(db, user, nowMs);
      return v2InteractionReply(
        renderWorkersV2(ov, {
          notice: `Auto-renew for **${wId}** is now **${toggled.enabled ? 'ON' : 'OFF'}**.`,
          nowMs,
        }),
        { update: true }
      );
    }
    if (op === 'cancel') {
      const shiftId = parts[2];
      const res = await reassignWorkerShift(db, {
        owner,
        discordId: user.id,
        cancelShiftId: shiftId,
        idempotencySeed: interaction.id,
        nowMs,
      });
      const ov = await getWorkersOverview(db, user, nowMs);
      return v2InteractionReply(
        renderWorkersV2(ov, {
          notice: res.ok ? `Cancelled active shift (refunded **$${res.refunded}**). Pick a new task above!` : res.message,
          nowMs,
        }),
        { update: true }
      );
    }
  }

  if (ns === 'gmb') {
    const op = parts[1];
    if (op === 'modal') {
      return renderCustomWagerModalV2();
    }
    if (op === 'play') {
      const game = parts[2] as GamblingGameId;
      const wager = parsePositiveInt(parts[3]) ?? 25;
      const pick = parts[4] ?? 'heads';
      if (game === 'coinflip') {
        return renderGamblingOutcomeOrError(
          user,
          await playCoinFlip(db, user, wager, pick === 'tails' ? 'tails' : 'heads', interaction.id, nowMs),
          true
        );
      }
      if (game === 'dice') {
        return renderGamblingOutcomeOrError(
          user,
          await playDice(db, user, wager, pick as Parameters<typeof playDice>[3], interaction.id, nowMs),
          true
        );
      }
      if (game === 'slots') {
        return renderGamblingOutcomeOrError(
          user,
          await playSlots(db, user, wager, interaction.id, nowMs),
          true
        );
      }
      if (game === 'roulette') {
        return renderGamblingOutcomeOrError(
          user,
          await playRoulette(db, user, wager, pick, interaction.id, nowMs),
          true
        );
      }
      if (game === 'rps') {
        const mv = pick === 'paper' || pick === 'scissors' ? pick : 'rock';
        return renderGamblingOutcomeOrError(
          user,
          await playRps(db, user, wager, mv, interaction.id, nowMs),
          true
        );
      }
      if (game === 'blackjack') {
        const bj = await startBlackjackSession(db, user, wager, interaction.id, nowMs);
        if (!bj.ok) return v2InteractionReply(errorNoticeV2('Blackjack Unavailable', bj.message), { ephemeral: true });
        return v2InteractionReply(renderBlackjackV2(user, bj.state), { update: true });
      }
    }
    if (op === 'bj') {
      const sessionId = parts[2];
      const act = parts[3] === 'hit' || parts[3] === 'double' ? parts[3] : 'stand';
      const res = await advanceBlackjackSession(db, sessionId, user.id, act, nowMs);
      if (!res.ok) return v2InteractionReply(errorNoticeV2('Blackjack Session', res.message), { ephemeral: true });
      return v2InteractionReply(renderBlackjackV2(user, res.state), { update: true });
    }
  }

  if (ns === 'auc') {
    const op = parts[1];
    if (op === 'list' || op === 'select' || op === 'view') {
      const mode = (op === 'list' ? parts[2] : op === 'select' ? parts[2] : parts[3]) === 'history' ? 'history' : 'active';
      const targetId = op === 'select' ? values[0] : op === 'view' ? parts[2] : undefined;
      const auctions = await listAuctions(db, mode, nowMs);
      const selected = (targetId ? auctions.find((a) => a.id === targetId) : undefined) ?? auctions[0] ?? null;
      const bids = selected ? await getBidsForAuction(db, selected.id) : [];
      return v2InteractionReply(
        renderAuctionBrowserV2(auctions, { selected, bids, mode, userCoins: wallet.coins }),
        { update: true }
      );
    }
    if (op === 'bid_modal') {
      const auc = await getAuctionById(db, parts[2]);
      if (!auc || auc.status !== 'active') {
        return v2InteractionReply(errorNoticeV2('Auction Unavailable', 'This auction is no longer open.'), {
          ephemeral: true,
        });
      }
      return renderAuctionBidModalV2(auc);
    }
    if (op === 'quick') {
      const auctionId = parts[2];
      const amount = parsePositiveInt(parts[3]) ?? 0;
      const bidRes = await placeAuctionBid(db, { auctionId, user, amount, api, nowMs });
      if (!bidRes.ok) {
        return v2InteractionReply(errorNoticeV2('Bid Rejected', bidRes.message), { ephemeral: true });
      }
      const [auctions, bids] = await Promise.all([
        listAuctions(db, 'active', nowMs),
        getBidsForAuction(db, auctionId),
      ]);
      return v2InteractionReply(
        renderAuctionBrowserV2(auctions, {
          selected: bidRes.auction,
          bids,
          mode: 'active',
          userCoins: bidRes.newAvailableCoins,
          notice: `✅ Bid of **$${bidRes.bidAmount.toLocaleString()}** locked in escrow!`,
        }),
        { update: true }
      );
    }
  }

  return v2InteractionReply(errorNoticeV2('Unknown Button', 'This interaction control is unrecognized or expired.'), {
    ephemeral: true,
  });
}

async function routeModal(
  db: D1Like,
  env: BotEnv,
  interaction: DiscordInteraction,
  user: DiscordUserPayload,
  api: DiscordApiClient | null,
  nowMs: number
) {
  const customId = interaction.data?.custom_id ?? '';
  const fields = extractModalFields(interaction);

  if (customId.startsWith('adm:modal_submit:')) {
    const perm = await checkAdminPermission(db, env, interaction);
    if (!perm.authorized || !perm.discordId) {
      return v2InteractionReply(errorNoticeV2('Permission Denied', 'Administrator access required.'), {
        ephemeral: true,
      });
    }
    const adminId = perm.discordId;
    const modalKind = customId.split(':')[2];

    if (modalKind === 'player_search') {
      const [snap, found] = await Promise.all([
        getAdminSnapshot(db, nowMs),
        searchPlayerForAdmin(db, fields.query ?? ''),
      ]);
      return v2InteractionReply(
        renderAdminPanelV2(snap, {
          tab: 'players',
          foundPlayers: found,
          notice: `Search query: \`${sanitizeText(fields.query ?? '', 40)}\``,
        }),
        { ephemeral: true }
      );
    }

    if (modalKind === 'adjust_coins') {
      const rawTarget = sanitizeText(fields.target ?? '', 64);
      const targetOwner = rawTarget.includes(':') ? rawTarget : `discord:${rawTarget}`;
      const delta = Math.trunc(Number(fields.delta ?? 0));
      const reason = sanitizeText(fields.reason ?? 'Admin balance adjustment', 120);
      if (!rawTarget || !Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 10_000_000) {
        return v2InteractionReply(
          errorNoticeV2('Invalid Input', 'Provide a valid Discord ID/owner and non-zero integer delta.'),
          { ephemeral: true }
        );
      }
      const token = await requestSensitiveConfirmation(
        db,
        adminId,
        'adjust_coins',
        { targetOwner, delta, reason },
        nowMs
      );
      return v2InteractionReply(
        renderAdminConfirmationV2({
          token,
          action: 'adjust_coins',
          summary: `Adjust balance of \`${targetOwner}\` by **${delta >= 0 ? '+' : ''}${delta.toLocaleString()}** coins?\nReason: *${reason}*`,
        }),
        { ephemeral: true }
      );
    }

    if (modalKind === 'create_auction') {
      const speciesRaw = sanitizeText(fields.species ?? '', 20).toLowerCase() as AnimalSpecies;
      const startingBid = parsePositiveInt(fields.starting_bid) ?? 100;
      const durationMin = parsePositiveInt(fields.duration_min) ?? 60;
      if (!ANIMAL_SPECIES_LIST.includes(speciesRaw)) {
        return v2InteractionReply(
          errorNoticeV2('Invalid Species', `Allowed species: ${ANIMAL_SPECIES_LIST.join(', ')}`),
          { ephemeral: true }
        );
      }
      const created = await createAuctionListing(db, {
        species: speciesRaw,
        animalName: fields.animal_name,
        startingBid,
        durationMin,
        description: fields.description,
        createdByDiscordId: adminId,
        nowMs,
      });
      if (!created.ok) {
        return v2InteractionReply(errorNoticeV2('Auction Creation Failed', created.message), { ephemeral: true });
      }
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, {
          tab: 'auctions',
          notice: `✅ Launched auction #${created.auction.id} (**${created.auction.animal_name}**) starting at **$${startingBid}**.`,
        }),
        { ephemeral: true }
      );
    }

    if (modalKind === 'gmb_limits') {
      const cfg = await updateGamblingLimits(db, {
        minBet: parsePositiveInt(fields.min_bet) ?? 5,
        maxBet: parsePositiveInt(fields.max_bet) ?? 2500,
        cooldownSec: Math.max(0, Math.trunc(Number(fields.cooldown ?? 8))),
        dailyPlayCap: parsePositiveInt(fields.daily_cap) ?? 200,
        adminDiscordId: adminId,
        nowMs,
      });
      const snap = await getAdminSnapshot(db, nowMs);
      return v2InteractionReply(
        renderAdminPanelV2(snap, {
          tab: 'gambling',
          notice: `Updated limits: $${cfg.minBet}–$${cfg.maxBet}, ${cfg.cooldownSec}s cooldown, ${cfg.dailyPlayCap}/day cap.`,
        }),
        { ephemeral: true }
      );
    }
  }

  if (customId === 'gmb:modal_submit') {
    const game = sanitizeText(fields.game ?? 'coinflip', 20).toLowerCase() as GamblingGameId;
    const wager = parsePositiveInt(fields.wager) ?? 0;
    const pick = sanitizeText(fields.pick ?? 'heads', 24).toLowerCase();

    if (game === 'coinflip') {
      return renderGamblingOutcomeOrError(
        user,
        await playCoinFlip(db, user, wager, pick === 'tails' ? 'tails' : 'heads', interaction.id, nowMs),
        false
      );
    }
    if (game === 'dice') {
      return renderGamblingOutcomeOrError(
        user,
        await playDice(db, user, wager, (pick || 'high') as Parameters<typeof playDice>[3], interaction.id, nowMs),
        false
      );
    }
    if (game === 'slots') {
      return renderGamblingOutcomeOrError(user, await playSlots(db, user, wager, interaction.id, nowMs), false);
    }
    if (game === 'roulette') {
      return renderGamblingOutcomeOrError(
        user,
        await playRoulette(db, user, wager, pick || 'red', interaction.id, nowMs),
        false
      );
    }
    if (game === 'rps') {
      const mv = pick === 'paper' || pick === 'scissors' ? pick : 'rock';
      return renderGamblingOutcomeOrError(user, await playRps(db, user, wager, mv, interaction.id, nowMs), false);
    }
    if (game === 'blackjack') {
      const bj = await startBlackjackSession(db, user, wager, interaction.id, nowMs);
      if (!bj.ok) return v2InteractionReply(errorNoticeV2('Blackjack Unavailable', bj.message), { ephemeral: true });
      return v2InteractionReply(renderBlackjackV2(user, bj.state));
    }
    return v2InteractionReply(
      errorNoticeV2('Unknown Game', 'Valid games: coinflip, dice, slots, roulette, blackjack, rps.'),
      { ephemeral: true }
    );
  }

  if (customId.startsWith('auc:bid_submit:')) {
    const auctionId = customId.split(':')[2];
    const amount = parsePositiveInt(fields.amount) ?? 0;
    const bidRes = await placeAuctionBid(db, { auctionId, user, amount, api, nowMs });
    if (!bidRes.ok) {
      return v2InteractionReply(errorNoticeV2('Bid Rejected', bidRes.message), { ephemeral: true });
    }
    const [auctions, bids] = await Promise.all([
      listAuctions(db, 'active', nowMs),
      getBidsForAuction(db, auctionId),
    ]);
    return v2InteractionReply(
      renderAuctionBrowserV2(auctions, {
        selected: bidRes.auction,
        bids,
        mode: 'active',
        userCoins: bidRes.newAvailableCoins,
        notice: `✅ Bid of **$${bidRes.bidAmount.toLocaleString()}** accepted into escrow!`,
      })
    );
  }

  return v2InteractionReply(errorNoticeV2('Unknown Form', 'Submitted form could not be matched.'), { ephemeral: true });
}

export async function prepareDeferredAudit(
  db: D1Like,
  env: BotEnv,
  interaction: DiscordInteraction,
  nowMs = Date.now()
): Promise<
  | { ok: true; adminDiscordId: string }
  | { ok: false; errorReply: Record<string, unknown> }
> {
  const user = extractDiscordUser(interaction);
  if (!user) {
    return {
      ok: false,
      errorReply: v2InteractionReply(errorNoticeV2('Authentication Error', 'Missing Discord user identity.'), {
        ephemeral: true,
      }),
    };
  }
  const freshNonce = await claimInteractionNonce(db, interaction.id, user.id, nowMs);
  if (!freshNonce) {
    return {
      ok: false,
      errorReply: v2InteractionReply(
        errorNoticeV2('Duplicate Interaction Ignored', 'That interaction was already processed safely.'),
        { ephemeral: true }
      ),
    };
  }
  const rl = await consumeRateLimit(db, `audit:${user.id}`, 3, 60_000, nowMs);
  if (!rl.allowed) {
    return {
      ok: false,
      errorReply: v2InteractionReply(
        errorNoticeV2('Rate Limit', `Please wait **${rl.retryAfterSec}s** before re-running \`/audit\`.`),
        { ephemeral: true }
      ),
    };
  }
  const perm = await checkAdminPermission(db, env, interaction);
  if (!perm.authorized || !perm.discordId) {
    return {
      ok: false,
      errorReply: v2InteractionReply(
        errorNoticeV2(
          'Administrator Permission Required',
          'Only authorized bot/server administrators can run `/audit`.'
        ),
        { ephemeral: true }
      ),
    };
  }
  if (!interaction.guild_id) {
    return {
      ok: false,
      errorReply: v2InteractionReply(
        errorNoticeV2('Server Required', 'Run `/audit` inside the Discord server where you want logging channels created.'),
        { ephemeral: true }
      ),
    };
  }
  return { ok: true, adminDiscordId: perm.discordId };
}

function buildAuditReplyData(res: Awaited<ReturnType<typeof runGuildAuditSetup>>) {
  if (!res.ok) {
    return v2MessagePayload(errorNoticeV2('Audit Setup Failed', res.message), { ephemeral: true });
  }
  return v2MessagePayload(
    [
      container(
        [
          text(
            [
              '### 🛡️ Sunmeadow Ranch Audit Channels Configured',
              `Created **${res.createdCount}** channel(s), reused **${res.reusedCount}** existing channel(s) inside <#${res.categoryId}>.`,
            ].join('\n')
          ),
          text(
            [
              `• **Newcomers (First Joins):** <#${res.channels.newcomers}>`,
              `• **Player Activity (Returns & Exits):** <#${res.channels.sessions}>`,
              `• **Auctions & User Actions:** <#${res.channels.actions}>`,
              `• **Bot Servers (Added/Removed):** <#${res.channels.servers}>`,
              `• **Live Game Status Panel (Fixed):** <#${res.channels.status}>`,
            ].join('\n')
          ),
          text(
            'All future newcomers ("New user joined"), returning sessions, auctions, command actions, server additions, and live status refreshes are automatically routed using **Discord Components V2**.'
          ),
        ],
        { accentColor: RANCH_COLORS.meadow }
      ),
    ],
    { ephemeral: true }
  );
}

export async function executeDeferredAuditPatch(
  db: D1Like,
  _env: BotEnv,
  interaction: DiscordInteraction,
  adminDiscordId: string,
  api: DiscordApiClient | null,
  nowMs = Date.now()
): Promise<void> {
  const res = await runGuildAuditSetup(db, api, {
    guildId: interaction.guild_id!,
    adminDiscordId,
    nowMs,
  });
  const data = buildAuditReplyData(res);
  if (api) {
    await api.editOriginalResponse(interaction.token, data).catch(() => {});
  }
}

async function executeAuditCommand(
  db: D1Like,
  env: BotEnv,
  interaction: DiscordInteraction,
  api: DiscordApiClient | null,
  nowMs: number
) {
  const perm = await checkAdminPermission(db, env, interaction);
  if (!perm.authorized || !perm.discordId) {
    return v2InteractionReply(
      errorNoticeV2('Administrator Permission Required', 'Only authorized bot/server administrators can run `/audit`.'),
      { ephemeral: true }
    );
  }
  if (!interaction.guild_id) {
    return v2InteractionReply(
      errorNoticeV2('Server Required', 'Run `/audit` inside a Discord server where channels can be created.'),
      { ephemeral: true }
    );
  }
  const res = await runGuildAuditSetup(db, api, {
    guildId: interaction.guild_id,
    adminDiscordId: perm.discordId,
    nowMs,
  });
  return {
    type: InteractionCallbackType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildAuditReplyData(res),
  };
}
