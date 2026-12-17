import { discordAvatarUrl } from '../discordApi';
import {
  formatHand,
  handTotal,
  type BlackjackSessionState,
  type GamblingResult,
} from '../services/gamble';
import {
  ButtonStyle,
  TextInputStyle,
  type DiscordUserPayload,
  type GamblingConfig,
  type GamblingGameId,
} from '../types';
import {
  RANCH_COLORS,
  actionRow,
  button,
  container,
  modalLabel,
  section,
  separator,
  text,
  textInput,
  thumbnail,
  v2ModalReply,
} from './v2';

export function renderGamblingHubV2(
  user: DiscordUserPayload,
  coins: number,
  config: GamblingConfig
) {
  const statusLine = (id: GamblingGameId, name: string, odds: string) =>
    `${config.enabledGames[id] ? '🟢' : '🔴'} **${name}** — ${odds}`;

  return [
    container(
      [
        section(
          [
            `### 🎲 Sunmeadow Ranch Fairground`,
            `Wallet: **$${coins.toLocaleString()}** ranch coins (non-redeemable entertainment only)\nStakes: **$${config.minBet} – $${config.maxBet.toLocaleString()}** • Cooldown: **${config.cooldownSec}s**`,
          ],
          thumbnail(discordAvatarUrl(user.id, user.avatar))
        ),
        separator(true, 1),
        text(
          [
            statusLine('coinflip', 'Coin Flip', '50.0% win · 1.95×'),
            statusLine('dice', 'Lucky Dice', 'High/Low 50% (1.95×) · Exact 16.7% (5.5×)'),
            statusLine('slots', 'Harvest Slots', '3-reel weighted symbols (up to 12×)'),
            statusLine('roulette', 'Pasture Roulette', 'Single-zero 37 pockets (Red/Black/Dozen/0-36)'),
            statusLine('blackjack', 'Barn Blackjack', 'Natural 2.5× · Win 2.0× · Hit/Stand/Double'),
            statusLine('rps', 'Rock Paper Scissors', '1.95× win · 1.0× draw refund'),
          ].join('\n')
        ),
        separator(true, 1),
        actionRow([
          button({ customId: 'gmb:play:coinflip:25:heads', label: 'Flip Heads ($25)', style: ButtonStyle.PRIMARY, emoji: '🪙', disabled: !config.enabledGames.coinflip }),
          button({ customId: 'gmb:play:dice:25:high', label: 'Dice High ($25)', style: ButtonStyle.PRIMARY, emoji: '🎲', disabled: !config.enabledGames.dice }),
          button({ customId: 'gmb:play:slots:25:spin', label: 'Spin Slots ($25)', style: ButtonStyle.SUCCESS, emoji: '🎰', disabled: !config.enabledGames.slots }),
          button({ customId: 'gmb:play:roulette:25:red', label: 'Roulette Red ($25)', style: ButtonStyle.DANGER, emoji: '🎡', disabled: !config.enabledGames.roulette }),
        ]),
        actionRow([
          button({ customId: 'gmb:play:blackjack:50:start', label: 'Deal Blackjack ($50)', style: ButtonStyle.PRIMARY, emoji: '🃏', disabled: !config.enabledGames.blackjack }),
          button({ customId: 'gmb:play:rps:25:rock', label: 'RPS Rock ($25)', style: ButtonStyle.SECONDARY, emoji: '🪨', disabled: !config.enabledGames.rps }),
          button({ customId: 'gmb:play:rps:25:paper', label: 'Paper ($25)', style: ButtonStyle.SECONDARY, emoji: '📄', disabled: !config.enabledGames.rps }),
          button({ customId: 'gmb:play:rps:25:scissors', label: 'Scissors ($25)', style: ButtonStyle.SECONDARY, emoji: '✂️', disabled: !config.enabledGames.rps }),
          button({ customId: 'gmb:modal:custom', label: 'Custom Wager', style: ButtonStyle.SECONDARY, emoji: '✏️' }),
        ]),
      ],
      { accentColor: RANCH_COLORS.barn }
    ),
  ];
}

export function renderGamblingResultV2(user: DiscordUserPayload, res: GamblingResult) {
  const accent =
    res.outcome === 'win'
      ? RANCH_COLORS.meadow
      : res.outcome === 'draw'
        ? RANCH_COLORS.gold
        : RANCH_COLORS.barn;

  const quickRetry = (() => {
    switch (res.game) {
      case 'coinflip':
        return [
          button({ customId: `gmb:play:coinflip:${res.wager}:heads`, label: `Heads ($${res.wager})`, style: ButtonStyle.PRIMARY, emoji: '🪙' }),
          button({ customId: `gmb:play:coinflip:${res.wager}:tails`, label: `Tails ($${res.wager})`, style: ButtonStyle.PRIMARY, emoji: '🪙' }),
        ];
      case 'dice':
        return [
          button({ customId: `gmb:play:dice:${res.wager}:high`, label: `High ($${res.wager})`, style: ButtonStyle.PRIMARY, emoji: '🎲' }),
          button({ customId: `gmb:play:dice:${res.wager}:low`, label: `Low ($${res.wager})`, style: ButtonStyle.PRIMARY, emoji: '🎲' }),
        ];
      case 'slots':
        return [
          button({ customId: `gmb:play:slots:${res.wager}:spin`, label: `Spin Again ($${res.wager})`, style: ButtonStyle.SUCCESS, emoji: '🎰' }),
        ];
      case 'roulette':
        return [
          button({ customId: `gmb:play:roulette:${res.wager}:red`, label: `Red ($${res.wager})`, style: ButtonStyle.DANGER, emoji: '🔴' }),
          button({ customId: `gmb:play:roulette:${res.wager}:black`, label: `Black ($${res.wager})`, style: ButtonStyle.SECONDARY, emoji: '⚫' }),
        ];
      case 'rps':
        return [
          button({ customId: `gmb:play:rps:${res.wager}:rock`, label: '🪨 Rock', style: ButtonStyle.SECONDARY }),
          button({ customId: `gmb:play:rps:${res.wager}:paper`, label: '📄 Paper', style: ButtonStyle.SECONDARY }),
          button({ customId: `gmb:play:rps:${res.wager}:scissors`, label: '✂️ Scissors', style: ButtonStyle.SECONDARY }),
        ];
      default:
        return [
          button({ customId: `gmb:play:blackjack:${res.wager}:start`, label: `Deal Again ($${res.wager})`, style: ButtonStyle.PRIMARY, emoji: '🃏' }),
        ];
    }
  })();

  return [
    container(
      [
        section(
          [
            res.headline,
            `Wager: **$${res.wager.toLocaleString()}** • Return: **$${res.payout.toLocaleString()}** • New Balance: **$${res.newBalance.toLocaleString()}**`,
          ],
          thumbnail(discordAvatarUrl(user.id, user.avatar))
        ),
        separator(true, 1),
        text(`${res.details}\n*Play coins have zero real-world cash value.*`),
        actionRow([
          ...quickRetry,
          button({ customId: 'nav:games', label: 'Fairground Hub', style: ButtonStyle.SECONDARY, emoji: '🎪' }),
        ]),
      ],
      { accentColor: accent }
    ),
  ];
}

export function renderBlackjackV2(user: DiscordUserPayload, state: BlackjackSessionState) {
  const pScore = handTotal(state.player);
  const settled = state.status === 'settled';
  const dealerText = settled
    ? `${formatHand(state.dealer)} (**${handTotal(state.dealer)}**)`
    : `\`${state.dealer[0].rank}${state.dealer[0].suit}\` \`🂠\``;

  const headline = settled
    ? state.outcome === 'blackjack'
      ? `🃏 **NATURAL BLACKJACK!** Won **+$${(state.payout ?? 0) - state.wager}**!`
      : state.outcome === 'win'
        ? `🃏 **YOU WIN!** Returned **$${(state.payout ?? 0).toLocaleString()}**`
        : state.outcome === 'push'
          ? `🃏 **PUSH!** Stake **$${state.wager}** returned.`
          : state.outcome === 'bust'
            ? `💥 **BUST (${pScore})** — House wins **$${state.wager}**.`
            : `🃏 **DEALER WINS** (${handTotal(state.dealer)} vs ${pScore}).`
    : `🃏 **Barn Blackjack** — Choose your next move`;

  const accent = !settled
    ? RANCH_COLORS.gold
    : state.outcome === 'win' || state.outcome === 'blackjack'
      ? RANCH_COLORS.meadow
      : state.outcome === 'push'
        ? RANCH_COLORS.sky
        : RANCH_COLORS.barn;

  const buttons = settled
    ? [
        button({
          customId: `gmb:play:blackjack:${state.wager}:start`,
          label: `Deal Again ($${state.wager})`,
          style: ButtonStyle.PRIMARY,
          emoji: '🃏',
        }),
        button({ customId: 'nav:games', label: 'Fairground Hub', style: ButtonStyle.SECONDARY, emoji: '🎪' }),
      ]
    : [
        button({ customId: `gmb:bj:${state.id}:hit`, label: 'Hit', style: ButtonStyle.PRIMARY, emoji: '👆' }),
        button({ customId: `gmb:bj:${state.id}:stand`, label: 'Stand', style: ButtonStyle.SUCCESS, emoji: '✋' }),
        button({
          customId: `gmb:bj:${state.id}:double`,
          label: `Double ($${state.wager})`,
          style: ButtonStyle.DANGER,
          disabled: state.player.length !== 2,
        }),
      ];

  return [
    container(
      [
        section(
          [
            headline,
            `Stake: **$${state.wager.toLocaleString()}**${
              state.newBalance !== undefined ? ` • Balance: **$${state.newBalance.toLocaleString()}**` : ''
            }`,
          ],
          thumbnail(discordAvatarUrl(user.id, user.avatar))
        ),
        separator(true, 1),
        text(
          `**Your Hand (${pScore}):** ${formatHand(state.player)}\n**Dealer Hand:** ${dealerText}`
        ),
        separator(true, 1),
        actionRow(buttons),
      ],
      { accentColor: accent }
    ),
  ];
}

export function renderCustomWagerModalV2() {
  return v2ModalReply({
    customId: 'gmb:modal_submit',
    title: 'Place Custom Ranch Wager',
    components: [
      modalLabel(
        'Game (coinflip, dice, slots, roulette, blackjack, rps)',
        textInput({
          customId: 'game',
          style: TextInputStyle.SHORT,
          placeholder: 'e.g. roulette',
          value: 'coinflip',
          required: true,
          maxLength: 20,
        })
      ),
      modalLabel(
        'Wager Amount (Ranch Coins)',
        textInput({
          customId: 'wager',
          style: TextInputStyle.SHORT,
          placeholder: 'e.g. 100',
          value: '50',
          required: true,
          maxLength: 8,
        })
      ),
      modalLabel(
        'Pick / Bet Option (optional for slots/blackjack)',
        textInput({
          customId: 'pick',
          style: TextInputStyle.SHORT,
          placeholder: 'heads/tails, high/low/1..6, red/black/dozen1/0..36, rock/paper/scissors',
          value: 'heads',
          required: false,
          maxLength: 24,
        })
      ),
    ],
  });
}
