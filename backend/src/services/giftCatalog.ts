import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getUserById, roundTon, type CaseRow, type GiftRow } from '../db/database.js';

export interface CaseItemWithGift {
  id: number;
  case_id: string;
  gift_id: string;
  weight: number;
  gift: GiftRow;
}

export interface LiveDropPayload {
  id: number;
  username: string;
  gift: GiftRow;
  caseId: string;
  source: string;
  price: number;
  createdAt: number;
}

type DropBroadcastFn = (drop: LiveDropPayload) => void;
let dropBroadcaster: DropBroadcastFn | null = null;

export function setDropBroadcaster(fn: DropBroadcastFn): void {
  dropBroadcaster = fn;
}

export function getAllGifts(): GiftRow[] {
  return db.prepare('SELECT * FROM gifts ORDER BY price DESC').all() as GiftRow[];
}

export function getGiftById(giftId: string): GiftRow | undefined {
  return db.prepare('SELECT * FROM gifts WHERE id = ?').get(giftId) as GiftRow | undefined;
}

export function getAllCases(includeDisabled = false): CaseRow[] {
  const sql = includeDisabled
    ? 'SELECT * FROM cases ORDER BY sort_order ASC'
    : 'SELECT * FROM cases WHERE enabled = 1 ORDER BY sort_order ASC';
  return db.prepare(sql).all() as CaseRow[];
}

export function getCaseWithItems(caseIdOrSlug: string): { caseData: CaseRow; items: CaseItemWithGift[] } | null {
  const caseData = db
    .prepare('SELECT * FROM cases WHERE id = ? OR slug = ?')
    .get(caseIdOrSlug, caseIdOrSlug) as CaseRow | undefined;
  if (!caseData) return null;

  const rows = db
    .prepare(
      `
      SELECT ci.id, ci.case_id, ci.gift_id, ci.weight,
             g.slug, g.name, g.skin, g.price, g.rarity, g.bg_color, g.icon_key, g.is_balance_reward, g.balance_amount
      FROM case_items ci
      JOIN gifts g ON g.id = ci.gift_id
      WHERE ci.case_id = ?
      ORDER BY g.price DESC
    `
    )
    .all(caseData.id) as any[];

  const items: CaseItemWithGift[] = rows.map((r) => ({
    id: r.id,
    case_id: r.case_id,
    gift_id: r.gift_id,
    weight: r.weight,
    gift: {
      id: r.gift_id,
      slug: r.slug,
      name: r.name,
      skin: r.skin,
      price: r.price,
      rarity: r.rarity,
      bg_color: r.bg_color,
      icon_key: r.icon_key,
      is_balance_reward: r.is_balance_reward,
      balance_amount: r.balance_amount,
    },
  }));

  return { caseData, items };
}

/**
 * Case composition counts (40 gifts per paid case):
 *   16 minus (40%), 8 own-price (20%), 12 normal 1.25-2.5x (30%),
 *   2 mid 2.5-5x (~4%), 1 high 5-10x (~4%), 1 jackpot 10-200x (~2%).
 *
 * Separate balanced DROP PROBABILITIES (house-balanced ~92% RTP, scaled by case.rtp):
 *   62.0% minus, 21.0% own-price, 13.5% normal (1.25-2.5x),
 *   2.4% mid (2.5-5x), 0.85% high (5-10x), 0.25% jackpot (10-200x).
 */
export const CASE_DROP_TIERS = [
  { id: 'minus', count: 16, dropProb: 67.5, minRatio: 0, maxRatio: 0.85 },
  { id: 'even', count: 8, dropProb: 18.5, minRatio: 0.85, maxRatio: 1.25 },
  { id: 'normal', count: 12, dropProb: 11.2, minRatio: 1.25, maxRatio: 2.5 },
  { id: 'mid', count: 2, dropProb: 2.0, minRatio: 2.5, maxRatio: 5.0 },
  { id: 'high', count: 1, dropProb: 0.65, minRatio: 5.0, maxRatio: 10.0 },
  { id: 'jackpot', count: 1, dropProb: 0.15, minRatio: 10.0, maxRatio: Number.POSITIVE_INFINITY },
] as const;

export function pickWeightedItem(items: CaseItemWithGift[], rtp = 92, casePrice = 0): CaseItemWithGift {
  if (casePrice > 0) {
    // Allow Admin Panel RTP slider (default 92%) to gently scale profit tiers vs minus tier
    const rtpScale = Math.max(0.55, Math.min(1.45, rtp / 92));

    const buckets = CASE_DROP_TIERS.map((tier) => {
      const entries = items.filter((it) => {
        const ratio = it.gift.price / casePrice;
        return ratio >= tier.minRatio && ratio < tier.maxRatio;
      });
      let effectiveProb: number = tier.dropProb;
      if (tier.id === 'jackpot' && entries.length > 0) {
        // Keep jackpot EV contribution capped at ~3.5% of case price regardless of whether #1 is 20x or 1000x
        const avgRatio = entries.reduce((s, e) => s + e.gift.price / casePrice, 0) / entries.length;
        effectiveProb = Math.min(0.25, Math.max(0.0015, (3.5 / Math.max(10, avgRatio)) * rtpScale));
      } else if (tier.id === 'minus') {
        effectiveProb = tier.dropProb / Math.sqrt(rtpScale);
      } else if (tier.id !== 'even') {
        effectiveProb = tier.dropProb * rtpScale;
      }
      return { ...tier, entries, effectiveProb };
    }).filter((b) => b.entries.length > 0);

    if (buckets.length > 0) {
      const totalProb = buckets.reduce((sum, b) => sum + b.effectiveProb, 0);
      let roll = (crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff) * totalProb;
      let chosenBucket = buckets[buckets.length - 1];
      for (const b of buckets) {
        roll -= b.effectiveProb;
        if (roll <= 0) {
          chosenBucket = b;
          break;
        }
      }

      if (chosenBucket.id === 'jackpot' && chosenBucket.entries.length > 1) {
        const subWeights = chosenBucket.entries.map((it) => {
          const ratio = Math.max(10, it.gift.price / casePrice);
          return { it, w: 1 / Math.pow(ratio, 0.85) };
        });
        const subTotal = subWeights.reduce((s, x) => s + x.w, 0);
        let subRoll = (crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff) * subTotal;
        for (const x of subWeights) {
          subRoll -= x.w;
          if (subRoll <= 0) return x.it;
        }
        return subWeights[subWeights.length - 1].it;
      }

      const idx = crypto.randomInt(0, chosenBucket.entries.length);
      return chosenBucket.entries[idx];
    }
  }

  // Free cases (Free 24h / Free) use raw configured weights adjusted gently by RTP
  const rtpFactor = Math.max(0.4, Math.min(1.6, rtp / 92));
  const avgPrice = items.reduce((s, i) => s + i.gift.price, 0) / Math.max(1, items.length);

  const adjusted = items.map((item) => {
    const mult = item.gift.price > avgPrice ? rtpFactor : 1;
    return { item, w: Math.max(0.001, item.weight * mult) };
  });

  const totalWeight = adjusted.reduce((acc, a) => acc + a.w, 0);
  const randBytes = crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff;
  let roll = randBytes * totalWeight;

  for (const entry of adjusted) {
    roll -= entry.w;
    if (roll <= 0) return entry.item;
  }
  return adjusted[adjusted.length - 1].item;
}

export function recordLiveDrop(
  userId: number | null,
  username: string,
  gift: GiftRow,
  caseId: string,
  source = 'case'
): LiveDropPayload {
  const now = Date.now();
  const info = db
    .prepare(
      `
      INSERT INTO live_drops (user_id, username, gift_id, case_id, source, price, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(userId, username, gift.id, caseId, source, gift.price, now);

  const payload: LiveDropPayload = {
    id: Number(info.lastInsertRowid),
    username,
    gift,
    caseId,
    source,
    price: gift.price,
    createdAt: now,
  };

  if (dropBroadcaster) {
    dropBroadcaster(payload);
  }
  return payload;
}

export function getRecentLiveDrops(limit = 25): LiveDropPayload[] {
  const rows = db
    .prepare(
      `
      SELECT ld.id, ld.username, ld.case_id, ld.source, ld.price, ld.created_at,
             g.id as gift_id, g.slug, g.name, g.skin, g.price as gift_price, g.rarity,
             g.bg_color, g.icon_key, g.is_balance_reward, g.balance_amount
      FROM live_drops ld
      JOIN gifts g ON g.id = ld.gift_id
      ORDER BY ld.id DESC
      LIMIT ?
    `
    )
    .all(limit) as any[];

  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    caseId: r.case_id,
    source: r.source,
    price: r.price,
    createdAt: r.created_at,
    gift: {
      id: r.gift_id,
      slug: r.slug,
      name: r.name,
      skin: r.skin,
      price: r.gift_price,
      rarity: r.rarity,
      bg_color: r.bg_color,
      icon_key: r.icon_key,
      is_balance_reward: r.is_balance_reward,
      balance_amount: r.balance_amount,
    },
  }));
}

export function openCaseForUser(userId: number, caseIdOrSlug: string) {
  const found = getCaseWithItems(caseIdOrSlug);
  if (!found) throw new Error('Case not found');
  const { caseData, items } = found;
  if (!caseData.enabled) throw new Error('This box is currently unavailable');
  if (items.length === 0) throw new Error('Case has no items');

  const user = getUserById(userId);
  if (!user) throw new Error('User not found');

  const now = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;

  if (caseData.id === 'free24') {
    const elapsed = now - user.free24_last_claim;
    if (user.free24_last_claim > 0 && elapsed < DAY_MS) {
      const remainingMs = DAY_MS - elapsed;
      throw new Error(`COOLDOWN:${remainingMs}`);
    }
  } else if (caseData.id === 'free') {
    if (user.free_box_unlocked <= 0) {
      throw new Error('Unlock Free Box by activating a promocode (try FREEBOX) or completing Earn tasks');
    }
  } else if (user.balance < caseData.price) {
    throw new Error('Insufficient balance');
  }

  const picked = pickWeightedItem(items, caseData.rtp, caseData.price);
  const wonGift = picked.gift;
  let inventoryId: string | null = null;

  const tx = db.transaction(() => {
    if (caseData.id === 'free24') {
      db.prepare('UPDATE users SET free24_last_claim = ?, points = points + 15 WHERE id = ?').run(now, userId);
    } else if (caseData.id === 'free') {
      db.prepare('UPDATE users SET free_box_unlocked = free_box_unlocked - 1, points = points + 25 WHERE id = ?').run(userId);
    } else {
      adjustUserBalance(userId, -caseData.price, Math.round(caseData.price * 50), 0);
    }

    if (wonGift.is_balance_reward) {
      adjustUserBalance(userId, wonGift.balance_amount, 5, 0);
    } else {
      inventoryId = uuidv4();
      db.prepare(
        `
        INSERT INTO user_inventory (id, user_id, gift_id, status, source, created_at)
        VALUES (?, ?, ?, 'available', 'case', ?)
      `
      ).run(inventoryId, userId, wonGift.id, now);
    }

    db.prepare(
      `
      INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
      VALUES (?, 'case', ?, ?, ?, ?, ?, ?)
    `
    ).run(
      uuidv4(),
      userId,
      caseData.price,
      wonGift.price,
      caseData.price > 0 ? roundTon(wonGift.price / caseData.price) : 0,
      JSON.stringify({ caseId: caseData.id, giftId: wonGift.id }),
      now
    );
  });

  tx();

  // Build 48-item roulette reel with winning gift locked at index 36
  const winIndex = 36;
  const reel: GiftRow[] = [];
  for (let i = 0; i < 48; i++) {
    if (i === winIndex) {
      reel.push(wonGift);
    } else {
      const randomItem = items[Math.floor(Math.random() * items.length)].gift;
      reel.push(randomItem);
    }
  }

  if (!wonGift.is_balance_reward || wonGift.price >= 0.1) {
    recordLiveDrop(userId, user.username, wonGift, caseData.id, 'case');
  }

  const updatedUser = getUserById(userId)!;
  return {
    caseId: caseData.id,
    wonGift,
    inventoryId,
    winIndex,
    reel,
    balance: updatedUser.balance,
    free24NextClaimAt: caseData.id === 'free24' ? now + DAY_MS : updatedUser.free24_last_claim + DAY_MS,
  };
}

export function getUserInventory(userId: number) {
  return db
    .prepare(
      `
      SELECT ui.id, ui.status, ui.source, ui.tg_gift_msg_id, ui.created_at,
             g.id as gift_id, g.slug, g.name, g.skin, g.price, g.rarity, g.bg_color, g.icon_key
      FROM user_inventory ui
      JOIN gifts g ON g.id = ui.gift_id
      WHERE ui.user_id = ? AND ui.status IN ('available', 'withdraw_pending')
      ORDER BY ui.created_at DESC
    `
    )
    .all(userId);
}
