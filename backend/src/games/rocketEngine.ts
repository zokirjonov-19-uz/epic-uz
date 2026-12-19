import crypto from 'crypto';
import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getUserById, roundTon } from '../db/database.js';

export interface RocketPlayerBet {
  id: string;
  userId: number | null;
  username: string;
  avatarColor: string;
  amount: number;
  autoCashout: number | null;
  cashedOutAt: number | null;
  payout: number;
  isBot?: boolean;
}

export interface RocketState {
  roundId: number;
  phase: 'countdown' | 'flying' | 'crashed';
  countdown: number;
  multiplier: number;
  crashPoint: number | null;
  history: number[];
  players: RocketPlayerBet[];
  rocketSkin: 'green' | 'gold' | 'red';
}

const BOT_NAMES = [
  'MDFZ', '@w8ble', 'elasti', 'YAMM1', 'nolan', 'Adelal', 'Артём', 'kyugsu',
  'Misty', 'Raven_VIP', 'venobo3', 'Мамонт', 'shatgun', 'Джо', 'Евгений',
];
const AVATAR_COLORS = ['#22c55e', '#3b82f6', '#a855f7', '#f59e0b', '#ec4899', '#06b6d4', '#ef4444'];

function generateCrashPoint(): number {
  const r = crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff;
  // Classic 3% house edge crash distribution
  if (r < 0.04) return 1.0;
  const raw = Math.max(1.01, (0.97 / (1 - r)));
  return Math.min(100, Math.floor(raw * 100) / 100);
}

export class RocketEngine {
  private io: Server;
  private roundId = 10420;
  private phase: 'countdown' | 'flying' | 'crashed' = 'countdown';
  private countdown = 5;
  private multiplier = 1.0;
  private targetCrash = 2.15;
  private flyStartedAt = 0;
  private history: number[] = [1.19, 1.2, 2.01, 13.5, 1.0, 2.87, 1.45, 3.12];
  private players: RocketPlayerBet[] = [];
  private rocketSkin: 'green' | 'gold' | 'red' = 'green';
  private timer: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.startCountdown();
  }

  public getState(): RocketState {
    return {
      roundId: this.roundId,
      phase: this.phase,
      countdown: this.countdown,
      multiplier: this.multiplier,
      crashPoint: this.phase === 'crashed' ? this.targetCrash : null,
      history: this.history.slice(0, 12),
      players: this.players.slice(0, 25),
      rocketSkin: this.rocketSkin,
    };
  }

  private emit(): void {
    this.io.emit('rocket:state', this.getState());
  }

  private seedAmbientBots(): void {
    const count = 4 + Math.floor(Math.random() * 5);
    const shuffled = [...BOT_NAMES].sort(() => Math.random() - 0.5).slice(0, count);
    this.players = shuffled.map((name, idx) => ({
      id: `bot_${this.roundId}_${idx}`,
      userId: null,
      username: name,
      avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
      amount: roundTon([0.1, 0.25, 0.5, 1.0, 1.5, 2.0, 3.5, 5.0][Math.floor(Math.random() * 8)]),
      autoCashout: roundTon(1.15 + Math.random() * 2.8),
      cashedOutAt: null,
      payout: 0,
      isBot: true,
    }));
  }

  private startCountdown(): void {
    this.roundId++;
    this.phase = 'countdown';
    this.countdown = 5;
    this.multiplier = 1.0;
    this.targetCrash = generateCrashPoint();
    const skins: Array<'green' | 'gold' | 'red'> = ['green', 'gold', 'red'];
    this.rocketSkin = skins[this.roundId % skins.length];
    this.seedAmbientBots();
    this.emit();

    let ticks = 5;
    this.timer = setInterval(() => {
      ticks--;
      this.countdown = Math.max(0, ticks);
      if (ticks <= 0) {
        if (this.timer) clearInterval(this.timer);
        this.startFlying();
      } else {
        this.emit();
      }
    }, 1000);
  }

  private startFlying(): void {
    this.phase = 'flying';
    this.flyStartedAt = Date.now();
    this.multiplier = 1.0;
    this.emit();

    this.timer = setInterval(() => {
      const elapsedSec = (Date.now() - this.flyStartedAt) / 1000;
      const nextMult = Math.floor(Math.exp(0.115 * elapsedSec) * 100) / 100;
      this.multiplier = Math.max(1.0, nextMult);

      // Process auto-cashouts for real players & bots
      for (const p of this.players) {
        if (p.cashedOutAt === null && p.autoCashout && this.multiplier >= p.autoCashout && this.multiplier < this.targetCrash) {
          this.executeCashout(p, p.autoCashout);
        }
      }

      if (this.multiplier >= this.targetCrash) {
        this.multiplier = this.targetCrash;
        if (this.timer) clearInterval(this.timer);
        this.handleCrash();
        return;
      }

      this.emit();
    }, 80);
  }

  private handleCrash(): void {
    this.phase = 'crashed';
    this.history.unshift(this.targetCrash);
    if (this.history.length > 15) this.history.pop();

    // Record losses for real players who didn't cash out
    const now = Date.now();
    for (const p of this.players) {
      if (!p.isBot && p.userId && p.cashedOutAt === null) {
        db.prepare(
          `
          INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
          VALUES (?, 'rocket', ?, ?, 0, 0, ?, ?)
        `
        ).run(uuidv4(), p.userId, p.amount, JSON.stringify({ roundId: this.roundId, crashPoint: this.targetCrash }), now);
      }
    }

    this.emit();

    this.timer = setTimeout(() => {
      this.startCountdown();
    }, 3200);
  }

  private executeCashout(bet: RocketPlayerBet, mult: number): void {
    bet.cashedOutAt = mult;
    bet.payout = roundTon(bet.amount * mult);
    if (!bet.isBot && bet.userId) {
      const user = adjustUserBalance(bet.userId, bet.payout, Math.round(bet.payout * 20), 0);
      db.prepare(
        `
        INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
        VALUES (?, 'rocket', ?, ?, ?, ?, ?, ?)
      `
      ).run(
        uuidv4(),
        bet.userId,
        bet.amount,
        bet.payout,
        mult,
        JSON.stringify({ roundId: this.roundId }),
        Date.now()
      );
      this.io.emit(`user:balance:${bet.userId}`, { balance: user.balance });
    }
  }

  public placeBet(userId: number, amount: number, autoCashout?: number): { bet: RocketPlayerBet; balance: number } {
    if (this.phase !== 'countdown') {
      throw new Error('Wait for the next round countdown to place a bet');
    }
    const cleanAmt = roundTon(amount);
    if (!Number.isFinite(cleanAmt) || cleanAmt < 0.05 || cleanAmt > 500) {
      throw new Error('Bet must be between 0.05 and 500 TON');
    }
    const existing = this.players.find((p) => p.userId === userId);
    if (existing) {
      throw new Error('You already placed a bet in this round');
    }

    const user = adjustUserBalance(userId, -cleanAmt, Math.round(cleanAmt * 15), 0);
    const bet: RocketPlayerBet = {
      id: uuidv4(),
      userId,
      username: user.username,
      avatarColor: '#7c3aed',
      amount: cleanAmt,
      autoCashout: autoCashout && autoCashout >= 1.05 ? roundTon(autoCashout) : null,
      cashedOutAt: null,
      payout: 0,
      isBot: false,
    };
    this.players.unshift(bet);
    this.emit();
    return { bet, balance: user.balance };
  }

  public cashout(userId: number): { payout: number; multiplier: number; balance: number } {
    if (this.phase !== 'flying') {
      throw new Error('Rocket is not currently flying');
    }
    const bet = this.players.find((p) => p.userId === userId);
    if (!bet) throw new Error('No active bet in this round');
    if (bet.cashedOutAt !== null) throw new Error('Already cashed out');

    const mult = this.multiplier;
    this.executeCashout(bet, mult);
    this.emit();
    const user = getUserById(userId)!;
    return { payout: bet.payout, multiplier: mult, balance: user.balance };
  }
}
