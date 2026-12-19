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

export interface RocketModelInfo {
  id: string;
  name: string;
  imageUrl: string;
  glow: string;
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
  rocketModel: RocketModelInfo;
}

const AVATAR_COLORS = ['#22c55e', '#3b82f6', '#a855f7', '#f59e0b', '#ec4899', '#06b6d4', '#ef4444'];

/** Real official Telegram Stellar Rocket collectible models cycled every round */
const STELLAR_ROCKET_MODELS: RocketModelInfo[] = [
  { id: 'telegram', name: 'Telegram', imageUrl: '/gifts/rockets/rocket_telegram.webp', glow: '#38bdf8' },
  { id: 'jet_bike', name: 'Jet Bike', imageUrl: '/gifts/rockets/rocket_jet_bike.webp', glow: '#f59e0b' },
  { id: 'lava_lamp', name: 'Lava Lamp', imageUrl: '/gifts/rockets/rocket_lava_lamp.webp', glow: '#f43f5e' },
  { id: 'mission_uranus', name: 'Mission Uranus', imageUrl: '/gifts/rockets/rocket_mission_uranus.webp', glow: '#a855f7' },
  { id: 'fishing_cat', name: 'Fishing Cat', imageUrl: '/gifts/rockets/rocket_fishing_cat.webp', glow: '#22c55e' },
  { id: 'baby_carrot', name: 'Baby Carrot', imageUrl: '/gifts/rockets/rocket_baby_carrot.webp', glow: '#fb923c' },
  { id: 'malfunction', name: 'Malfunction', imageUrl: '/gifts/rockets/rocket_malfunction.webp', glow: '#ef4444' },
  { id: 'cardboard', name: 'Cardboard', imageUrl: '/gifts/rockets/rocket_cardboard.webp', glow: '#eab308' },
  { id: 'classic', name: 'Stellar Rocket', imageUrl: '/gifts/rocket.webp', glow: '#60a5fa' },
];

function generateCrashPoint(): number {
  const r = crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff;
  if (r < 0.04) return 1.0;
  const raw = Math.max(1.01, 0.97 / (1 - r));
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
  private rocketModel: RocketModelInfo = STELLAR_ROCKET_MODELS[0];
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
      rocketModel: this.rocketModel,
    };
  }

  private emit(): void {
    this.io.emit('rocket:state', this.getState());
  }

  private startCountdown(): void {
    this.roundId++;
    this.phase = 'countdown';
    this.countdown = 5;
    this.multiplier = 1.0;
    this.targetCrash = generateCrashPoint();
    const skins: Array<'green' | 'gold' | 'red'> = ['green', 'gold', 'red'];
    this.rocketSkin = skins[this.roundId % skins.length];
    this.rocketModel = STELLAR_ROCKET_MODELS[this.roundId % STELLAR_ROCKET_MODELS.length];
    // No fake bots — only real user bets
    this.players = [];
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

    const now = Date.now();
    for (const p of this.players) {
      if (!p.isBot && p.userId && p.cashedOutAt === null) {
        db.prepare(
          `
          INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
          VALUES (?, 'rocket', ?, ?, 0, 0, ?, ?)
        `
        ).run(
          uuidv4(),
          p.userId,
          p.amount,
          JSON.stringify({ roundId: this.roundId, crashPoint: this.targetCrash, model: this.rocketModel.name }),
          now
        );
      }
    }

    this.emit();

    this.timer = setTimeout(() => {
      this.startCountdown();
    }, 3200);
  }

  public placeBet(userId: number, amount: number, autoCashout?: number): { bet: RocketPlayerBet; balance: number } {
    if (this.phase !== 'countdown') {
      throw new Error('Wait for the next Rocket round to place a bet');
    }
    const cleanAmt = roundTon(amount);
    if (cleanAmt < 0.05) throw new Error('Minimum bet is 0.05 TON');
    if (this.players.some((p) => p.userId === userId)) {
      throw new Error('You already placed a bet on this flight');
    }

    const user = adjustUserBalance(userId, -cleanAmt, Math.round(cleanAmt * 25), 0);
    const bet: RocketPlayerBet = {
      id: uuidv4(),
      userId,
      username: user.username,
      avatarColor: AVATAR_COLORS[userId % AVATAR_COLORS.length],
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

  private executeCashout(bet: RocketPlayerBet, mult: number): number {
    const payout = roundTon(bet.amount * mult);
    bet.cashedOutAt = mult;
    bet.payout = payout;

    if (!bet.isBot && bet.userId) {
      const updated = adjustUserBalance(bet.userId, payout, Math.round(payout * 20), 0);
      db.prepare(
        `
        INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
        VALUES (?, 'rocket', ?, ?, ?, ?, ?, ?)
      `
      ).run(
        uuidv4(),
        bet.userId,
        bet.amount,
        payout,
        mult,
        JSON.stringify({ roundId: this.roundId, cashedOutAt: mult, model: this.rocketModel.name }),
        Date.now()
      );
      this.io.emit(`user:balance:${bet.userId}`, { balance: updated.balance });
      return updated.balance;
    }
    return 0;
  }

  public cashout(userId: number): { multiplier: number; payout: number; balance: number } {
    if (this.phase !== 'flying') {
      throw new Error('Rocket is not currently flying');
    }
    const bet = this.players.find((p) => p.userId === userId);
    if (!bet) throw new Error('No active bet in this round');
    if (bet.cashedOutAt !== null) throw new Error('Already cashed out');

    const mult = this.multiplier;
    const balance = this.executeCashout(bet, mult);
    this.emit();
    return { multiplier: mult, payout: bet.payout, balance };
  }
}
