import type { D1Like } from '../../../cloudflare/d1Types';
import { randomHex } from '../../../cloudflare/ranchSync';
import { randomInt, shuffleCopy } from '../security';
import type { DiscordUserPayload, GamblingGameId } from '../types';
import { enqueueLogOutbox, isGameEnabled } from './config';
import { applyWalletMutation, syncDiscordUserProfile } from './economy';

export interface GamblingResult {
  ok: true;
  game: GamblingGameId;
  wager: number;
  payout: number;
  net: number;
  outcome: 'win' | 'loss' | 'draw';
  headline: string;
  details: string;
  newBalance: number;
  meta: Record<string, unknown>;
}

export interface GamblingError {
  ok: false;
  reason: 'disabled' | 'limits' | 'cooldown' | 'daily_cap' | 'insufficient_funds' | 'invalid';
  message: string;
}

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

const SLOT_SYMBOLS = [
  { icon: '🌾', name: 'Wheat', weight: 35, threeMult: 2.0 },
  { icon: '🥕', name: 'Carrot', weight: 25, threeMult: 2.5 },
  { icon: '🍓', name: 'Strawberry', weight: 18, threeMult: 3.2 },
  { icon: '🐄', name: 'Dairy Cow', weight: 12, threeMult: 4.5 },
  { icon: '🌟', name: 'Harvest Star', weight: 7, threeMult: 7.0 },
  { icon: '👑', name: 'Golden Crown', weight: 3, threeMult: 12.0 },
] as const;

async function preflightGamblingCheck(
  db: D1Like,
  owner: string,
  game: GamblingGameId,
  wager: number,
  nowMs: number
): Promise<
  | { ok: true }
  | GamblingError
> {
  const gate = await isGameEnabled(db, game);
  if (!gate.ok) {
    return { ok: false, reason: 'disabled', message: gate.reason };
  }

  const { gambling } = gate;
  if (!Number.isSafeInteger(wager) || wager < gambling.minBet || wager > gambling.maxBet) {
    return {
      ok: false,
      reason: 'limits',
      message: `Wager must be an integer between **$${gambling.minBet}** and **$${gambling.maxBet.toLocaleString()}**.`,
    };
  }

  const lastPlay = await db
    .prepare('SELECT created_at FROM gambling_logs WHERE owner = ? ORDER BY created_at DESC LIMIT 1')
    .bind(owner)
    .first<{ created_at: number }>();
  if (lastPlay && gambling.cooldownSec > 0) {
    const waitMs = gambling.cooldownSec * 1000 - (nowMs - lastPlay.created_at);
    if (waitMs > 0) {
      return {
        ok: false,
        reason: 'cooldown',
        message: `Slow down, partner! Wait **${Math.ceil(waitMs / 1000)}s** before placing your next entertainment wager.`,
      };
    }
  }

  const d = new Date(nowMs);
  const utcDayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const dailyRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM gambling_logs WHERE owner = ? AND created_at >= ?')
    .bind(owner, utcDayStart)
    .first<{ cnt: number }>();
  if (Number(dailyRow?.cnt ?? 0) >= gambling.dailyPlayCap) {
    return {
      ok: false,
      reason: 'daily_cap',
      message: `You reached today's entertainment play cap (**${gambling.dailyPlayCap}** rounds). Come back tomorrow!`,
    };
  }

  return { ok: true };
}

async function settleInstantWager(
  db: D1Like,
  opts: {
    user: DiscordUserPayload;
    owner: string;
    username: string;
    avatarHash: string | null;
    game: GamblingGameId;
    wager: number;
    payout: number;
    outcome: 'win' | 'loss' | 'draw';
    headline: string;
    details: string;
    meta: Record<string, unknown>;
    idempotencySeed: string;
    nowMs: number;
  }
): Promise<GamblingResult | GamblingError> {
  const net = opts.payout - opts.wager;
  const logId = randomHex(10);
  const idempotencyKey = `gamble:${opts.game}:${opts.owner}:${opts.idempotencySeed}`;

  const logStmt = db
    .prepare(
      `INSERT INTO gambling_logs (id, owner, game, wager, payout, net, outcome, details_json, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
       WHERE (SELECT changes()) = 1`
    )
    .bind(
      logId,
      opts.owner,
      opts.game,
      opts.wager,
      opts.payout,
      net,
      opts.outcome,
      JSON.stringify(opts.meta),
      opts.nowMs
    );

  // Even when net >= 0 (win/draw), enforce coins >= wager inside SQL so empty wallets cannot wager
  const mut = await applyWalletMutation(db, {
    owner: opts.owner,
    type: `gamble_${opts.game}`,
    deltaCoins: net,
    source: `entertainment_${opts.game}`,
    refId: logId,
    idempotencyKey,
    meta: { wager: opts.wager, payout: opts.payout, outcome: opts.outcome, ...opts.meta },
    nowMs: opts.nowMs,
    extraStmts: [logStmt],
    guardSql: { sql: 'coins >= ?', binds: [opts.wager] },
    guardCheck: async () => {
      const w = await db
        .prepare('SELECT coins FROM player_wallets WHERE owner = ?')
        .bind(opts.owner)
        .first<{ coins: number }>();
      if (!w || w.coins < opts.wager) return 'insufficient_funds';
      return null;
    },
  });

  if (!mut.ok) {
    if (mut.reason === 'insufficient_funds' || mut.guardReason === 'insufficient_funds') {
      return {
        ok: false,
        reason: 'insufficient_funds',
        message: `You need **$${opts.wager.toLocaleString()}** ranch coins to place that wager.`,
      };
    }
    return { ok: false, reason: 'invalid', message: 'Concurrent balance change prevented wager. Please retry.' };
  }

  if (Math.abs(net) >= 250) {
    await enqueueLogOutbox(db, {
      category: 'economy',
      dedupeKey: `gamble_log:${logId}`,
      payload: {
        kind: `entertainment_${opts.game}`,
        owner: opts.owner,
        discordId: opts.user.id,
        username: opts.username,
        avatarHash: opts.avatarHash,
        delta: net,
        afterCoins: mut.afterCoins,
        detail: `${opts.outcome.toUpperCase()} ($${opts.wager} → $${opts.payout})`,
        timestamp: opts.nowMs,
      },
      nowMs: opts.nowMs,
    });
  }

  return {
    ok: true,
    game: opts.game,
    wager: opts.wager,
    payout: opts.payout,
    net,
    outcome: opts.outcome,
    headline: opts.headline,
    details: opts.details,
    newBalance: mut.afterCoins,
    meta: opts.meta,
  };
}

export async function playCoinFlip(
  db: D1Like,
  user: DiscordUserPayload,
  wager: number,
  pick: 'heads' | 'tails',
  idempotencySeed: string,
  nowMs = Date.now()
): Promise<GamblingResult | GamblingError> {
  const { owner, profile } = await syncDiscordUserProfile(db, user, undefined, nowMs);
  const check = await preflightGamblingCheck(db, owner, 'coinflip', wager, nowMs);
  if (!check.ok) return check;

  const roll: 'heads' | 'tails' = randomInt(0, 1) === 0 ? 'heads' : 'tails';
  const won = roll === pick;
  const payout = won ? Math.floor(wager * 1.95) : 0;

  return settleInstantWager(db, {
    user,
    owner,
    username: profile.username,
    avatarHash: profile.avatar_hash,
    game: 'coinflip',
    wager,
    payout,
    outcome: won ? 'win' : 'loss',
    headline: won ? `🪙 Coin landed on **${roll.toUpperCase()}** — You won **+$${payout - wager}**!` : `🪙 Coin landed on **${roll.toUpperCase()}** — Better luck next flip!`,
    details: `Called **${pick.toUpperCase()}** • Payout multiplier **1.95×** (50.0% win odds)`,
    meta: { pick, roll },
    idempotencySeed,
    nowMs,
  });
}

export async function playDice(
  db: D1Like,
  user: DiscordUserPayload,
  wager: number,
  betType: 'high' | 'low' | '1' | '2' | '3' | '4' | '5' | '6',
  idempotencySeed: string,
  nowMs = Date.now()
): Promise<GamblingResult | GamblingError> {
  const { owner, profile } = await syncDiscordUserProfile(db, user, undefined, nowMs);
  const check = await preflightGamblingCheck(db, owner, 'dice', wager, nowMs);
  if (!check.ok) return check;

  const rolled = randomInt(1, 6);
  let won = false;
  let mult = 1.95;
  let oddsNote = '50.0% odds · 1.95×';

  if (betType === 'high') {
    won = rolled >= 4;
  } else if (betType === 'low') {
    won = rolled <= 3;
  } else {
    won = rolled === Number(betType);
    mult = 5.5;
    oddsNote = '16.7% odds · 5.5×';
  }

  const payout = won ? Math.floor(wager * mult) : 0;
  return settleInstantWager(db, {
    user,
    owner,
    username: profile.username,
    avatarHash: profile.avatar_hash,
    game: 'dice',
    wager,
    payout,
    outcome: won ? 'win' : 'loss',
    headline: won ? `🎲 Rolled a **${rolled}** — Won **+$${payout - wager}**!` : `🎲 Rolled a **${rolled}** — No match this roll.`,
    details: `Pick: **${betType.toUpperCase()}** (${oddsNote})`,
    meta: { betType, rolled, mult },
    idempotencySeed,
    nowMs,
  });
}

function spinSlotSymbol() {
  const r = randomInt(1, 100);
  let acc = 0;
  for (const s of SLOT_SYMBOLS) {
    acc += s.weight;
    if (r <= acc) return s;
  }
  return SLOT_SYMBOLS[0];
}

export async function playSlots(
  db: D1Like,
  user: DiscordUserPayload,
  wager: number,
  idempotencySeed: string,
  nowMs = Date.now()
): Promise<GamblingResult | GamblingError> {
  const { owner, profile } = await syncDiscordUserProfile(db, user, undefined, nowMs);
  const check = await preflightGamblingCheck(db, owner, 'slots', wager, nowMs);
  if (!check.ok) return check;

  const reels = [spinSlotSymbol(), spinSlotSymbol(), spinSlotSymbol()] as const;
  let mult = 0;
  if (reels[0].icon === reels[1].icon && reels[1].icon === reels[2].icon) {
    mult = reels[0].threeMult;
  } else {
    const highCount = reels.filter((r) => r.icon === '🌟' || r.icon === '👑').length;
    if (highCount >= 2) mult = 1.4;
  }

  const payout = mult > 0 ? Math.floor(wager * mult) : 0;
  const line = `[ ${reels[0].icon} | ${reels[1].icon} | ${reels[2].icon} ]`;
  return settleInstantWager(db, {
    user,
    owner,
    username: profile.username,
    avatarHash: profile.avatar_hash,
    game: 'slots',
    wager,
    payout,
    outcome: payout > wager ? 'win' : payout === wager ? 'draw' : 'loss',
    headline:
      payout > 0
        ? `🎰 ${line} — **${mult}×** Match! Won **+$${payout - wager}**!`
        : `🎰 ${line} — No winning line.`,
    details: 'Weighted 3-reel Harvest Slots (2× Star/Crown = 1.4×, 3× match up to 12×)',
    meta: { icons: reels.map((r) => r.icon), mult },
    idempotencySeed,
    nowMs,
  });
}

export async function playRoulette(
  db: D1Like,
  user: DiscordUserPayload,
  wager: number,
  bet: string,
  idempotencySeed: string,
  nowMs = Date.now()
): Promise<GamblingResult | GamblingError> {
  const { owner, profile } = await syncDiscordUserProfile(db, user, undefined, nowMs);
  const check = await preflightGamblingCheck(db, owner, 'roulette', wager, nowMs);
  if (!check.ok) return check;

  const pocket = randomInt(0, 36);
  const color = pocket === 0 ? 'green' : RED_NUMBERS.has(pocket) ? 'red' : 'black';
  let won = false;
  let mult = 2.0;

  if (bet === 'red' || bet === 'black') {
    won = color === bet;
  } else if (bet === 'even') {
    won = pocket > 0 && pocket % 2 === 0;
  } else if (bet === 'odd') {
    won = pocket > 0 && pocket % 2 === 1;
  } else if (bet === 'dozen1') {
    won = pocket >= 1 && pocket <= 12;
    mult = 2.9;
  } else if (bet === 'dozen2') {
    won = pocket >= 13 && pocket <= 24;
    mult = 2.9;
  } else if (bet === 'dozen3') {
    won = pocket >= 25 && pocket <= 36;
    mult = 2.9;
  } else if (/^\d+$/.test(bet)) {
    const target = Number(bet);
    if (target < 0 || target > 36) {
      return { ok: false, reason: 'invalid', message: 'Straight roulette number must be between 0 and 36.' };
    }
    won = pocket === target;
    mult = 35.0;
  } else {
    return {
      ok: false,
      reason: 'invalid',
      message: 'Valid roulette bets: `red`, `black`, `even`, `odd`, `dozen1`, `dozen2`, `dozen3`, or `0..36`.',
    };
  }

  const payout = won ? Math.floor(wager * mult) : 0;
  const colorEmoji = color === 'green' ? '🟢' : color === 'red' ? '🔴' : '⚫';
  return settleInstantWager(db, {
    user,
    owner,
    username: profile.username,
    avatarHash: profile.avatar_hash,
    game: 'roulette',
    wager,
    payout,
    outcome: won ? 'win' : 'loss',
    headline:
      won
        ? `🎡 Wheel hit ${colorEmoji} **${pocket}** — Won **+$${payout - wager}** (${mult}×)!`
        : `🎡 Wheel hit ${colorEmoji} **${pocket}** — House takes this spin.`,
    details: `European Single-Zero Wheel (37 pockets) • Your bet: **${bet}**`,
    meta: { bet, pocket, color, mult },
    idempotencySeed,
    nowMs,
  });
}

export async function playRps(
  db: D1Like,
  user: DiscordUserPayload,
  wager: number,
  move: 'rock' | 'paper' | 'scissors',
  idempotencySeed: string,
  nowMs = Date.now()
): Promise<GamblingResult | GamblingError> {
  const { owner, profile } = await syncDiscordUserProfile(db, user, undefined, nowMs);
  const check = await preflightGamblingCheck(db, owner, 'rps', wager, nowMs);
  if (!check.ok) return check;

  const choices = ['rock', 'paper', 'scissors'] as const;
  const houseMove = choices[randomInt(0, 2)];
  const emojiMap = { rock: '🪨 Rock', paper: '📄 Paper', scissors: '✂️ Scissors' } as const;

  let outcome: 'win' | 'draw' | 'loss' = 'loss';
  let payout = 0;
  if (move === houseMove) {
    outcome = 'draw';
    payout = wager;
  } else if (
    (move === 'rock' && houseMove === 'scissors') ||
    (move === 'paper' && houseMove === 'rock') ||
    (move === 'scissors' && houseMove === 'paper')
  ) {
    outcome = 'win';
    payout = Math.floor(wager * 1.95);
  }

  return settleInstantWager(db, {
    user,
    owner,
    username: profile.username,
    avatarHash: profile.avatar_hash,
    game: 'rps',
    wager,
    payout,
    outcome,
    headline:
      outcome === 'win'
        ? `${emojiMap[move]} beats ${emojiMap[houseMove]} — You won **+$${payout - wager}**!`
        : outcome === 'draw'
          ? `${emojiMap[move]} vs ${emojiMap[houseMove]} — Draw! Stake refunded.`
          : `${emojiMap[houseMove]} beats ${emojiMap[move]} — Rancher takes this hand.`,
    details: '33.3% win (1.95×), 33.3% draw (1.0×), 33.3% loss',
    meta: { move, houseMove },
    idempotencySeed,
    nowMs,
  });
}

// --- Multi-turn CSPRNG Blackjack ---

export interface Card {
  rank: string;
  suit: string;
  value: number;
}

export interface BlackjackSessionState {
  id: string;
  owner: string;
  discordId: string;
  wager: number;
  deck: Card[];
  player: Card[];
  dealer: Card[];
  status: 'active' | 'settled';
  outcome?: 'blackjack' | 'win' | 'push' | 'bust' | 'loss';
  payout?: number;
  newBalance?: number;
}

const SUITS = ['♠️', '♥️', '♦️', '♣️'] as const;
const RANKS = [
  { rank: 'A', value: 11 },
  { rank: '2', value: 2 },
  { rank: '3', value: 3 },
  { rank: '4', value: 4 },
  { rank: '5', value: 5 },
  { rank: '6', value: 6 },
  { rank: '7', value: 7 },
  { rank: '8', value: 8 },
  { rank: '9', value: 9 },
  { rank: '10', value: 10 },
  { rank: 'J', value: 10 },
  { rank: 'Q', value: 10 },
  { rank: 'K', value: 10 },
] as const;

function buildShuffledDeck(): Card[] {
  const cards: Card[] = [];
  for (const suit of SUITS) {
    for (const r of RANKS) {
      cards.push({ rank: r.rank, suit, value: r.value });
    }
  }
  return shuffleCopy(cards);
}

export function handTotal(cards: Card[]): number {
  let sum = 0;
  let aces = 0;
  for (const c of cards) {
    sum += c.value;
    if (c.rank === 'A') aces += 1;
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces -= 1;
  }
  return sum;
}

export function formatHand(cards: Card[]): string {
  return cards.map((c) => `\`${c.rank}${c.suit}\``).join(' ');
}

export async function startBlackjackSession(
  db: D1Like,
  user: DiscordUserPayload,
  wager: number,
  idempotencySeed: string,
  nowMs = Date.now()
): Promise<{ ok: true; state: BlackjackSessionState } | GamblingError> {
  const { owner } = await syncDiscordUserProfile(db, user, undefined, nowMs);
  const check = await preflightGamblingCheck(db, owner, 'blackjack', wager, nowMs);
  if (!check.ok) return check;

  const deck = buildShuffledDeck();
  const player = [deck.pop()!, deck.pop()!];
  const dealer = [deck.pop()!, deck.pop()!];
  const sessionId = randomHex(10);

  const pTotal = handTotal(player);
  const dTotal = handTotal(dealer);

  // Instant natural Blackjack check
  if (pTotal === 21 || dTotal === 21) {
    const outcome =
      pTotal === 21 && dTotal === 21
        ? 'push'
        : pTotal === 21
          ? 'blackjack'
          : 'loss';
    const payout =
      outcome === 'blackjack' ? Math.floor(wager * 2.5) : outcome === 'push' ? wager : 0;

    const mut = await applyWalletMutation(db, {
      owner,
      type: 'gamble_blackjack',
      deltaCoins: payout - wager,
      source: 'entertainment_blackjack',
      refId: sessionId,
      idempotencyKey: `bj_init:${owner}:${idempotencySeed}`,
      meta: { outcome, wager, payout, natural: true },
      nowMs,
      extraStmts: [
        db
          .prepare(
            `INSERT INTO gambling_logs (id, owner, game, wager, payout, net, outcome, details_json, created_at)
             SELECT ?, ?, 'blackjack', ?, ?, ?, ?, ?, ?
             WHERE (SELECT changes()) = 1`
          )
          .bind(
            sessionId,
            owner,
            wager,
            payout,
            payout - wager,
            outcome === 'blackjack' ? 'win' : outcome === 'push' ? 'draw' : 'loss',
            JSON.stringify({ player, dealer, natural: true }),
            nowMs
          ),
      ],
      guardSql: { sql: 'coins >= ?', binds: [wager] },
    });

    if (!mut.ok) {
      return { ok: false, reason: 'insufficient_funds', message: `Need **$${wager}** ranch coins to deal Blackjack.` };
    }

    return {
      ok: true,
      state: {
        id: sessionId,
        owner,
        discordId: user.id,
        wager,
        deck,
        player,
        dealer,
        status: 'settled',
        outcome,
        payout,
        newBalance: mut.afterCoins,
      },
    };
  }

  const stateJson: BlackjackSessionState = {
    id: sessionId,
    owner,
    discordId: user.id,
    wager,
    deck,
    player,
    dealer,
    status: 'active',
  };

  const debit = await applyWalletMutation(db, {
    owner,
    type: 'gamble_blackjack_escrow',
    deltaCoins: -wager,
    source: 'entertainment_blackjack',
    refId: sessionId,
    idempotencyKey: `bj_start:${owner}:${idempotencySeed}`,
    meta: { wager },
    nowMs,
    extraStmts: [
      db
        .prepare(
          `INSERT INTO gambling_sessions (id, owner, discord_id, game, wager, state_json, status, expires_at, created_at)
           SELECT ?, ?, ?, 'blackjack', ?, ?, 'active', ?, ?
           WHERE (SELECT changes()) = 1`
        )
        .bind(sessionId, owner, user.id, wager, JSON.stringify(stateJson), nowMs + 10 * 60_000, nowMs),
    ],
  });

  if (!debit.ok) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need **$${wager.toLocaleString()}** ranch coins to deal Blackjack.`,
    };
  }

  return {
    ok: true,
    state: { ...stateJson, newBalance: debit.afterCoins },
  };
}

export async function advanceBlackjackSession(
  db: D1Like,
  sessionId: string,
  discordId: string,
  action: 'hit' | 'stand' | 'double',
  nowMs = Date.now()
): Promise<{ ok: true; state: BlackjackSessionState } | { ok: false; message: string }> {
  const row = await db
    .prepare(
      `SELECT * FROM gambling_sessions
       WHERE id = ? AND discord_id = ? AND game = 'blackjack' AND status = 'active' AND expires_at > ?`
    )
    .bind(sessionId, discordId, nowMs)
    .first<{ id: string; owner: string; wager: number; state_json: string }>();

  if (!row) {
    return { ok: false, message: 'This Blackjack hand has already finished or expired.' };
  }

  const state = JSON.parse(row.state_json) as BlackjackSessionState;
  let stake = state.wager;

  if (action === 'double') {
    if (state.player.length !== 2) {
      return { ok: false, message: 'Double Down is only available on your opening two cards.' };
    }
    const extraDebit = await applyWalletMutation(db, {
      owner: row.owner,
      type: 'gamble_blackjack_double',
      deltaCoins: -state.wager,
      source: 'entertainment_blackjack',
      refId: sessionId,
      idempotencyKey: `bj_double:${sessionId}`,
      meta: { wager: state.wager },
      nowMs,
    });
    if (!extraDebit.ok) {
      return { ok: false, message: `Need another **$${state.wager}** to Double Down.` };
    }
    stake *= 2;
    state.wager = stake;
    const card = state.deck.pop();
    if (card) state.player.push(card);
  } else if (action === 'hit') {
    const card = state.deck.pop();
    if (card) state.player.push(card);
  }

  const playerScore = handTotal(state.player);
  const autoStand = action === 'stand' || action === 'double' || playerScore >= 21;

  if (!autoStand) {
    await db
      .prepare('UPDATE gambling_sessions SET state_json = ?, wager = ? WHERE id = ? AND status = ?')
      .bind(JSON.stringify(state), stake, sessionId, 'active')
      .run();
    return { ok: true, state };
  }

  // Resolve dealer hand if player didn't bust
  if (playerScore <= 21) {
    while (handTotal(state.dealer) < 17 && state.deck.length > 0) {
      const next = state.deck.pop();
      if (!next) break;
      state.dealer.push(next);
    }
  }

  const dealerScore = handTotal(state.dealer);
  let outcome: 'win' | 'push' | 'bust' | 'loss';
  let payout = 0;

  if (playerScore > 21) {
    outcome = 'bust';
  } else if (dealerScore > 21 || playerScore > dealerScore) {
    outcome = 'win';
    payout = stake * 2;
  } else if (playerScore === dealerScore) {
    outcome = 'push';
    payout = stake;
  } else {
    outcome = 'loss';
  }

  state.status = 'settled';
  state.outcome = outcome;
  state.payout = payout;

  const claimed = await db
    .prepare(
      `UPDATE gambling_sessions SET status = 'settled', state_json = ?, wager = ?
       WHERE id = ? AND status = 'active'
       RETURNING id`
    )
    .bind(JSON.stringify(state), stake, sessionId)
    .first<{ id: string }>();

  if (!claimed) {
    return { ok: false, message: 'This hand was settled concurrently.' };
  }

  let newBalance: number | undefined;
  if (payout > 0) {
    const payRes = await applyWalletMutation(db, {
      owner: row.owner,
      type: 'gamble_blackjack_payout',
      deltaCoins: payout,
      source: 'entertainment_blackjack',
      refId: sessionId,
      idempotencyKey: `bj_settle:${sessionId}`,
      meta: { outcome, stake, payout },
      nowMs,
    });
    if (payRes.ok) newBalance = payRes.afterCoins;
  } else {
    const w = await db.prepare('SELECT coins FROM player_wallets WHERE owner = ?').bind(row.owner).first<{ coins: number }>();
    newBalance = w?.coins ?? 0;
  }

  await db
    .prepare(
      `INSERT INTO gambling_logs (id, owner, game, wager, payout, net, outcome, details_json, created_at)
       VALUES (?, ?, 'blackjack', ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      randomHex(10),
      row.owner,
      stake,
      payout,
      payout - stake,
      outcome === 'win' ? 'win' : outcome === 'push' ? 'draw' : 'loss',
      JSON.stringify({ playerScore, dealerScore, outcome }),
      nowMs
    )
    .run();

  state.newBalance = newBalance;
  return { ok: true, state };
}
