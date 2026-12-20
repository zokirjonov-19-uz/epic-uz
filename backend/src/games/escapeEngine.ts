import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getUserById, roundTon } from '../db/database.js';

export type EscapeMode = 'lite' | 'mid' | 'epic';

export interface EscapeModeConfig {
  id: EscapeMode;
  label: string;
  bounceStep: number;
  winZonePct: number;
  escapeProb: number;
  maxBounces: number;
  accentColor: string;
}

/**
 * Balanced ~94.2% RTP across all three modes matching Portals Escape mechanics:
 * - Lite: 65% Green Win Zone, +0.10x/bounce, E[N]≈4.54 -> 0.65 * 1.454 ≈ 94.5% RTP
 * - Mid:  50% Green Win Zone, +0.15x/bounce, E[N]≈5.88 -> 0.50 * 1.882 ≈ 94.1% RTP
 * - Epic: 35% Green Win Zone, +0.20x/bounce, E[N]≈8.47 -> 0.35 * 2.695 ≈ 94.3% RTP
 */
export const ESCAPE_MODES: Record<EscapeMode, EscapeModeConfig> = {
  lite: {
    id: 'lite',
    label: 'Lite',
    bounceStep: 0.1,
    winZonePct: 65,
    escapeProb: 0.22,
    maxBounces: 45,
    accentColor: '#4ade80',
  },
  mid: {
    id: 'mid',
    label: 'Mid',
    bounceStep: 0.15,
    winZonePct: 50,
    escapeProb: 0.17,
    maxBounces: 55,
    accentColor: '#f472b6',
  },
  epic: {
    id: 'epic',
    label: 'Epic',
    bounceStep: 0.2,
    winZonePct: 35,
    escapeProb: 0.118,
    maxBounces: 75,
    accentColor: '#c084fc',
  },
};

interface PendingSeed {
  serverSeed: string;
  commitHash: string;
  nonce: number;
}

const pendingSeeds = new Map<number, PendingSeed>();
const idempotencyCache = new Map<string, { createdAt: number; payload: EscapeRoundResult }>();

export interface EscapeRoundResult {
  roundId: string;
  mode: EscapeMode;
  bet: number;
  won: boolean;
  bounces: number;
  bounceStep: number;
  winZonePct: number;
  multiplier: number;
  payout: number;
  landXNorm: number; // 0..1 position along bottom floor inside winning or losing zone
  balance: number;
  commitHash: string;
  serverSeed: string;
  nonce: number;
  nextHash: string;
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function getOrCreatePendingSeed(userId: number): PendingSeed {
  const existing = pendingSeeds.get(userId);
  if (existing) return existing;
  const serverSeed = crypto.randomBytes(32).toString('hex');
  const next: PendingSeed = {
    serverSeed,
    commitHash: sha256(serverSeed),
    nonce: 1,
  };
  pendingSeeds.set(userId, next);
  return next;
}

function rotatePendingSeed(userId: number, prevNonce: number): PendingSeed {
  const serverSeed = crypto.randomBytes(32).toString('hex');
  const next: PendingSeed = {
    serverSeed,
    commitHash: sha256(serverSeed),
    nonce: prevNonce + 1,
  };
  pendingSeeds.set(userId, next);
  return next;
}

function hmacUnitFloat(serverSeed: string, message: string): number {
  const digest = crypto.createHmac('sha256', serverSeed).update(message).digest();
  const int32 = digest.readUInt32BE(0);
  return int32 / 0x100000000;
}

export function getEscapeState(userId: number) {
  const seed = getOrCreatePendingSeed(userId);
  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

  const luckOfDay = db
    .prepare(
      `
      SELECT g.payout_amount as payout, g.bet_amount as bet, g.multiplier,
             u.username, u.first_name as firstName, u.photo_url as photoUrl
      FROM game_history g
      JOIN users u ON u.id = g.user_id
      WHERE g.game_type = 'escape' AND g.payout_amount > 0 AND g.created_at >= ?
      ORDER BY (g.payout_amount - g.bet_amount) DESC
      LIMIT 1
    `
    )
    .get(dayAgo) as any;

  const luckOfWeek = db
    .prepare(
      `
      SELECT g.payout_amount as payout, g.bet_amount as bet, g.multiplier,
             u.username, u.first_name as firstName, u.photo_url as photoUrl
      FROM game_history g
      JOIN users u ON u.id = g.user_id
      WHERE g.game_type = 'escape' AND g.payout_amount > 0 AND g.created_at >= ?
      ORDER BY (g.payout_amount - g.bet_amount) DESC
      LIMIT 1
    `
    )
    .get(weekAgo) as any;

  const recentRows = db
    .prepare(
      `
      SELECT id, bet_amount as bet, payout_amount as payout, multiplier, details_json, created_at as createdAt
      FROM game_history
      WHERE game_type = 'escape' AND user_id = ?
      ORDER BY created_at DESC
      LIMIT 15
    `
    )
    .all(userId) as any[];

  const recentRounds = recentRows.map((row) => {
    let details: any = {};
    try {
      details = JSON.parse(row.details_json || '{}');
    } catch {
      details = {};
    }
    return {
      id: row.id,
      bet: row.bet,
      payout: row.payout,
      multiplier: row.multiplier,
      won: row.payout > 0,
      mode: details.mode || 'lite',
      bounces: details.bounces ?? 1,
      commitHash: details.commitHash || '',
      serverSeed: details.serverSeed || '',
      nonce: details.nonce ?? 0,
      createdAt: row.createdAt,
    };
  });

  return {
    nextHash: seed.commitHash,
    nonce: seed.nonce,
    modes: ESCAPE_MODES,
    luckOfDay: luckOfDay
      ? {
          username: luckOfDay.username || luckOfDay.firstName || 'Player',
          photoUrl: luckOfDay.photoUrl || '',
          profit: roundTon(Math.max(0, luckOfDay.payout - luckOfDay.bet)),
          payout: roundTon(luckOfDay.payout),
          multiplier: luckOfDay.multiplier,
        }
      : null,
    luckOfWeek: luckOfWeek
      ? {
          username: luckOfWeek.username || luckOfWeek.firstName || 'Player',
          photoUrl: luckOfWeek.photoUrl || '',
          profit: roundTon(Math.max(0, luckOfWeek.payout - luckOfWeek.bet)),
          payout: roundTon(luckOfWeek.payout),
          multiplier: luckOfWeek.multiplier,
        }
      : null,
    recentRounds,
  };
}

export function playEscape(
  userId: number,
  bet: number,
  modeRaw: string,
  idempotencyKey?: string
): EscapeRoundResult {
  const mode: EscapeMode = modeRaw === 'mid' || modeRaw === 'epic' ? modeRaw : 'lite';
  const cfg = ESCAPE_MODES[mode];
  const cleanBet = roundTon(bet);

  if (!Number.isFinite(cleanBet) || cleanBet < 0.05 || cleanBet > 500) {
    throw new Error('Bet must be between 0.05 and 500 TON');
  }

  // Cleanup expired idempotency cache entries (> 10 min)
  const now = Date.now();
  if (idempotencyCache.size > 250) {
    for (const [k, v] of idempotencyCache.entries()) {
      if (now - v.createdAt > 10 * 60 * 1000) idempotencyCache.delete(k);
    }
  }

  const idemKey = idempotencyKey ? `${userId}:${idempotencyKey.slice(0, 64)}` : '';
  if (idemKey && idempotencyCache.has(idemKey)) {
    return idempotencyCache.get(idemKey)!.payload;
  }

  const seed = getOrCreatePendingSeed(userId);
  const roundId = uuidv4();

  // Provably Fair deterministic rolls derived from committed serverSeed + userId + nonce + mode
  const winRoll = hmacUnitFloat(seed.serverSeed, `${userId}:${seed.nonce}:${mode}:zone`);
  const bounceRoll = hmacUnitFloat(seed.serverSeed, `${userId}:${seed.nonce}:${mode}:bounces`);
  const posRoll = hmacUnitFloat(seed.serverSeed, `${userId}:${seed.nonce}:${mode}:pos`);

  const won = winRoll < cfg.winZonePct / 100;

  // Geometric bounce count >= 1 with exact escapeProb per bounce
  const safeU = Math.min(0.999999, Math.max(0.000001, bounceRoll));
  const rawBounces = Math.floor(Math.log(1 - safeU) / Math.log(1 - cfg.escapeProb)) + 1;
  const bounces = Math.max(1, Math.min(cfg.maxBounces, rawBounces));

  const reachedMultiplier = Math.round((1 + bounces * cfg.bounceStep) * 100) / 100;
  const payout = won ? roundTon(cleanBet * reachedMultiplier) : 0;

  // Choose an exact normalized landing X inside the Green Win Zone or Red Lose Zone
  const split = cfg.winZonePct / 100;
  const landXNorm = won
    ? Math.round((0.1 + posRoll * Math.max(0.08, split - 0.18)) * 1000) / 1000
    : Math.round((split + 0.08 + posRoll * Math.max(0.08, 0.9 - (split + 0.08))) * 1000) / 1000;

  const tx = db.transaction(() => {
    // Atomic deduct & credit inside a single SQLite transaction
    adjustUserBalance(userId, -cleanBet, Math.round(cleanBet * 15), 0);
    const userAfter =
      payout > 0
        ? adjustUserBalance(userId, payout, Math.round(payout * 15), 0)
        : getUserById(userId)!;

    db.prepare(
      `
      INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
      VALUES (?, 'escape', ?, ?, ?, ?, ?, ?)
    `
    ).run(
      roundId,
      userId,
      cleanBet,
      payout,
      won ? reachedMultiplier : 0,
      JSON.stringify({
        mode,
        bounces,
        bounceStep: cfg.bounceStep,
        winZonePct: cfg.winZonePct,
        reachedMultiplier,
        won,
        commitHash: seed.commitHash,
        serverSeed: seed.serverSeed,
        nonce: seed.nonce,
      }),
      now
    );

    return userAfter.balance;
  });

  const balance = tx();
  const nextSeed = rotatePendingSeed(userId, seed.nonce);

  const payload: EscapeRoundResult = {
    roundId,
    mode,
    bet: cleanBet,
    won,
    bounces,
    bounceStep: cfg.bounceStep,
    winZonePct: cfg.winZonePct,
    multiplier: reachedMultiplier,
    payout,
    landXNorm,
    balance,
    commitHash: seed.commitHash,
    serverSeed: seed.serverSeed,
    nonce: seed.nonce,
    nextHash: nextSeed.commitHash,
  };

  if (idemKey) {
    idempotencyCache.set(idemKey, { createdAt: now, payload });
  }

  return payload;
}
