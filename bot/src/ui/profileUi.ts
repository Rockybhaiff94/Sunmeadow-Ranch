import {
  ANIMAL_RULE_SPECS,
  FARM_JOB_SPECS,
  ITEM_CATALOG_META,
  xpThresholdForLevel,
} from '../../../shared/gameRules';
import { discordAvatarUrl } from '../discordApi';
import type { LeaderboardEntry } from '../services/economy';
import {
  ButtonStyle,
  type PlayerProfileRow,
  type PlayerWalletRow,
  type TransactionRow,
} from '../types';
import {
  RANCH_COLORS,
  actionRow,
  button,
  container,
  section,
  separator,
  text,
  thumbnail,
} from './v2';

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function renderProfileV2(
  profile: PlayerProfileRow,
  wallet: PlayerWalletRow,
  pendingDeliveryCount = 0
) {
  const jobs = parseJsonSafe<string[]>(profile.farm_jobs_json, []);
  const zones = parseJsonSafe<string[]>(profile.unlocked_zones_json, ['starter']);
  const nextXp = xpThresholdForLevel(profile.level + 1);
  const workerLabels = jobs.length
    ? jobs.map((id) => (id === 'water' ? 'June (Irrigation)' : id === 'harvest' ? 'Rowan (Harvest)' : id)).join(', ')
    : 'None hired yet';
  const avatar = discordAvatarUrl(profile.discord_id, profile.avatar_hash);
  const displayName = profile.global_name || profile.username;
  const playHours = (profile.total_play_seconds / 3600).toFixed(1);

  return [
    container(
      [
        section(
          [
            `## 🌾 ${displayName}'s Sunmeadow Ranch`,
            `**Level ${profile.level}** (${profile.xp.toLocaleString()} / ${nextXp.toLocaleString()} XP) • ${
              profile.has_ranch ? 'Cloud Ranch Active' : 'Starter Account'
            }`,
            `Last active <t:${Math.floor(profile.last_active_at / 1000)}:R> • Playtime **${playHours} hrs**`,
          ],
          thumbnail(avatar, `${displayName} avatar`)
        ),
        separator(true, 1),
        text(
          [
            `💰 **Ranch Balance:** $${wallet.coins.toLocaleString()} (${wallet.escrow_coins.toLocaleString()} in auction escrow)`,
            `🔥 **Daily Streak:** ${wallet.daily_streak} day${wallet.daily_streak === 1 ? '' : 's'}`,
            `🐄 **Animals:** ${profile.animal_count} • 🌱 **Active Plots:** ${profile.plot_count} • 🗺️ **Zones:** ${zones.join(', ')}`,
            `🧑‍🌾 **Hired Hands:** ${workerLabels}${
              pendingDeliveryCount > 0 ? `\n📦 **Claim Crate:** ${pendingDeliveryCount} pending ranch delivery` : ''
            }`,
          ].join('\n')
        ),
        separator(true, 1),
        actionRow([
          button({ customId: 'nav:daily', label: 'Claim Daily', style: ButtonStyle.SUCCESS, emoji: '☀️' }),
          button({ customId: 'nav:inventory', label: 'Inventory', style: ButtonStyle.PRIMARY, emoji: '🎒' }),
          button({ customId: 'nav:workers', label: 'Workers', style: ButtonStyle.SECONDARY, emoji: '🛠️' }),
          button({ customId: 'nav:transactions:1', label: 'Ledger', style: ButtonStyle.SECONDARY, emoji: '📒' }),
          button({
            url: 'https://sunmeadow-ranch.vercel.app',
            label: 'Play Ranch',
            style: ButtonStyle.LINK,
            emoji: '🏡',
          }),
        ]),
      ],
      { accentColor: RANCH_COLORS.meadow }
    ),
  ];
}

export function renderBalanceV2(profile: PlayerProfileRow, wallet: PlayerWalletRow) {
  const displayName = profile.global_name || profile.username;
  return [
    container(
      [
        section(
          [
            `### 💰 ${displayName}'s Wallet`,
            `Available balance: **$${wallet.coins.toLocaleString()}** ranch coins\nLocked in auction bids: **$${wallet.escrow_coins.toLocaleString()}**`,
          ],
          thumbnail(discordAvatarUrl(profile.discord_id, profile.avatar_hash))
        ),
        separator(true, 1),
        text(
          `Lifetime earned: **$${wallet.total_earned.toLocaleString()}** • Lifetime spent: **$${wallet.total_spent.toLocaleString()}**\nDaily streak: **${wallet.daily_streak}** • Sync revision \`#${wallet.wallet_seq}\``
        ),
        actionRow([
          button({ customId: 'nav:daily', label: 'Claim Daily', style: ButtonStyle.SUCCESS, emoji: '☀️' }),
          button({ customId: 'nav:transactions:1', label: 'View Transactions', style: ButtonStyle.SECONDARY, emoji: '📒' }),
          button({ customId: 'nav:games', label: 'Entertainment', style: ButtonStyle.PRIMARY, emoji: '🎲' }),
        ]),
      ],
      { accentColor: RANCH_COLORS.gold }
    ),
  ];
}

export function renderInventoryV2(profile: PlayerProfileRow) {
  const invMap = parseJsonSafe<Record<string, number>>(profile.inventory_summary_json, {});
  const animals = parseJsonSafe<Array<{ species: string; name: string; ageDays: number; health: number }>>(
    profile.animals_summary_json,
    []
  );
  const shelters = parseJsonSafe<Record<string, { built: number; capacity: number }>>(
    profile.shelters_summary_json,
    {}
  );

  const sortedItems = Object.entries(invMap)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  const itemLines =
    sortedItems.length > 0
      ? sortedItems
          .slice(0, 14)
          .map(([id, qty]) => {
            const meta = ITEM_CATALOG_META[id];
            const label = meta ? meta.name : id;
            const valueNote = meta && meta.sellPrice > 0 ? ` ($${meta.sellPrice} ea)` : '';
            return `• **${label}** ×${qty}${valueNote}`;
          })
          .join('\n')
      : profile.has_ranch
        ? 'No items stored in synced inventory, chest, or shipping box.'
        : 'Launch Sunmeadow Ranch once to sync your tools, seeds, and barn storage.';

  const animalLines =
    animals.length > 0
      ? animals
          .slice(0, 10)
          .map((a) => {
            const specName = ANIMAL_RULE_SPECS[a.species as keyof typeof ANIMAL_RULE_SPECS]?.name ?? a.species;
            return `• **${a.name}** (${specName}) — ${a.health}% HP, ${a.ageDays}d old`;
          })
          .join('\n')
      : 'No livestock on ranch yet.';

  const shelterLines = Object.entries(shelters)
    .map(([kind, info]) => `• ${kind.replace('_', ' ')}: ${info.built} built (cap ${info.capacity})`)
    .join('\n');

  return [
    container(
      [
        section(
          [
            `### 🎒 ${profile.global_name || profile.username}'s Barn & Livestock`,
            `Inventory & chest summary synced with Sunmeadow Ranch cloud save.`,
          ],
          thumbnail(discordAvatarUrl(profile.discord_id, profile.avatar_hash))
        ),
        separator(true, 1),
        text(`**Items (${sortedItems.length} types)**\n${itemLines}`),
        separator(false, 1),
        text(
          `**Livestock (${animals.length})**\n${animalLines}${
            shelterLines ? `\n\n**Shelters**\n${shelterLines}` : ''
          }`
        ),
        separator(true, 1),
        actionRow([
          button({ customId: 'nav:profile', label: 'Profile', style: ButtonStyle.SECONDARY, emoji: '🌾' }),
          button({ customId: 'nav:auctions', label: 'Animal Auctions', style: ButtonStyle.PRIMARY, emoji: '🐄' }),
        ]),
      ],
      { accentColor: RANCH_COLORS.soil }
    ),
  ];
}

export function renderTransactionsV2(
  profile: PlayerProfileRow,
  rows: TransactionRow[],
  page: number,
  totalPages: number,
  totalCount: number
) {
  const lines =
    rows.length > 0
      ? rows
          .map((tx) => {
            const sign = tx.delta >= 0 ? '+' : '-';
            const abs = Math.abs(tx.delta).toLocaleString();
            const ts = Math.floor(tx.created_at / 1000);
            return `• **${sign}$${abs}** · \`${tx.type}\` via *${tx.source}* → Bal **$${tx.after_coins.toLocaleString()}** (<t:${ts}:R>)`;
          })
          .join('\n')
      : 'No server-verified coin transactions recorded yet.';

  return [
    container(
      [
        section(
          [
            `### 📒 Transaction Ledger — ${profile.global_name || profile.username}`,
            `Page **${page} / ${totalPages}** (${totalCount} total records)`,
          ],
          thumbnail(discordAvatarUrl(profile.discord_id, profile.avatar_hash))
        ),
        separator(true, 1),
        text(lines),
        separator(true, 1),
        actionRow([
          button({
            customId: `nav:transactions:${Math.max(1, page - 1)}`,
            label: 'Prev',
            style: ButtonStyle.SECONDARY,
            disabled: page <= 1,
          }),
          button({
            customId: `nav:transactions:${Math.min(totalPages, page + 1)}`,
            label: 'Next',
            style: ButtonStyle.SECONDARY,
            disabled: page >= totalPages,
          }),
          button({ customId: 'nav:balance', label: 'Wallet', style: ButtonStyle.PRIMARY, emoji: '💰' }),
        ]),
      ],
      { accentColor: RANCH_COLORS.slate }
    ),
  ];
}

export function renderLeaderboardV2(
  metric: 'coins' | 'level' | 'animals',
  entries: LeaderboardEntry[]
) {
  const titleMap = {
    coins: 'Richest Ranchers',
    level: 'Highest Ranch Levels',
    animals: 'Largest Livestock Herds',
  } as const;

  const lines =
    entries.length > 0
      ? entries
          .map((row, idx) => {
            const name = row.global_name || row.username;
            const stat =
              metric === 'level'
                ? `Lv ${row.level} (${row.xp.toLocaleString()} XP)`
                : metric === 'animals'
                  ? `${row.animal_count} animals • Lv ${row.level}`
                  : `$${row.coins.toLocaleString()} • Lv ${row.level}`;
            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `**#${idx + 1}**`;
            return `${medal} **${name}** — ${stat}`;
          })
          .join('\n')
      : 'No registered ranchers yet. Run `/profile` or play Sunmeadow Ranch to appear here!';

  return [
    container(
      [
        text(`### 🏆 Sunmeadow Ranch Leaderboard — ${titleMap[metric]}`),
        separator(true, 1),
        text(lines),
        separator(true, 1),
        actionRow([
          button({
            customId: 'lb:coins',
            label: 'Coins',
            style: metric === 'coins' ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
            emoji: '💰',
          }),
          button({
            customId: 'lb:level',
            label: 'Level & XP',
            style: metric === 'level' ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
            emoji: '⭐',
          }),
          button({
            customId: 'lb:animals',
            label: 'Livestock',
            style: metric === 'animals' ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
            emoji: '🐮',
          }),
        ]),
      ],
      { accentColor: RANCH_COLORS.gold }
    ),
  ];
}

export function renderDailyResultV2(opts: {
  username: string;
  discordId: string;
  avatarHash: string | null;
  coinsAwarded: number;
  streakBonus: number;
  streak: number;
  newBalance: number;
  nextDailyAt: number;
}) {
  return [
    container(
      [
        section(
          [
            `### ☀️ Daily Ranch Stipend Collected!`,
            `Welcome back, **${opts.username}**! Your ranch ledger has been credited server-side.`,
          ],
          thumbnail(discordAvatarUrl(opts.discordId, opts.avatarHash))
        ),
        separator(true, 1),
        text(
          [
            `💵 **Received:** +$${opts.coinsAwarded.toLocaleString()} coins${
              opts.streakBonus > 0 ? ` (includes +$${opts.streakBonus} streak bonus)` : ''
            }`,
            `🔥 **Check-in Streak:** ${opts.streak} day${opts.streak === 1 ? '' : 's'}`,
            `💰 **New Balance:** $${opts.newBalance.toLocaleString()}`,
            `⏳ **Next Daily:** <t:${Math.floor(opts.nextDailyAt / 1000)}:R>`,
          ].join('\n')
        ),
        separator(true, 1),
        actionRow([
          button({ customId: 'nav:profile', label: 'Ranch Profile', style: ButtonStyle.PRIMARY, emoji: '🌾' }),
          button({ customId: 'nav:workers', label: 'Send Workers', style: ButtonStyle.SECONDARY, emoji: '🧑‍🌾' }),
        ]),
      ],
      { accentColor: RANCH_COLORS.meadow }
    ),
  ];
}

export function formatWorkerName(workerId: string): string {
  if (workerId === 'water') return `${FARM_JOB_SPECS.water.name} (Irrigation)`;
  if (workerId === 'harvest') return `${FARM_JOB_SPECS.harvest.name} (Harvest)`;
  return 'Construction Crew';
}
