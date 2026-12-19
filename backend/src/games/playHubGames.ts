import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getUserById, roundTon, type GiftRow } from '../db/database.js';
import { getAllGifts, getGiftById, recordLiveDrop } from '../services/giftCatalog.js';

function secureRandom(): number {
  return crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
}

// ==================== 1. UPGRADE ====================
export function playUpgrade(
  userId: number,
  inventoryIds: string[],
  targetGiftId: string,
  tonStake = 0
) {
  const target = getGiftById(targetGiftId);
  if (!target || target.is_balance_reward) throw new Error('Invalid target gift');

  const user = getUserById(userId)!;
  let totalInput = roundTon(Math.max(0, tonStake));

  const tx = db.transaction(() => {
    if (inventoryIds.length > 6) throw new Error('Select up to 6 gifts');
    for (const invId of inventoryIds) {
      const row = db
        .prepare(
          `
          SELECT ui.id, g.price
          FROM user_inventory ui
          JOIN gifts g ON g.id = ui.gift_id
          WHERE ui.id = ? AND ui.user_id = ? AND ui.status = 'available'
        `
        )
        .get(invId, userId) as { id: string; price: number } | undefined;
      if (!row) throw new Error('Selected gift is not available');
      totalInput = roundTon(totalInput + row.price);
    }

    if (totalInput <= 0) throw new Error('Select gifts or enter TON amount to upgrade');
    const rawChance = (totalInput / target.price) * 94;
    if (rawChance < 1 || rawChance > 75) {
      throw new Error('Win chance must be between 1% and 75% (choose a more valuable target gift)');
    }
    const chancePct = Math.round(rawChance * 100) / 100;

    // Deduct stake
    if (tonStake > 0) {
      adjustUserBalance(userId, -roundTon(tonStake), Math.round(totalInput * 20), 0);
    } else {
      adjustUserBalance(userId, 0, Math.round(totalInput * 20), 0);
    }
    for (const invId of inventoryIds) {
      db.prepare("UPDATE user_inventory SET status = 'in_game' WHERE id = ?").run(invId);
    }

    const roll = secureRandom() * 100;
    const won = roll < chancePct;
    // Target angle in degrees (green arc starts at 0 deg clockwise to chancePct * 3.6)
    const angle = Math.round(roll * 3.6 * 10) / 10;
    let newInventoryId: string | null = null;
    const now = Date.now();

    if (won) {
      newInventoryId = uuidv4();
      db.prepare(
        "INSERT INTO user_inventory (id, user_id, gift_id, status, source, created_at) VALUES (?, ?, ?, 'available', 'upgrade', ?)"
      ).run(newInventoryId, userId, target.id, now);
    }

    db.prepare(
      `
      INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
      VALUES (?, 'upgrade', ?, ?, ?, ?, ?, ?)
    `
    ).run(
      uuidv4(),
      userId,
      totalInput,
      won ? target.price : 0,
      won ? roundTon(target.price / totalInput) : 0,
      JSON.stringify({ targetGiftId: target.id, chancePct, roll: Math.round(roll * 100) / 100, won }),
      now
    );

    return { won, chancePct, roll, angle, target, newInventoryId, balance: getUserById(userId)!.balance };
  });

  const res = tx();
  if (res.won) {
    recordLiveDrop(userId, user.username, target, 'upgrade', 'upgrade');
  }
  return res;
}

// ==================== 2. MINES (5x5 grid, 3-24 mines) ====================
interface MinesSession {
  id: string;
  userId: number;
  bet: number;
  mineCount: number;
  mines: Set<number>;
  revealed: number[];
  status: 'active' | 'won' | 'lost';
  currentMultiplier: number;
}

const activeMinesSessions = new Map<number, MinesSession>();

export function calcMinesMultiplier(mineCount: number, revealedCount: number): number {
  if (revealedCount <= 0) return 1.0;
  let prob = 1;
  for (let i = 0; i < revealedCount; i++) {
    prob *= (25 - mineCount - i) / (25 - i);
  }
  return Math.max(1.01, Math.floor((0.97 / prob) * 100) / 100);
}

export function getMinesUpcomingMultipliers(mineCount: number, revealedCount: number): number[] {
  const list: number[] = [];
  const maxSafe = 25 - mineCount;
  for (let i = Math.max(1, revealedCount + 1); i <= Math.min(maxSafe, revealedCount + 6); i++) {
    list.push(calcMinesMultiplier(mineCount, i));
  }
  return list;
}

export function getActiveMinesSession(userId: number) {
  const s = activeMinesSessions.get(userId);
  if (!s || s.status !== 'active') return null;
  return {
    id: s.id,
    bet: s.bet,
    mineCount: s.mineCount,
    revealed: s.revealed,
    currentMultiplier: s.currentMultiplier,
    currentPayout: roundTon(s.bet * s.currentMultiplier),
    upcomingMultipliers: getMinesUpcomingMultipliers(s.mineCount, s.revealed.length),
  };
}

export function startMinesGame(userId: number, bet: number, mineCount: number) {
  const existing = activeMinesSessions.get(userId);
  if (existing && existing.status === 'active') {
    throw new Error('Finish or cash out your current Mines game first');
  }
  const cleanBet = roundTon(bet);
  const minesNum = Math.floor(mineCount);
  if (!Number.isFinite(cleanBet) || cleanBet < 0.05 || cleanBet > 500) {
    throw new Error('Bet must be between 0.05 and 500 TON');
  }
  if (minesNum < 3 || minesNum > 24) {
    throw new Error('Mines count must be between 3 and 24');
  }

  const user = adjustUserBalance(userId, -cleanBet, Math.round(cleanBet * 15), 0);

  const indices = Array.from({ length: 25 }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(secureRandom() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const mines = new Set(indices.slice(0, minesNum));

  const session: MinesSession = {
    id: uuidv4(),
    userId,
    bet: cleanBet,
    mineCount: minesNum,
    mines,
    revealed: [],
    status: 'active',
    currentMultiplier: 1.0,
  };
  activeMinesSessions.set(userId, session);

  return {
    session: getActiveMinesSession(userId),
    balance: user.balance,
  };
}

export function revealMinesTile(userId: number, tileIndex: number) {
  const s = activeMinesSessions.get(userId);
  if (!s || s.status !== 'active') throw new Error('No active Mines game');
  if (tileIndex < 0 || tileIndex > 24) throw new Error('Invalid tile');
  if (s.revealed.includes(tileIndex)) throw new Error('Tile already revealed');

  if (s.mines.has(tileIndex)) {
    s.status = 'lost';
    activeMinesSessions.delete(userId);
    db.prepare(
      `
      INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
      VALUES (?, 'mines', ?, ?, 0, 0, ?, ?)
    `
    ).run(uuidv4(), userId, s.bet, JSON.stringify({ mineCount: s.mineCount, revealed: s.revealed.length }), Date.now());

    return {
      hitMine: true,
      tileIndex,
      mines: Array.from(s.mines),
      revealed: s.revealed,
      balance: getUserById(userId)!.balance,
    };
  }

  s.revealed.push(tileIndex);
  s.currentMultiplier = calcMinesMultiplier(s.mineCount, s.revealed.length);

  // Auto cashout if all safe tiles revealed
  if (s.revealed.length >= 25 - s.mineCount) {
    const cashed = cashoutMinesGame(userId);
    return {
      hitMine: false,
      tileIndex,
      autoCashedOut: true,
      ...cashed,
    };
  }

  return {
    hitMine: false,
    tileIndex,
    session: getActiveMinesSession(userId),
    balance: getUserById(userId)!.balance,
  };
}

export function cashoutMinesGame(userId: number) {
  const s = activeMinesSessions.get(userId);
  if (!s || s.status !== 'active') throw new Error('No active Mines game');
  if (s.revealed.length === 0) throw new Error('Reveal at least 1 safe tile before cashing out');

  s.status = 'won';
  activeMinesSessions.delete(userId);

  const payout = roundTon(s.bet * s.currentMultiplier);
  const user = adjustUserBalance(userId, payout, Math.round(payout * 20), 0);

  db.prepare(
    `
    INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
    VALUES (?, 'mines', ?, ?, ?, ?, ?, ?)
  `
  ).run(
    uuidv4(),
    userId,
    s.bet,
    payout,
    s.currentMultiplier,
    JSON.stringify({ mineCount: s.mineCount, revealed: s.revealed.length }),
    Date.now()
  );

  return {
    cashedOut: true,
    payout,
    multiplier: s.currentMultiplier,
    mines: Array.from(s.mines),
    revealed: s.revealed,
    balance: user.balance,
  };
}

// ==================== 3. SPINS (6x5 Slot Machine) ====================
const SLOT_SYMBOLS = [
  { key: 'pepe', name: 'Plush Pepe', mult8: 2.5, mult10: 6.0, mult12: 18.0, weight: 8 },
  { key: 'diamond_ring', name: 'Diamond Ring', mult8: 1.8, mult10: 4.0, mult12: 12.0, weight: 10 },
  { key: 'heart_locket', name: 'Heart Locket', mult8: 1.4, mult10: 3.0, mult12: 8.0, weight: 12 },
  { key: 'scared_cat', name: 'Scared Cat', mult8: 1.0, mult10: 2.2, mult12: 5.5, weight: 14 },
  { key: 'astral_shard', name: 'Astral Shard', mult8: 0.75, mult10: 1.5, mult12: 3.8, weight: 16 },
  { key: 'cake', name: 'Homemade Cake', mult8: 0.5, mult10: 1.1, mult12: 2.6, weight: 18 },
  { key: 'cupcake', name: 'Whip Cupcake', mult8: 0.35, mult10: 0.8, mult12: 2.0, weight: 20 },
  { key: 'ice_cream', name: 'Ice Cream', mult8: 0.25, mult10: 0.6, mult12: 1.5, weight: 22 },
  { key: 'scatter_star', name: 'Bonus Scatter', mult8: 5.0, mult10: 15.0, mult12: 40.0, weight: 4 },
];

export function playSpins(userId: number, bet: number, doubleChance = false, buyFeature = false) {
  const baseBet = roundTon(bet);
  if (!Number.isFinite(baseBet) || baseBet < 0.05 || baseBet > 100) {
    throw new Error('Bet must be between 0.05 and 100 TON');
  }

  const cost = buyFeature ? roundTon(baseBet * 100) : doubleChance ? roundTon(baseBet * 1.25) : baseBet;
  adjustUserBalance(userId, -cost, Math.round(cost * 15), 0);

  const weights = SLOT_SYMBOLS.map((s) =>
    s.key === 'scatter_star' && doubleChance ? s.weight * 2 : s.weight
  );
  const totalW = weights.reduce((a, b) => a + b, 0);

  const pickSymbol = () => {
    let r = secureRandom() * totalW;
    for (let i = 0; i < SLOT_SYMBOLS.length; i++) {
      r -= weights[i];
      if (r <= 0) return SLOT_SYMBOLS[i];
    }
    return SLOT_SYMBOLS[0];
  };

  const rounds = buyFeature ? 6 : 1;
  let totalPayout = 0;
  let finalGrid: string[][] = [];
  let winningKeys: string[] = [];
  let featureBonusMult = 1;

  for (let round = 0; round < rounds; round++) {
    const grid: string[][] = [];
    const counts: Record<string, number> = {};

    for (let r = 0; r < 5; r++) {
      const row: string[] = [];
      for (let c = 0; c < 6; c++) {
        const sym = pickSymbol();
        row.push(sym.key);
        counts[sym.key] = (counts[sym.key] || 0) + 1;
      }
      grid.push(row);
    }

    let roundWin = 0;
    const roundWinning: string[] = [];
    const scatterCount = counts['scatter_star'] || 0;
    if (scatterCount >= 4) {
      featureBonusMult += scatterCount >= 5 ? 5 : 2;
      roundWinning.push('scatter_star');
      roundWin += baseBet * (scatterCount * 1.5);
    }

    for (const sym of SLOT_SYMBOLS) {
      if (sym.key === 'scatter_star') continue;
      const cnt = counts[sym.key] || 0;
      if (cnt >= 8) {
        const m = cnt >= 12 ? sym.mult12 : cnt >= 10 ? sym.mult10 : sym.mult8;
        roundWin += baseBet * m;
        roundWinning.push(sym.key);
      }
    }

    if (buyFeature) {
      const bonusBoost = [1, 2, 3, 5, 10][Math.floor(secureRandom() * 5)];
      roundWin *= bonusBoost;
    } else if (featureBonusMult > 1) {
      roundWin *= featureBonusMult;
    }

    totalPayout += roundWin;
    finalGrid = grid;
    winningKeys = roundWinning;
  }

  totalPayout = roundTon(totalPayout);
  let user = getUserById(userId)!;
  if (totalPayout > 0) {
    user = adjustUserBalance(userId, totalPayout, Math.round(totalPayout * 15), 0);
  }

  const mult = cost > 0 ? roundTon(totalPayout / baseBet) : 0;
  db.prepare(
    `
    INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
    VALUES (?, 'spins', ?, ?, ?, ?, ?, ?)
  `
  ).run(uuidv4(), userId, cost, totalPayout, mult, JSON.stringify({ doubleChance, buyFeature, winningKeys }), Date.now());

  return {
    grid: finalGrid,
    winningKeys,
    cost,
    payout: totalPayout,
    multiplier: mult,
    featureTriggered: buyFeature || featureBonusMult > 1,
    balance: user.balance,
  };
}

// ==================== 4. PLINKO ====================
export const PLINKO_TABLES = {
  easy: {
    rows: 8,
    multipliers: [5.6, 2.1, 1.1, 1.0, 0.5, 1.0, 1.1, 2.1, 5.6],
  },
  medium: {
    rows: 12,
    multipliers: [18, 11, 4, 2, 1.1, 0.4, 0.2, 0.4, 1.1, 2, 4, 11, 18],
  },
  hard: {
    rows: 16,
    multipliers: [100, 35, 14, 5, 2, 0.8, 0.3, 0.2, 0.2, 0.2, 0.3, 0.8, 2, 5, 14, 35, 100],
  },
} as const;

export type PlinkoDifficulty = keyof typeof PLINKO_TABLES;

export function playPlinko(userId: number, bet: number, difficulty: PlinkoDifficulty) {
  const table = PLINKO_TABLES[difficulty] || PLINKO_TABLES.medium;
  const cleanBet = roundTon(bet);
  if (!Number.isFinite(cleanBet) || cleanBet < 0.05 || cleanBet > 500) {
    throw new Error('Bet must be between 0.05 and 500 TON');
  }

  adjustUserBalance(userId, -cleanBet, Math.round(cleanBet * 15), 0);

  // Each peg bounces Left (0) or Right (1) with 50/50 binomial physics
  const path: number[] = [];
  let bucketIndex = 0;
  for (let i = 0; i < table.rows; i++) {
    const dir = secureRandom() < 0.5 ? 0 : 1;
    path.push(dir);
    bucketIndex += dir;
  }

  const multiplier = table.multipliers[bucketIndex];
  const payout = roundTon(cleanBet * multiplier);
  const user = payout > 0 ? adjustUserBalance(userId, payout, Math.round(payout * 15), 0) : getUserById(userId)!;

  db.prepare(
    `
    INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
    VALUES (?, 'plinko', ?, ?, ?, ?, ?, ?)
  `
  ).run(uuidv4(), userId, cleanBet, payout, multiplier, JSON.stringify({ difficulty, bucketIndex }), Date.now());

  return {
    difficulty,
    rows: table.rows,
    path,
    bucketIndex,
    multiplier,
    payout,
    balance: user.balance,
  };
}

// ==================== 5. DICE ====================
export function playDice(userId: number, bet: number, threshold: number, mode: 'higher' | 'lower') {
  const cleanBet = roundTon(bet);
  if (!Number.isFinite(cleanBet) || cleanBet < 0.05 || cleanBet > 500) {
    throw new Error('Bet must be between 0.05 and 500 TON');
  }
  const t = Math.round(threshold * 100) / 100;
  if (t < 2 || t > 98) throw new Error('Target must be between 2 and 98');

  const winChance = mode === 'higher' ? roundTon(100 - t) : roundTon(t);
  if (winChance < 2 || winChance > 96) throw new Error('Win chance must be between 2% and 96%');

  const multiplier = Math.floor((98 / winChance) * 100) / 100;
  adjustUserBalance(userId, -cleanBet, Math.round(cleanBet * 15), 0);

  const roll = Math.floor(secureRandom() * 10000) / 100; // 0.00 to 99.99
  const won = mode === 'higher' ? roll > t : roll < t;
  const payout = won ? roundTon(cleanBet * multiplier) : 0;

  const user = payout > 0 ? adjustUserBalance(userId, payout, Math.round(payout * 20), 0) : getUserById(userId)!;

  db.prepare(
    `
    INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
    VALUES (?, 'dice', ?, ?, ?, ?, ?, ?)
  `
  ).run(uuidv4(), userId, cleanBet, payout, won ? multiplier : 0, JSON.stringify({ threshold: t, mode, roll }), Date.now());

  return {
    roll,
    threshold: t,
    mode,
    winChance,
    multiplier,
    won,
    payout,
    balance: user.balance,
  };
}

// ==================== 6. CRAFTS ====================
const CRAFT_MODES = {
  safe: {
    name: 'Safe',
    maxMult: 3,
    minMult: 0.6,
    table: [
      { mult: 0.6, w: 30 },
      { mult: 0.8, w: 28 },
      { mult: 1.05, w: 22 },
      { mult: 1.4, w: 12 },
      { mult: 2.0, w: 6 },
      { mult: 3.0, w: 2 },
    ],
  },
  normal: {
    name: 'Normal',
    maxMult: 5,
    minMult: 0.35,
    table: [
      { mult: 0.35, w: 34 },
      { mult: 0.65, w: 28 },
      { mult: 1.0, w: 18 },
      { mult: 1.6, w: 11 },
      { mult: 2.8, w: 6 },
      { mult: 5.0, w: 3 },
    ],
  },
  risky: {
    name: 'Risky',
    maxMult: 100,
    minMult: 0.1,
    table: [
      { mult: 0.1, w: 48 },
      { mult: 0.35, w: 28 },
      { mult: 0.8, w: 12 },
      { mult: 2.5, w: 7 },
      { mult: 10.0, w: 3.8 },
      { mult: 35.0, w: 1.0 },
      { mult: 100.0, w: 0.2 },
    ],
  },
} as const;

export type CraftMode = keyof typeof CRAFT_MODES;

export function playCrafts(userId: number, inventoryIds: string[], mode: CraftMode) {
  if (!Array.isArray(inventoryIds) || inventoryIds.length < 2 || inventoryIds.length > 9) {
    throw new Error('Select between 2 and 9 gifts to craft');
  }
  const craftMode = CRAFT_MODES[mode] || CRAFT_MODES.normal;
  const user = getUserById(userId)!;
  const allRealGifts = getAllGifts().filter((g) => !g.is_balance_reward);

  const tx = db.transaction(() => {
    let totalValue = 0;
    for (const invId of inventoryIds) {
      const row = db
        .prepare(
          `
          SELECT ui.id, g.price
          FROM user_inventory ui
          JOIN gifts g ON g.id = ui.gift_id
          WHERE ui.id = ? AND ui.user_id = ? AND ui.status = 'available'
        `
        )
        .get(invId, userId) as { id: string; price: number } | undefined;
      if (!row) throw new Error('One of the selected gifts is unavailable');
      totalValue = roundTon(totalValue + row.price);
    }

    for (const invId of inventoryIds) {
      db.prepare("UPDATE user_inventory SET status = 'in_game' WHERE id = ?").run(invId);
    }

    // Roll multiplier
    const totalW = craftMode.table.reduce((s, e) => s + e.w, 0);
    let r = secureRandom() * totalW;
    let rolledMult: number = craftMode.table[0].mult;
    for (const e of craftMode.table) {
      r -= e.w;
      if (r <= 0) {
        rolledMult = e.mult;
        break;
      }
    }

    const targetValue = roundTon(totalValue * rolledMult);
    // Find closest gift to targetValue
    let craftedGift: GiftRow = allRealGifts[allRealGifts.length - 1];
    let bestDiff = Infinity;
    for (const g of allRealGifts) {
      const diff = Math.abs(g.price - targetValue);
      if (diff < bestDiff) {
        bestDiff = diff;
        craftedGift = g;
      }
    }

    const newInventoryId = uuidv4();
    const now = Date.now();
    db.prepare(
      "INSERT INTO user_inventory (id, user_id, gift_id, status, source, created_at) VALUES (?, ?, ?, 'available', 'craft', ?)"
    ).run(newInventoryId, userId, craftedGift.id, now);

    adjustUserBalance(userId, 0, Math.round(totalValue * 20), 0);

    db.prepare(
      `
      INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
      VALUES (?, 'crafts', ?, ?, ?, ?, ?, ?)
    `
    ).run(
      uuidv4(),
      userId,
      totalValue,
      craftedGift.price,
      rolledMult,
      JSON.stringify({ mode, craftedGiftId: craftedGift.id }),
      now
    );

    // Build tape of multipliers for UI animation
    const winIndex = 32;
    const tape: number[] = [];
    for (let i = 0; i < 42; i++) {
      if (i === winIndex) tape.push(rolledMult);
      else tape.push(craftMode.table[Math.floor(Math.random() * craftMode.table.length)].mult);
    }

    return {
      mode,
      inputValue: totalValue,
      multiplier: rolledMult,
      craftedGift,
      inventoryId: newInventoryId,
      tape,
      winIndex,
      balance: getUserById(userId)!.balance,
    };
  });

  const result = tx();
  if (result.multiplier >= 1.5) {
    recordLiveDrop(userId, user.username, result.craftedGift, 'crafts', 'craft');
  }
  return result;
}
