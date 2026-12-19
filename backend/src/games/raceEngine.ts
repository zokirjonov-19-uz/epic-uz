import crypto from 'crypto';
import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getUserById, roundTon } from '../db/database.js';

export interface RacerDef {
  id: string;
  name: string;
  odds: number;
  iconKey: string;
  color: string;
  weight: number;
}

export const RACERS: RacerDef[] = [
  { id: 'plush_pepe', name: 'Plush Pepe', odds: 5, iconKey: 'pepe', color: '#22c55e', weight: 19 },
  { id: 'resistance_dog', name: 'Resistance Dog', odds: 5, iconKey: 'resistance_dog', color: '#3b82f6', weight: 19 },
  { id: 'scared_cat', name: 'Scared Cat', odds: 15, iconKey: 'scared_cat', color: '#a855f7', weight: 6.2 },
  { id: 'astral_shard', name: 'Astral Shard', odds: 8, iconKey: 'astral_shard', color: '#06b6d4', weight: 11.8 },
  { id: 'jolly_chimp', name: 'Jolly Chimp', odds: 4, iconKey: 'chimp', color: '#f97316', weight: 23.5 },
  { id: 'low_rider', name: 'Low Rider', odds: 2, iconKey: 'low_rider', color: '#eab308', weight: 46 },
];

export interface RaceBet {
  id: string;
  userId: number | null;
  username: string;
  racerId: string;
  amount: number;
  payout: number;
  isBot?: boolean;
}

export interface RaceState {
  roundId: number;
  phase: 'betting' | 'racing' | 'finished';
  countdown: number;
  racers: Array<RacerDef & { progress: number; totalBet: number; betCount: number }>;
  totalPot: number;
  winnerId: string | null;
  winners: RaceBet[];
}

const BOT_NAMES = ['Ornate Lemur 972', 'sargis', 'Tka4enko', 'nolan', 'elasti', 'kyugsu', 'Raven_VIP'];

export class RaceEngine {
  private io: Server;
  private roundId = 8851;
  private phase: 'betting' | 'racing' | 'finished' = 'betting';
  private countdown = 12;
  private progress: Record<string, number> = {};
  private bets: RaceBet[] = [];
  private winnerId: string | null = null;
  private winners: RaceBet[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.startBetting();
  }

  public getState(): RaceState {
    const racers = RACERS.map((r) => {
      const rBets = this.bets.filter((b) => b.racerId === r.id);
      return {
        ...r,
        progress: Math.round((this.progress[r.id] || 0) * 10) / 10,
        totalBet: roundTon(rBets.reduce((s, b) => s + b.amount, 0)),
        betCount: rBets.length,
      };
    });
    return {
      roundId: this.roundId,
      phase: this.phase,
      countdown: this.countdown,
      racers,
      totalPot: roundTon(this.bets.reduce((s, b) => s + b.amount, 0)),
      winnerId: this.winnerId,
      winners: this.winners.slice(0, 10),
    };
  }

  private emit(): void {
    this.io.emit('race:state', this.getState());
  }

  private startBetting(): void {
    this.roundId++;
    this.phase = 'betting';
    this.countdown = 12;
    this.winnerId = null;
    this.winners = [];
    this.bets = [];
    for (const r of RACERS) this.progress[r.id] = 0;

    // Seed ambient bets
    for (let i = 0; i < 6; i++) {
      const racer = RACERS[Math.floor(Math.random() * RACERS.length)];
      this.bets.push({
        id: uuidv4(),
        userId: null,
        username: BOT_NAMES[i % BOT_NAMES.length],
        racerId: racer.id,
        amount: roundTon([0.3, 0.5, 1.0, 1.5, 2.3][Math.floor(Math.random() * 5)]),
        payout: 0,
        isBot: true,
      });
    }
    this.emit();

    this.timer = setInterval(() => {
      this.countdown--;
      if (this.countdown <= 0) {
        if (this.timer) clearInterval(this.timer);
        this.startRace();
      } else {
        this.emit();
      }
    }, 1000);
  }

  private startRace(): void {
    this.phase = 'racing';
    // Provably pick winner according to odds weights
    const totalW = RACERS.reduce((s, r) => s + r.weight, 0);
    let roll = (crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff) * totalW;
    let chosen = RACERS[RACERS.length - 1];
    for (const r of RACERS) {
      roll -= r.weight;
      if (roll <= 0) {
        chosen = r;
        break;
      }
    }

    const targetSteps = 42;
    let step = 0;
    this.timer = setInterval(() => {
      step++;
      for (const r of RACERS) {
        const isWinner = r.id === chosen.id;
        // Keep race super close until photo finish!
        const baseSpeed = isWinner ? 2.45 : 2.15 + (Math.random() - 0.5) * 0.85;
        const boost = step > 30 && isWinner ? 0.55 : (Math.random() - 0.35) * 1.1;
        this.progress[r.id] = Math.min(isWinner ? 100 : 96.5, (this.progress[r.id] || 0) + Math.max(0.6, baseSpeed + boost));
      }

      if (step >= targetSteps || this.progress[chosen.id] >= 100) {
        this.progress[chosen.id] = 100;
        if (this.timer) clearInterval(this.timer);
        this.finishRace(chosen);
        return;
      }
      this.emit();
    }, 160);
  }

  private finishRace(winner: RacerDef): void {
    this.phase = 'finished';
    this.winnerId = winner.id;
    const now = Date.now();
    const winningBets: RaceBet[] = [];

    for (const b of this.bets) {
      if (b.racerId === winner.id) {
        b.payout = roundTon(b.amount * winner.odds);
        winningBets.push(b);
        if (!b.isBot && b.userId) {
          const user = adjustUserBalance(b.userId, b.payout, Math.round(b.payout * 20), 0);
          this.io.emit(`user:balance:${b.userId}`, { balance: user.balance });
          db.prepare(
            `
            INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
            VALUES (?, 'race', ?, ?, ?, ?, ?, ?)
          `
          ).run(
            uuidv4(),
            b.userId,
            b.amount,
            b.payout,
            winner.odds,
            JSON.stringify({ roundId: this.roundId, racerId: b.racerId, winnerId: winner.id }),
            now
          );
        }
      } else if (!b.isBot && b.userId) {
        db.prepare(
          `
          INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
          VALUES (?, 'race', ?, ?, 0, 0, ?, ?)
        `
        ).run(
          uuidv4(),
          b.userId,
          b.amount,
          JSON.stringify({ roundId: this.roundId, racerId: b.racerId, winnerId: winner.id }),
          now
        );
      }
    }

    this.winners = winningBets.sort((a, b) => b.payout - a.payout);
    this.emit();

    this.timer = setTimeout(() => {
      this.startBetting();
    }, 4500);
  }

  public placeBet(userId: number, racerId: string, amount: number): { balance: number } {
    if (this.phase !== 'betting') {
      throw new Error('Race in progress — bet on the next race');
    }
    const racer = RACERS.find((r) => r.id === racerId);
    if (!racer) throw new Error('Invalid racer');
    const cleanAmt = roundTon(amount);
    if (!Number.isFinite(cleanAmt) || cleanAmt < 0.05 || cleanAmt > 250) {
      throw new Error('Bet must be between 0.05 and 250 TON');
    }

    const user = adjustUserBalance(userId, -cleanAmt, Math.round(cleanAmt * 15), 0);
    this.bets.push({
      id: uuidv4(),
      userId,
      username: user.username,
      racerId,
      amount: cleanAmt,
      payout: 0,
      isBot: false,
    });
    this.emit();
    return { balance: user.balance };
  }
}
