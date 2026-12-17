import type { D1Like, D1PreparedLike } from '../../../cloudflare/d1Types';
import { randomHex } from '../../../cloudflare/ranchSync';
import {
  ANIMAL_RULE_SPECS,
  ANIMAL_SPECIES_LIST,
  SHELTER_CAPACITIES,
  type AnimalSpecies,
} from '../../../shared/gameRules';
import type { DiscordApiClient } from '../discordApi';
import type { AuctionBidRow, AuctionRow, DiscordUserPayload } from '../types';
import { container, section, separator, text, thumbnail, v2MessagePayload } from '../ui/v2';
import { RANCH_COLORS } from '../ui/v2';
import { enqueueLogOutbox, getFeatureConfig } from './config';
import { applyWalletMutation, syncDiscordUserProfile } from './economy';

export async function activateDueAuctions(db: D1Like, nowMs = Date.now()): Promise<number> {
  const res = await db
    .prepare("UPDATE auctions SET status = 'active' WHERE status = 'scheduled' AND starts_at <= ? AND ends_at > ?")
    .bind(nowMs, nowMs)
    .run();
  return res.meta?.changes ?? 0;
}

export async function listAuctions(
  db: D1Like,
  view: 'active' | 'history' = 'active',
  nowMs = Date.now(),
  limit = 10
): Promise<AuctionRow[]> {
  await activateDueAuctions(db, nowMs);
  if (view === 'history') {
    const res = await db
      .prepare("SELECT * FROM auctions WHERE status IN ('settled', 'cancelled') ORDER BY ends_at DESC LIMIT ?")
      .bind(limit)
      .all<AuctionRow>();
    return res.results ?? [];
  }
  const res = await db
    .prepare("SELECT * FROM auctions WHERE status IN ('active', 'scheduled') ORDER BY ends_at ASC LIMIT ?")
    .bind(limit)
    .all<AuctionRow>();
  return res.results ?? [];
}

export async function getAuctionById(db: D1Like, auctionId: string): Promise<AuctionRow | null> {
  return db.prepare('SELECT * FROM auctions WHERE id = ?').bind(auctionId).first<AuctionRow>();
}

export async function getBidsForAuction(db: D1Like, auctionId: string, limit = 8): Promise<AuctionBidRow[]> {
  const res = await db
    .prepare('SELECT * FROM auction_bids WHERE auction_id = ? ORDER BY amount DESC, created_at DESC LIMIT ?')
    .bind(auctionId, limit)
    .all<AuctionBidRow>();
  return res.results ?? [];
}

export async function createAuctionListing(
  db: D1Like,
  opts: {
    species: AnimalSpecies;
    animalName?: string;
    variant?: number;
    ageDays?: number;
    startingBid?: number;
    minIncrement?: number;
    startsAt?: number;
    durationMin: number;
    description?: string;
    channelId?: string | null;
    createdByDiscordId: string;
    nowMs?: number;
  }
): Promise<{ ok: true; auction: AuctionRow } | { ok: false; message: string }> {
  const now = opts.nowMs ?? Date.now();
  if (!ANIMAL_SPECIES_LIST.includes(opts.species)) {
    return {
      ok: false,
      message: `Unsupported animal species \`${opts.species}\`. Choose one of: ${ANIMAL_SPECIES_LIST.join(', ')}.`,
    };
  }
  const spec = ANIMAL_RULE_SPECS[opts.species];
  const startsAt = opts.startsAt ?? now;
  const durationMs = Math.max(1, Math.min(7 * 24 * 60, Math.round(opts.durationMin))) * 60_000;
  const endsAt = startsAt + durationMs;
  const startingBid = Math.max(10, Math.round(opts.startingBid ?? Math.round(spec.buyPrice * 0.75)));
  const minIncrement = Math.max(5, Math.round(opts.minIncrement ?? Math.max(10, Math.round(startingBid * 0.1))));
  const variant = Math.max(0, Math.min(spec.variants - 1, Math.floor(opts.variant ?? 0)));
  const animalName = (opts.animalName?.trim() || spec.defaultNames[variant % spec.defaultNames.length] || spec.name).slice(0, 40);
  const status = startsAt <= now ? 'active' : 'scheduled';
  const id = randomHex(8);

  const stats = {
    buyPrice: spec.buyPrice,
    sellPrice: spec.sellPrice,
    unlockLevel: spec.unlockLevel,
    shelterType: spec.shelterType,
    shelterName: spec.shelterType === 'none' ? 'Open Pasture' : SHELTER_CAPACITIES[spec.shelterType].name,
    capacityCost: spec.capacityCost,
    productItem: spec.productItem,
    health: 100,
    happiness: 95,
    hunger: 90,
  };

  await db
    .prepare(
      `INSERT INTO auctions (
         id, species, animal_name, variant, age_days, stats_json, description,
         starting_bid, min_increment, high_bid, high_bidder_owner, high_bidder_discord_id,
         bid_count, status, channel_id, message_id, starts_at, ends_at, created_by, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, 0, ?, ?, NULL, ?, ?, ?, ?)`
    )
    .bind(
      id,
      opts.species,
      animalName,
      variant,
      opts.ageDays ?? 4.0,
      JSON.stringify(stats),
      (opts.description || `Auction-bred ${spec.variantsLabel[variant] ?? spec.name} ready for ranch delivery.`).slice(0, 300),
      startingBid,
      minIncrement,
      status,
      opts.channelId ?? null,
      startsAt,
      endsAt,
      opts.createdByDiscordId,
      now
    )
    .run();

  const auction = await getAuctionById(db, id);
  await enqueueLogOutbox(db, {
    category: 'auctions',
    dedupeKey: `auc_create:${id}`,
    payload: {
      kind: 'created',
      auctionId: id,
      species: opts.species,
      animalName,
      amount: startingBid,
      summary: `New ${spec.name} auction (${status}) starting at $${startingBid}`,
      timestamp: now,
    },
    nowMs: now,
  });

  return { ok: true, auction: auction! };
}

export function minimumNextBid(auction: AuctionRow): number {
  return auction.high_bid <= 0 ? auction.starting_bid : auction.high_bid + auction.min_increment;
}

/**
 * Places an atomic auction bid with CAS guard, coin escrow lock, and instant outbid refund of previous bidder.
 */
export async function placeAuctionBid(
  db: D1Like,
  opts: {
    auctionId: string;
    user: DiscordUserPayload;
    amount: number;
    api?: DiscordApiClient | null;
    nowMs?: number;
  }
): Promise<
  | {
      ok: true;
      auction: AuctionRow;
      bidAmount: number;
      escrowDelta: number;
      newAvailableCoins: number;
      outbidPreviousDiscordId: string | null;
    }
  | {
      ok: false;
      reason: 'disabled' | 'not_found' | 'not_active' | 'bid_too_low' | 'insufficient_funds' | 'conflict';
      message: string;
    }
> {
  const now = opts.nowMs ?? Date.now();
  const features = await getFeatureConfig(db);
  if (features.maintenance) return { ok: false, reason: 'disabled', message: features.maintenanceReason };
  if (!features.auctions) {
    return { ok: false, reason: 'disabled', message: 'The Animal Auction House is currently paused by administrators.' };
  }

  const bidAmount = Math.trunc(opts.amount);
  if (!Number.isSafeInteger(bidAmount) || bidAmount <= 0) {
    return { ok: false, reason: 'bid_too_low', message: 'Bid amount must be a positive whole number.' };
  }

  const { owner, profile } = await syncDiscordUserProfile(db, opts.user, undefined, now);
  await activateDueAuctions(db, now);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const auction = await getAuctionById(db, opts.auctionId);
    if (!auction) return { ok: false, reason: 'not_found', message: 'Auction not found.' };
    if (auction.status !== 'active' || auction.starts_at > now || auction.ends_at <= now) {
      return { ok: false, reason: 'not_active', message: 'This auction is not currently open for bidding.' };
    }

    const minReq = minimumNextBid(auction);
    if (bidAmount < minReq) {
      return {
        ok: false,
        reason: 'bid_too_low',
        message: `Minimum bid right now is **$${minReq.toLocaleString()}**.`,
      };
    }

    const isSelfRaise = auction.high_bidder_owner === owner;
    const holdDelta = isSelfRaise ? bidAmount - auction.high_bid : bidAmount;
    const wallet = await db
      .prepare('SELECT coins, escrow_coins FROM player_wallets WHERE owner = ?')
      .bind(owner)
      .first<{ coins: number; escrow_coins: number }>();

    if (!wallet || wallet.coins < holdDelta) {
      return {
        ok: false,
        reason: 'insufficient_funds',
        message: `Need **$${holdDelta.toLocaleString()}** available coins to lock this bid (you have **$${(wallet?.coins ?? 0).toLocaleString()}**).`,
      };
    }

    const bidId = randomHex(12);
    const holdTxId = randomHex(12);
    const prevOwner = auction.high_bidder_owner;
    const prevDiscordId = auction.high_bidder_discord_id;
    const prevBid = auction.high_bid;

    const stmts: D1PreparedLike[] = [
      // 1. Atomic auction CAS lock + coins sufficiency guard
      db
        .prepare(
          `UPDATE auctions SET
             high_bid = ?,
             high_bidder_owner = ?,
             high_bidder_discord_id = ?,
             bid_count = bid_count + 1
           WHERE id = ?
             AND status = 'active'
             AND starts_at <= ?
             AND ends_at > ?
             AND high_bid = ?
             AND COALESCE(high_bidder_owner, '') = ?
             AND (SELECT coins FROM player_wallets WHERE owner = ?) >= ?`
        )
        .bind(
          bidAmount,
          owner,
          opts.user.id,
          auction.id,
          now,
          now,
          auction.high_bid,
          prevOwner ?? '',
          owner,
          holdDelta
        ),
      // 2. Insert unique bid marker ONLY if auction update succeeded (changes() = 1)
      db
        .prepare(
          `INSERT INTO auction_bids (id, auction_id, owner, discord_id, amount, refunded, created_at)
           SELECT ?, ?, ?, ?, ?, 0, ?
           WHERE (SELECT changes()) = 1`
        )
        .bind(bidId, auction.id, owner, opts.user.id, bidAmount, now),
      // 3. Record bidder's coin -> escrow hold transaction using live wallet row before updating wallet
      db
        .prepare(
          `INSERT INTO transactions (
             id, owner, type, delta, before_coins, after_coins,
             before_escrow, after_escrow, source, ref_id, idempotency_key, meta_json, created_at
           )
           SELECT ?, ?, 'auction_bid_hold', ?, w.coins, w.coins - ?, w.escrow_coins, w.escrow_coins + ?,
                  'auction_bid', ?, ?, ?, ?
           FROM player_wallets w
           WHERE w.owner = ? AND EXISTS (SELECT 1 FROM auction_bids WHERE id = ?)`
        )
        .bind(
          holdTxId,
          owner,
          -holdDelta,
          holdDelta,
          holdDelta,
          auction.id,
          `auc_bid_hold:${bidId}`,
          JSON.stringify({ auctionId: auction.id, bidAmount, isSelfRaise }),
          now,
          owner,
          bidId
        ),
      // 4. Move coins -> escrow on bidder wallet
      db
        .prepare(
          `UPDATE player_wallets SET
             coins = coins - ?,
             escrow_coins = escrow_coins + ?,
             wallet_seq = wallet_seq + 1,
             total_spent = total_spent + ?,
             updated_at = ?
           WHERE owner = ? AND EXISTS (SELECT 1 FROM auction_bids WHERE id = ?)`
        )
        .bind(holdDelta, holdDelta, holdDelta, now, owner, bidId),
    ];

    if (prevOwner && !isSelfRaise && prevBid > 0) {
      const refundTxId = randomHex(12);
      stmts.push(
        db
          .prepare(
            `INSERT INTO transactions (
               id, owner, type, delta, before_coins, after_coins,
               before_escrow, after_escrow, source, ref_id, idempotency_key, meta_json, created_at
             )
             SELECT ?, ?, 'auction_outbid_refund', ?, w.coins, w.coins + ?, w.escrow_coins,
                    MAX(0, w.escrow_coins - ?), 'auction_refund', ?, ?, ?, ?
             FROM player_wallets w
             WHERE w.owner = ? AND EXISTS (SELECT 1 FROM auction_bids WHERE id = ?)`
          )
          .bind(
            refundTxId,
            prevOwner,
            prevBid,
            prevBid,
            prevBid,
            auction.id,
            `auc_outbid:${auction.id}:${bidId}`,
            JSON.stringify({ auctionId: auction.id, outbidBy: opts.user.id, newHighBid: bidAmount }),
            now,
            prevOwner,
            bidId
          ),
        db
          .prepare(
            `UPDATE player_wallets SET
               coins = coins + ?,
               escrow_coins = MAX(0, escrow_coins - ?),
               wallet_seq = wallet_seq + 1,
               total_earned = total_earned + ?,
               updated_at = ?
             WHERE owner = ? AND EXISTS (SELECT 1 FROM auction_bids WHERE id = ?)`
          )
          .bind(prevBid, prevBid, prevBid, now, prevOwner, bidId),
        db
          .prepare(
            `UPDATE auction_bids SET refunded = 1, refund_tx_id = ?
             WHERE auction_id = ? AND owner = ? AND id != ? AND refunded = 0
               AND EXISTS (SELECT 1 FROM auction_bids WHERE id = ?)`
          )
          .bind(refundTxId, auction.id, prevOwner, bidId, bidId)
      );
    } else if (isSelfRaise) {
      stmts.push(
        db
          .prepare(
            `UPDATE auction_bids SET refunded = 1, refund_tx_id = ?
             WHERE auction_id = ? AND owner = ? AND id != ? AND refunded = 0
               AND EXISTS (SELECT 1 FROM auction_bids WHERE id = ?)`
          )
          .bind(holdTxId, auction.id, owner, bidId, bidId)
      );
    }

    const res = await db.batch(stmts);
    if ((res[0]?.meta?.changes ?? 0) === 1 && (res[1]?.meta?.changes ?? 0) === 1) {
      const [updatedAuction, updatedWallet] = await Promise.all([
        getAuctionById(db, auction.id),
        db.prepare('SELECT coins FROM player_wallets WHERE owner = ?').bind(owner).first<{ coins: number }>(),
      ]);

      await enqueueLogOutbox(db, {
        category: 'auctions',
        dedupeKey: `auc_bid:${bidId}`,
        payload: {
          kind: 'bid',
          auctionId: auction.id,
          species: auction.species,
          animalName: auction.animal_name,
          amount: bidAmount,
          discordId: opts.user.id,
          username: profile.username,
          summary: `${profile.username} bid $${bidAmount} on ${auction.animal_name}`,
          timestamp: now,
        },
        nowMs: now,
      });

      if (opts.api && prevDiscordId && prevDiscordId !== opts.user.id) {
        const spec = ANIMAL_RULE_SPECS[auction.species as AnimalSpecies];
        opts.api
          .sendDirectMessage(
            prevDiscordId,
            v2MessagePayload([
              container(
                [
                  text(
                    `### 🔔 You Were Outbid on ${auction.animal_name}\nA fellow rancher placed **$${bidAmount.toLocaleString()}** on the **${spec?.name ?? auction.species}**.\nYour previous escrow of **$${prevBid.toLocaleString()}** has been automatically refunded!`
                  ),
                ],
                { accentColor: RANCH_COLORS.gold }
              ),
            ])
          )
          .catch(() => {});
      }

      return {
        ok: true,
        auction: updatedAuction!,
        bidAmount,
        escrowDelta: holdDelta,
        newAvailableCoins: updatedWallet?.coins ?? wallet.coins - holdDelta,
        outbidPreviousDiscordId: prevDiscordId && prevDiscordId !== opts.user.id ? prevDiscordId : null,
      };
    }
  }

  return {
    ok: false,
    reason: 'conflict',
    message: 'Another bid arrived at the exact same moment. Refresh and check the new minimum bid!',
  };
}

/**
 * Finalizes all expired auctions atomically: releases escrow, creates ONE idempotent ranch animal delivery,
 * and notifies winner via DM + auction log outbox.
 */
export async function settleDueAuctions(
  db: D1Like,
  api: DiscordApiClient | null,
  nowMs = Date.now()
): Promise<{ settledCount: number; deliveredCount: number }> {
  await activateDueAuctions(db, nowMs);
  const dueRes = await db
    .prepare("SELECT * FROM auctions WHERE status = 'active' AND ends_at <= ? ORDER BY ends_at ASC LIMIT 20")
    .bind(nowMs)
    .all<AuctionRow>();

  let settledCount = 0;
  let deliveredCount = 0;

  for (const row of dueRes.results ?? []) {
    const claimed = await db
      .prepare(
        "UPDATE auctions SET status = 'settling' WHERE id = ? AND status = 'active' AND ends_at <= ? RETURNING *"
      )
      .bind(row.id, nowMs)
      .first<AuctionRow>();

    if (!claimed) continue;

    if (!claimed.high_bidder_owner || claimed.high_bid <= 0) {
      await db
        .prepare("UPDATE auctions SET status = 'settled', settled_at = ? WHERE id = ? AND status = 'settling'")
        .bind(nowMs, claimed.id)
        .run();
      settledCount += 1;

      await enqueueLogOutbox(db, {
        category: 'auctions',
        dedupeKey: `auc_settle_log:${claimed.id}`,
        payload: {
          kind: 'settled_unsold',
          auctionId: claimed.id,
          species: claimed.species,
          animalName: claimed.animal_name,
          summary: 'Ended with no bids',
          timestamp: nowMs,
        },
        nowMs,
      });
      continue;
    }

    const winnerOwner = claimed.high_bidder_owner;
    const winnerDiscordId = claimed.high_bidder_discord_id;
    const deliveryId = randomHex(12);
    const settleTxId = randomHex(12);
    const spec = ANIMAL_RULE_SPECS[claimed.species as AnimalSpecies];
    const deliveryPayload = {
      species: claimed.species,
      name: claimed.animal_name,
      variant: claimed.variant,
      ageDays: claimed.age_days,
      auctionId: claimed.id,
      instanceId: `auction-${claimed.species}-${claimed.id}`,
    };

    const stmts: D1PreparedLike[] = [
      db
        .prepare(
          `INSERT OR IGNORE INTO ranch_deliveries (id, owner, kind, payload_json, dedupe_key, status, created_at)
           VALUES (?, ?, 'animal', ?, ?, 'pending', ?)`
        )
        .bind(deliveryId, winnerOwner, JSON.stringify(deliveryPayload), `auc_animal:${claimed.id}`, nowMs),
      db
        .prepare(
          `INSERT OR IGNORE INTO transactions (
             id, owner, type, delta, before_coins, after_coins,
             before_escrow, after_escrow, source, ref_id, idempotency_key, meta_json, created_at
           )
           SELECT ?, ?, 'auction_win_settle', 0, w.coins, w.coins, w.escrow_coins,
                  MAX(0, w.escrow_coins - ?), 'auction_settlement', ?, ?, ?, ?
           FROM player_wallets w WHERE w.owner = ?`
        )
        .bind(
          settleTxId,
          winnerOwner,
          claimed.high_bid,
          claimed.id,
          `auc_settle:${claimed.id}`,
          JSON.stringify({ auctionId: claimed.id, deliveryId, winningBid: claimed.high_bid }),
          nowMs,
          winnerOwner
        ),
      db
        .prepare(
          `UPDATE player_wallets SET
             escrow_coins = MAX(0, escrow_coins - ?),
             wallet_seq = wallet_seq + 1,
             updated_at = ?
           WHERE owner = ?`
        )
        .bind(claimed.high_bid, nowMs, winnerOwner),
      db
        .prepare(
          `UPDATE auctions SET status = 'settled', settled_at = ?, delivery_id = ?
           WHERE id = ? AND status = 'settling'`
        )
        .bind(nowMs, deliveryId, claimed.id),
    ];

    await db.batch(stmts);
    settledCount += 1;
    deliveredCount += 1;

    await enqueueLogOutbox(db, {
      category: 'auctions',
      dedupeKey: `auc_settle_log:${claimed.id}`,
      payload: {
        kind: 'settled_won',
        auctionId: claimed.id,
        species: claimed.species,
        animalName: claimed.animal_name,
        amount: claimed.high_bid,
        discordId: winnerDiscordId,
        summary: `Won for $${claimed.high_bid} — Animal queued for Ranch delivery`,
        timestamp: nowMs,
      },
      nowMs,
    });

    if (api && winnerDiscordId) {
      api
        .sendDirectMessage(
          winnerDiscordId,
          v2MessagePayload([
            container(
              [
                section(
                  [
                    `### 🏆 You Won the Auction: ${claimed.animal_name}!`,
                    `Species: **${spec?.name ?? claimed.species}** • Final Bid: **$${claimed.high_bid.toLocaleString()}**`,
                  ],
                  thumbnail(spec?.thumbnailUrl ?? 'https://sunmeadow-ranch.vercel.app/build-catalog/barn.png')
                ),
                separator(true, 1),
                text(
                  `Your new animal (**${claimed.animal_name}**) is ready in your Ranch Delivery Claim Crate and will appear inside your **${
                    spec?.shelterType && spec.shelterType !== 'none'
                      ? SHELTER_CAPACITIES[spec.shelterType].name
                      : 'Pasture'
                  }** the next time you load or sync Sunmeadow Ranch!`
                ),
              ],
              { accentColor: RANCH_COLORS.meadow }
            ),
          ])
        )
        .catch(() => {});
    }
  }

  return { settledCount, deliveredCount };
}

export async function cancelAuctionAndRefund(
  db: D1Like,
  auctionId: string,
  adminDiscordId: string,
  nowMs = Date.now()
): Promise<{ ok: true; refundedAmount: number; refundedOwner: string | null } | { ok: false; message: string }> {
  const claimed = await db
    .prepare(
      `UPDATE auctions SET status = 'cancelled', settled_at = ?
       WHERE id = ? AND status IN ('scheduled', 'active')
       RETURNING *`
    )
    .bind(nowMs, auctionId)
    .first<AuctionRow>();

  if (!claimed) {
    return { ok: false, message: 'Auction cannot be cancelled (already settling, settled, or cancelled).' };
  }

  if (claimed.high_bidder_owner && claimed.high_bid > 0) {
    await applyWalletMutation(db, {
      owner: claimed.high_bidder_owner,
      type: 'auction_cancel_refund',
      deltaCoins: claimed.high_bid,
      deltaEscrow: -claimed.high_bid,
      source: 'auction_cancel',
      refId: claimed.id,
      idempotencyKey: `auc_cancel_refund:${claimed.id}:${claimed.high_bidder_owner}`,
      meta: { cancelledBy: adminDiscordId },
      nowMs,
      extraStmts: [
        db
          .prepare("UPDATE auction_bids SET refunded = 1 WHERE auction_id = ? AND refunded = 0")
          .bind(claimed.id),
      ],
    });
  }

  await enqueueLogOutbox(db, {
    category: 'auctions',
    dedupeKey: `auc_cancel:${claimed.id}`,
    payload: {
      kind: 'cancelled',
      auctionId: claimed.id,
      species: claimed.species,
      animalName: claimed.animal_name,
      amount: claimed.high_bid,
      discordId: claimed.high_bidder_discord_id,
      summary: `Cancelled by admin <@${adminDiscordId}>`,
      timestamp: nowMs,
    },
    nowMs,
  });

  return {
    ok: true,
    refundedAmount: claimed.high_bid,
    refundedOwner: claimed.high_bidder_owner,
  };
}
