import { ANIMAL_RULE_SPECS, type AnimalSpecies } from '../../../shared/gameRules';
import { minimumNextBid } from '../services/auctions';
import {
  ButtonStyle,
  TextInputStyle,
  type AuctionBidRow,
  type AuctionRow,
  type V2ContainerChild,
} from '../types';
import {
  RANCH_COLORS,
  actionRow,
  button,
  container,
  modalLabel,
  section,
  separator,
  stringSelect,
  text,
  textInput,
  thumbnail,
  v2ModalReply,
} from './v2';

export function renderAuctionBrowserV2(
  auctions: AuctionRow[],
  opts?: { selected?: AuctionRow | null; bids?: AuctionBidRow[]; mode?: 'active' | 'history'; userCoins?: number; notice?: string }
) {
  const mode = opts?.mode ?? 'active';
  const selected = opts?.selected ?? auctions[0] ?? null;

  if (!selected) {
    return [
      container(
        [
          text(
            mode === 'history'
              ? '### 🏛️ Animal Auction History\nNo settled or cancelled auctions yet.'
              : '### 🐄 Sunmeadow Animal Auction House\nNo live auctions right now. Ranch administrators can launch one from `/admin`!'
          ),
          separator(true, 1),
          actionRow([
            button({
              customId: 'auc:list:active',
              label: 'Live Lots',
              style: mode === 'active' ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
              emoji: '🔔',
            }),
            button({
              customId: 'auc:list:history',
              label: 'Past Auctions',
              style: mode === 'history' ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
              emoji: '📜',
            }),
          ]),
        ],
        { accentColor: RANCH_COLORS.gold }
      ),
    ];
  }

  const spec = ANIMAL_RULE_SPECS[selected.species as AnimalSpecies];
  const minBid = minimumNextBid(selected);
  const stats = (() => {
    try {
      return JSON.parse(selected.stats_json) as {
        shelterName?: string;
        productItem?: string | null;
        health?: number;
        happiness?: number;
        unlockLevel?: number;
      };
    } catch {
      return {};
    }
  })();

  const endUnix = Math.floor(selected.ends_at / 1000);
  const isLive = selected.status === 'active';
  const headerLines = [
    `### 🐄 Auction #${selected.id.slice(0, 6)}: **${selected.animal_name}** (${spec?.name ?? selected.species})`,
    `${
      selected.status === 'scheduled'
        ? `⏰ Starts <t:${Math.floor(selected.starts_at / 1000)}:R> • Starting Bid **$${selected.starting_bid}**`
        : isLive
          ? `🔥 **LIVE** • Ends <t:${endUnix}:R> • Current Bid: **${
              selected.high_bid > 0 ? `$${selected.high_bid.toLocaleString()}` : `Open ($${selected.starting_bid})`
            }**`
          : `🏁 **${selected.status.toUpperCase()}** • Final: **$${selected.high_bid.toLocaleString()}** (<t:${endUnix}:R>)`
    }`,
    ...(opts?.notice ? [`> ${opts.notice}`] : []),
  ];

  const statsBlock = [
    `**Leader:** ${selected.high_bidder_discord_id ? `<@${selected.high_bidder_discord_id}>` : 'No bids yet'} (${selected.bid_count} bids)`,
    `**Shelter Required:** ${stats.shelterName ?? 'Open Pasture'} • **Product:** ${stats.productItem ?? 'Companion / Mount'} • **Health:** ${stats.health ?? 100}%`,
    `**Min Next Bid:** **$${minBid.toLocaleString()}** (+$${selected.min_increment} min step)${
      opts?.userCoins !== undefined ? ` • Your Wallet: **$${opts.userCoins.toLocaleString()}**` : ''
    }`,
    `*${selected.description}*`,
  ].join('\n');

  const bidsLines =
    opts?.bids && opts.bids.length > 0
      ? `\n**Recent Bids**\n${opts.bids
          .slice(0, 5)
          .map(
            (b) =>
              `• <@${b.discord_id}> — **$${b.amount.toLocaleString()}** ${b.refunded ? '*(refunded)*' : '🔒'} (<t:${Math.floor(
                b.created_at / 1000
              )}:R>)`
          )
          .join('\n')}`
      : '';

  const blocks: V2ContainerChild[] = [
    section(
      headerLines,
      thumbnail(spec?.thumbnailUrl ?? 'https://sunmeadow-ranch.vercel.app/build-catalog/barn.png', selected.animal_name)
    ),
    separator(true, 1),
    text(statsBlock + bidsLines),
    separator(true, 1),
  ];

  if (auctions.length > 1) {
    blocks.push(
      actionRow([
        stringSelect({
          customId: `auc:select:${mode}`,
          placeholder: 'Switch auction lot…',
          options: auctions.slice(0, 15).map((a) => ({
            label: `${a.animal_name} (${ANIMAL_RULE_SPECS[a.species as AnimalSpecies]?.name ?? a.species})`,
            value: a.id,
            description: `${a.status.toUpperCase()} • ${a.high_bid > 0 ? `$${a.high_bid}` : `Starts $${a.starting_bid}`}`,
            default: a.id === selected.id,
          })),
        }),
      ])
    );
  }

  blocks.push(
    actionRow([
      button({
        customId: `auc:quick:${selected.id}:${minBid}`,
        label: `Bid Min ($${minBid.toLocaleString()})`,
        style: ButtonStyle.SUCCESS,
        emoji: '🪙',
        disabled: !isLive,
      }),
      button({
        customId: `auc:bid_modal:${selected.id}`,
        label: 'Custom Bid',
        style: ButtonStyle.PRIMARY,
        emoji: '✏️',
        disabled: !isLive,
      }),
      button({
        customId: `auc:view:${selected.id}:${mode}`,
        label: 'Refresh',
        style: ButtonStyle.SECONDARY,
        emoji: '🔄',
      }),
      button({
        customId: mode === 'active' ? 'auc:list:history' : 'auc:list:active',
        label: mode === 'active' ? 'History' : 'Live Lots',
        style: ButtonStyle.SECONDARY,
        emoji: '📜',
      }),
    ])
  );

  return [container(blocks, { accentColor: isLive ? RANCH_COLORS.gold : RANCH_COLORS.slate })];
}

export function renderAuctionBidModalV2(auction: AuctionRow) {
  const minBid = minimumNextBid(auction);
  return v2ModalReply({
    customId: `auc:bid_submit:${auction.id}`,
    title: `Bid on ${auction.animal_name}`,
    components: [
      modalLabel(
        `Bid Amount (Minimum $${minBid})`,
        textInput({
          customId: 'amount',
          style: TextInputStyle.SHORT,
          placeholder: `At least ${minBid}`,
          value: String(minBid),
          required: true,
          maxLength: 10,
        }),
        'Your coins will be held safely in escrow and refunded instantly if outbid.'
      ),
    ],
  });
}
