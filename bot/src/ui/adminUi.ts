import { ANIMAL_RULE_SPECS, type AnimalSpecies } from '../../../shared/gameRules';
import type { AdminSnapshot } from '../services/admin';
import {
  ButtonStyle,
  TextInputStyle,
  type LogCategory,
  type PlayerProfileRow,
  type PlayerWalletRow,
} from '../types';
import {
  RANCH_COLORS,
  actionRow,
  button,
  channelSelect,
  container,
  modalLabel,
  separator,
  stringSelect,
  text,
  textInput,
  v2ModalReply,
} from './v2';

export type AdminTab = 'overview' | 'players' | 'economy' | 'auctions' | 'gambling' | 'channels' | 'errors';

const TAB_ROW = (activeTab: AdminTab) =>
  actionRow([
    stringSelect({
      customId: 'adm:tab_select',
      placeholder: 'Select Admin Panel Section…',
      options: [
        { label: 'Overview & Toggles', value: 'overview', default: activeTab === 'overview', emoji: { name: '📊' } },
        { label: 'Players & Sessions', value: 'players', default: activeTab === 'players', emoji: { name: '🧑‍🌾' } },
        { label: 'Economy & Ledger', value: 'economy', default: activeTab === 'economy', emoji: { name: '💰' } },
        { label: 'Auction Manager', value: 'auctions', default: activeTab === 'auctions', emoji: { name: '🐄' } },
        { label: 'Gambling Settings', value: 'gambling', default: activeTab === 'gambling', emoji: { name: '🎲' } },
        { label: 'Logging Channels', value: 'channels', default: activeTab === 'channels', emoji: { name: '📣' } },
        { label: 'Errors & Audit Log', value: 'errors', default: activeTab === 'errors', emoji: { name: '🛡️' } },
      ],
    }),
  ]);

export function renderAdminPanelV2(
  snap: AdminSnapshot,
  opts?: {
    tab?: AdminTab;
    notice?: string;
    selectedChannelCat?: LogCategory;
    foundPlayers?: Array<{ profile: PlayerProfileRow; wallet: PlayerWalletRow }>;
  }
) {
  const tab = opts?.tab ?? 'overview';
  const noticeBlock = opts?.notice ? `\n> ${opts.notice}` : '';
  const body: Parameters<typeof container>[0] = [
    text(
      `## 🛠️ Sunmeadow Ranch Bot — Administrator Dashboard\nStatus: ${
        snap.features.maintenance ? '🔴 **MAINTENANCE MODE ACTIVE**' : '🟢 **ONLINE**'
      }${noticeBlock}`
    ),
    TAB_ROW(tab),
    separator(true, 1),
  ];

  if (tab === 'overview') {
    body.push(
      text(
        [
          `👥 **Active Players Now:** ${snap.stats.activePlayers} • **DAU:** ${snap.stats.dailyActivePlayers} • **MAU:** ${snap.stats.monthlyActivePlayers} • **Total Registered:** ${snap.stats.totalRegisteredPlayers}`,
          `🪙 **Circulation:** $${snap.economy.totalCoins.toLocaleString()} coins (+$${snap.economy.totalEscrow.toLocaleString()} escrow)`,
          `🐄 **Live Auctions:** ${snap.auctions.length} • 📬 **Outbox Queue:** ${snap.economy.outboxPending} • ⚠️ **Logged Errors:** ${snap.stats.recentErrors.length}`,
          `**Modules:** Daily ${snap.features.economyDaily ? '✅' : '⛔'} | Workers ${snap.features.workers ? '✅' : '⛔'} | Auctions ${snap.features.auctions ? '✅' : '⛔'} | Entertainment ${snap.features.gambling ? '✅' : '⛔'} | Activity Logs ${snap.features.activityLogs ? '✅' : '⛔'}`,
        ].join('\n')
      ),
      separator(true, 1),
      actionRow([
        button({ customId: 'adm:toggle:economyDaily', label: 'Daily', style: snap.features.economyDaily ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:toggle:workers', label: 'Workers', style: snap.features.workers ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:toggle:auctions', label: 'Auctions', style: snap.features.auctions ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:toggle:gambling', label: 'Games', style: snap.features.gambling ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:toggle:activityLogs', label: 'Logs', style: snap.features.activityLogs ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
      ]),
      actionRow([
        button({
          customId: 'adm:confirm_req:maintenance_toggle',
          label: snap.features.maintenance ? 'Disable Maintenance' : 'Enable Maintenance',
          style: ButtonStyle.DANGER,
          emoji: '🚧',
        }),
        button({
          customId: 'adm:confirm_req:purge_sessions',
          label: 'Run Cron Sync & Sweep Now',
          style: ButtonStyle.PRIMARY,
          emoji: '🔄',
        }),
      ])
    );
  } else if (tab === 'players') {
    const sessLines =
      snap.activeSessions.length > 0
        ? snap.activeSessions
            .map(
              (s) =>
                `• **${s.username ?? s.owner}** (\`${s.source}\`) — ping <t:${Math.floor(s.last_heartbeat_at / 1000)}:R>`
            )
            .join('\n')
        : 'No active player game sessions right now.';

    const foundText =
      opts?.foundPlayers && opts.foundPlayers.length > 0
        ? `\n\n**Search Results**\n${opts.foundPlayers
            .map(
              ({ profile, wallet }) =>
                `• **${profile.global_name || profile.username}** (\`${profile.owner}\`) — Lv ${profile.level}, **$${wallet.coins.toLocaleString()}** coins, $${wallet.escrow_coins} escrow`
            )
            .join('\n')}`
        : opts?.foundPlayers
          ? '\n\n**Search Results:** No matching ranchers found.'
          : '';

    body.push(
      text(`**Active Game Sessions (${snap.activeSessions.length})**\n${sessLines}${foundText}`),
      separator(true, 1),
      actionRow([
        button({ customId: 'adm:modal:player_search', label: 'Search Player', style: ButtonStyle.PRIMARY, emoji: '🔍' }),
        button({ customId: 'adm:modal:adjust_coins', label: 'Adjust Player Coins', style: ButtonStyle.DANGER, emoji: '🪙' }),
        button({ customId: 'adm:confirm_req:purge_sessions', label: 'Sweep Stale Sessions', style: ButtonStyle.SECONDARY, emoji: '🧹' }),
      ])
    );
  } else if (tab === 'economy') {
    const txLines =
      snap.recentTx.length > 0
        ? snap.recentTx
            .map(
              (t) =>
                `• \`${t.owner}\` **${t.delta >= 0 ? '+' : ''}${t.delta}** \`${t.type}\` → **$${t.after_coins}** (<t:${Math.floor(t.created_at / 1000)}:R>)`
            )
            .join('\n')
        : 'No recent transactions.';
    body.push(
      text(
        `**Economy Totals**\nCirculation: **$${snap.economy.totalCoins.toLocaleString()}** • Auction Escrow: **$${snap.economy.totalEscrow.toLocaleString()}**\nLifetime Earned: $${snap.economy.totalEarned.toLocaleString()} • Spent: $${snap.economy.totalSpent.toLocaleString()}\n\n**Latest Transactions**\n${txLines}`
      ),
      actionRow([
        button({ customId: 'adm:modal:adjust_coins', label: 'Adjust Player Coins', style: ButtonStyle.DANGER, emoji: '🪙' }),
        button({ customId: 'adm:tab:economy', label: 'Refresh Ledger', style: ButtonStyle.SECONDARY, emoji: '🔄' }),
      ])
    );
  } else if (tab === 'auctions') {
    const aucLines =
      snap.auctions.length > 0
        ? snap.auctions
            .map(
              (a) =>
                `• \`${a.id}\` **${a.animal_name}** (${ANIMAL_RULE_SPECS[a.species as AnimalSpecies]?.name ?? a.species}) — \`${a.status}\` High **$${a.high_bid}** (Ends <t:${Math.floor(a.ends_at / 1000)}:R>)`
            )
            .join('\n')
        : 'No live or scheduled auctions.';
    body.push(
      text(`**Auction Marketplace Management**\n${aucLines}`),
      separator(true, 1),
      ...(snap.auctions.length > 0
        ? [
            actionRow([
              stringSelect({
                customId: 'adm:auc_cancel_pick',
                placeholder: 'Select auction to cancel & refund…',
                options: snap.auctions.slice(0, 15).map((a) => ({
                  label: `Cancel #${a.id} — ${a.animal_name}`,
                  value: a.id,
                  description: `${a.status} · High bid $${a.high_bid}`,
                })),
              }),
            ]),
          ]
        : []),
      actionRow([
        button({ customId: 'adm:modal:create_auction', label: 'Launch New Auction', style: ButtonStyle.SUCCESS, emoji: '🐄' }),
        button({ customId: 'adm:auc_settle_now', label: 'Settle Expired Now', style: ButtonStyle.PRIMARY, emoji: '🏁' }),
      ])
    );
  } else if (tab === 'gambling') {
    const g = snap.gambling;
    body.push(
      text(
        [
          `**Master Entertainment Switch:** ${snap.features.gambling ? '🟢 ENABLED' : '🔴 DISABLED'}`,
          `**Bet Bounds:** $${g.minBet} – $${g.maxBet.toLocaleString()} • **Cooldown:** ${g.cooldownSec}s • **Daily Cap:** ${g.dailyPlayCap}`,
          `**Games:** ${Object.entries(g.enabledGames)
            .map(([k, v]) => `${v ? '✅' : '⛔'} ${k}`)
            .join(' | ')}`,
        ].join('\n')
      ),
      actionRow([
        button({ customId: 'adm:gmb_toggle:coinflip', label: 'Coinflip', style: g.enabledGames.coinflip ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:gmb_toggle:dice', label: 'Dice', style: g.enabledGames.dice ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:gmb_toggle:slots', label: 'Slots', style: g.enabledGames.slots ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:gmb_toggle:roulette', label: 'Roulette', style: g.enabledGames.roulette ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:gmb_toggle:blackjack', label: 'Blackjack', style: g.enabledGames.blackjack ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
      ]),
      actionRow([
        button({ customId: 'adm:gmb_toggle:rps', label: 'RPS', style: g.enabledGames.rps ? ButtonStyle.SUCCESS : ButtonStyle.SECONDARY }),
        button({ customId: 'adm:modal:gmb_limits', label: 'Edit Limits & Cooldown', style: ButtonStyle.PRIMARY, emoji: '⚙️' }),
      ])
    );
  } else if (tab === 'channels') {
    const selectedCat: LogCategory = opts?.selectedChannelCat ?? 'sessions';
    const chanLines = (Object.entries(snap.channels) as Array<[LogCategory, string | null]>)
      .map(([cat, ch]) => `• **${cat}:** ${ch ? `<#${ch}>` : '*Not configured*'}`)
      .join('\n');

    body.push(
      text(`**Activity & System Log Channels**\nCurrently editing category: **\`${selectedCat}\`**\n\n${chanLines}`),
      actionRow([
        stringSelect({
          customId: 'adm:chan_cat',
          placeholder: 'Pick log category to configure…',
          options: [
            { label: 'Newcomers (First Joins)', value: 'registrations', default: selectedCat === 'registrations' },
            { label: 'Player Activity (Returns & Exits)', value: 'sessions', default: selectedCat === 'sessions' },
            { label: 'User Actions & Commands', value: 'commands', default: selectedCat === 'commands' },
            { label: 'Animal Auctions', value: 'auctions', default: selectedCat === 'auctions' },
            { label: 'Bot Servers Added / Removed', value: 'servers', default: selectedCat === 'servers' },
            { label: 'Player Milestones', value: 'milestones', default: selectedCat === 'milestones' },
            { label: 'Economy Transactions', value: 'economy', default: selectedCat === 'economy' },
            { label: 'Account Changes & Links', value: 'accounts', default: selectedCat === 'accounts' },
            { label: 'Backend Errors', value: 'errors', default: selectedCat === 'errors' },
            { label: 'Admin Audit Log', value: 'admin', default: selectedCat === 'admin' },
          ],
        }),
      ]),
      actionRow([
        channelSelect({
          customId: `adm:chan_set:${selectedCat}`,
          channelTypes: [0, 5],
          placeholder: `Assign Discord channel for ${selectedCat}…`,
        }),
      ]),
      actionRow([
        button({ customId: `adm:chan_clear:${selectedCat}`, label: `Clear ${selectedCat}`, style: ButtonStyle.DANGER }),
      ])
    );
  } else {
    const errLines =
      snap.stats.recentErrors.length > 0
        ? snap.stats.recentErrors
            .slice(0, 5)
            .map(
              (e) =>
                `• \`${e.source}\` **${e.code}**: ${e.message.slice(0, 90)} (<t:${Math.floor(e.created_at / 1000)}:R>)`
            )
            .join('\n')
        : 'Zero backend errors logged.';

    const auditLines =
      snap.auditLogs.length > 0
        ? snap.auditLogs
            .slice(0, 5)
            .map(
              (a) =>
                `• <@${a.admin_discord_id}> \`${a.action}\`${a.target_owner ? ` on \`${a.target_owner}\`` : ''} (<t:${Math.floor(a.created_at / 1000)}:R>)`
            )
            .join('\n')
        : 'No admin audit actions recorded yet.';

    body.push(
      text(`**Recent Backend Errors**\n${errLines}\n\n**Recent Admin Audit Actions**\n${auditLines}`),
      actionRow([
        button({ customId: 'adm:flush_outbox', label: 'Flush Log Outbox', style: ButtonStyle.PRIMARY, emoji: '📤' }),
        button({ customId: 'adm:tab:errors', label: 'Refresh', style: ButtonStyle.SECONDARY, emoji: '🔄' }),
      ])
    );
  }

  return [
    container(body, {
      accentColor: snap.features.maintenance ? RANCH_COLORS.barn : RANCH_COLORS.sky,
    }),
  ];
}

export function renderAdminConfirmationV2(opts: {
  token: string;
  action: 'maintenance_toggle' | 'adjust_coins' | 'cancel_auction' | 'purge_sessions';
  summary: string;
}) {
  return [
    container(
      [
        text(`### ⚠️ Confirm Sensitive Administrator Action\n${opts.summary}`),
        separator(true, 1),
        actionRow([
          button({
            customId: `adm:confirm_exec:${opts.action}:${opts.token}`,
            label: 'Confirm & Execute',
            style: ButtonStyle.DANGER,
            emoji: '✅',
          }),
          button({
            customId: 'adm:tab:overview',
            label: 'Cancel',
            style: ButtonStyle.SECONDARY,
          }),
        ]),
      ],
      { accentColor: RANCH_COLORS.barn }
    ),
  ];
}

export function renderPlayerSearchModalV2() {
  return v2ModalReply({
    customId: 'adm:modal_submit:player_search',
    title: 'Search Rancher Profile',
    components: [
      modalLabel(
        'Discord ID, Owner Key, or Username',
        textInput({
          customId: 'query',
          style: TextInputStyle.SHORT,
          placeholder: 'e.g. 123456789012345678 or Clover',
          required: true,
          maxLength: 64,
        })
      ),
    ],
  });
}

export function renderAdjustCoinsModalV2() {
  return v2ModalReply({
    customId: 'adm:modal_submit:adjust_coins',
    title: 'Adjust Rancher Balance',
    components: [
      modalLabel(
        'Target Owner or Discord User ID',
        textInput({
          customId: 'target',
          style: TextInputStyle.SHORT,
          placeholder: 'Discord ID or discord:123...',
          required: true,
          maxLength: 64,
        })
      ),
      modalLabel(
        'Coin Delta (e.g. 500 or -200)',
        textInput({
          customId: 'delta',
          style: TextInputStyle.SHORT,
          placeholder: 'Positive or negative integer',
          required: true,
          maxLength: 10,
        })
      ),
      modalLabel(
        'Audit Reason',
        textInput({
          customId: 'reason',
          style: TextInputStyle.SHORT,
          placeholder: 'Bug compensation, event prize, etc.',
          required: true,
          maxLength: 100,
        })
      ),
    ],
  });
}

export function renderCreateAuctionModalV2() {
  return v2ModalReply({
    customId: 'adm:modal_submit:create_auction',
    title: 'Schedule Animal Auction',
    components: [
      modalLabel(
        'Animal Species (chicken, sheep, pig, cow, horse, duck, goat, dog)',
        textInput({
          customId: 'species',
          style: TextInputStyle.SHORT,
          placeholder: 'cow',
          value: 'cow',
          required: true,
          maxLength: 20,
        })
      ),
      modalLabel(
        'Animal Name',
        textInput({
          customId: 'animal_name',
          style: TextInputStyle.SHORT,
          placeholder: 'e.g. Midnight',
          required: false,
          maxLength: 40,
        })
      ),
      modalLabel(
        'Starting Bid (Ranch Coins)',
        textInput({
          customId: 'starting_bid',
          style: TextInputStyle.SHORT,
          placeholder: '250',
          value: '250',
          required: true,
          maxLength: 8,
        })
      ),
      modalLabel(
        'Duration in Minutes (e.g. 60, 360, 1440)',
        textInput({
          customId: 'duration_min',
          style: TextInputStyle.SHORT,
          placeholder: '60',
          value: '60',
          required: true,
          maxLength: 6,
        })
      ),
      modalLabel(
        'Description (Optional)',
        textInput({
          customId: 'description',
          style: TextInputStyle.PARAGRAPH,
          placeholder: 'Prize-winning Sunmeadow breeding stock.',
          required: false,
          maxLength: 250,
        })
      ),
    ],
  });
}

export function renderGamblingLimitsModalV2(current: {
  minBet: number;
  maxBet: number;
  cooldownSec: number;
  dailyPlayCap: number;
}) {
  return v2ModalReply({
    customId: 'adm:modal_submit:gmb_limits',
    title: 'Entertainment Limits & Cooldown',
    components: [
      modalLabel(
        'Minimum Bet',
        textInput({ customId: 'min_bet', style: TextInputStyle.SHORT, value: String(current.minBet), required: true, maxLength: 6 })
      ),
      modalLabel(
        'Maximum Bet',
        textInput({ customId: 'max_bet', style: TextInputStyle.SHORT, value: String(current.maxBet), required: true, maxLength: 8 })
      ),
      modalLabel(
        'Cooldown (seconds)',
        textInput({ customId: 'cooldown', style: TextInputStyle.SHORT, value: String(current.cooldownSec), required: true, maxLength: 5 })
      ),
      modalLabel(
        'Daily Play Cap',
        textInput({ customId: 'daily_cap', style: TextInputStyle.SHORT, value: String(current.dailyPlayCap), required: true, maxLength: 6 })
      ),
    ],
  });
}
