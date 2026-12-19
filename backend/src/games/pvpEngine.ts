import crypto from 'crypto';
import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getUserById, roundTon } from '../db/database.js';

export interface PvpParticipant {
  id: string;
  userId: number | null;
  username: string;
  avatarColor: string;
  amount: number;
  chance: number;
  giftNames: string[];
  isBot?: boolean;
}

export interface PvpState {
  roundId: number;
  phase: 'waiting' | 'countdown' | 'spinning' | 'result';
  countdown: number;
  totalPot: number;
  participants: PvpParticipant[];
  rouletteTape: Array<{ username: string; avatarColor: string; chance: number }>;
  winIndex: number;
  winner: {
    username: string;
    avatarColor: string;
    chance: number;
    payout: number;
    roundId: number;
  } | null;
  lastGame: { username: string; payout: number; chance: number };
  topOfDay: { username: string; payout: number; chance: number };
}

const COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ef4444', '#06b6d4', '#ec4899'];
const BOT_PLAYERS = ['vgetov', 'elasti', 'Arctic Viper 484', 'Misty Diamond', 'Quiet Camel', 'Raven_VIP', 'kyugsu', 'venobo3'];

export class PvpEngine {
  private io: Server;
  private roundId = 54901;
  private phase: 'waiting' | 'countdown' | 'spinning' | 'result' = 'countdown';
  private countdown = 15;
  private participants: PvpParticipant[] = [];
  private rouletteTape: Array<{ username: string; avatarColor: string; chance: number }> = [];
  private winIndex = 34;
  private winner: PvpState['winner'] = null;
  private lastGame = { username: 'Quiet Camel 206', payout: 50.1, chance: 89.7 };
  private topOfDay = { username: 'Misty Diamond', payout: 233.2, chance: 64.1 };
  private timer: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.startNewRound();
  }

  private recomputeChances(): number {
    const total = roundTon(this.participants.reduce((s, p) => s + p.amount, 0));
    for (const p of this.participants) {
      p.chance = total > 0 ? Math.round((p.amount / total) * 1000) / 10 : 0;
    }
    return total;
  }

  public getState(): PvpState {
    const totalPot = this.recomputeChances();
    return {
      roundId: this.roundId,
      phase: this.phase,
      countdown: this.countdown,
      totalPot,
      participants: this.participants,
      rouletteTape: this.rouletteTape,
      winIndex: this.winIndex,
      winner: this.winner,
      lastGame: this.lastGame,
      topOfDay: this.topOfDay,
    };
  }

  private emit(): void {
    this.io.emit('pvp:state', this.getState());
  }

  private startNewRound(): void {
    this.roundId++;
    this.phase = 'countdown';
    this.countdown = 15;
    this.participants = [];
    this.rouletteTape = [];
    this.winner = null;

    // Seed 2 initial bot entries so the wheel is alive
    const shuffled = [...BOT_PLAYERS].sort(() => Math.random() - 0.5);
    this.addBotEntry(shuffled[0], [0.5, 1.0, 1.5, 2.2][Math.floor(Math.random() * 4)]);
    this.addBotEntry(shuffled[1], [0.8, 1.2, 2.5, 3.8][Math.floor(Math.random() * 4)]);
    this.emit();

    let botIndex = 2;
    this.timer = setInterval(() => {
      this.countdown--;
      // Occasionally add another bot participant during countdown
      if ((this.countdown === 11 || this.countdown === 6) && botIndex < shuffled.length && this.participants.length < 6) {
        this.addBotEntry(shuffled[botIndex++], [0.3, 1.0, 2.0, 3.5][Math.floor(Math.random() * 4)]);
      }

      if (this.countdown <= 0) {
        if (this.timer) clearInterval(this.timer);
        this.spinWinner();
      } else {
        this.emit();
      }
    }, 1000);
  }

  private addBotEntry(name: string, amount: number): void {
    this.participants.push({
      id: uuidv4(),
      userId: null,
      username: name,
      avatarColor: COLORS[this.participants.length % COLORS.length],
      amount: roundTon(amount),
      chance: 0,
      giftNames: [],
      isBot: true,
    });
  }

  private spinWinner(): void {
    this.phase = 'spinning';
    const totalPot = this.recomputeChances();
    const roll = (crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff) * totalPot;
    let acc = 0;
    let picked = this.participants[0];
    for (const p of this.participants) {
      acc += p.amount;
      if (roll <= acc) {
        picked = p;
        break;
      }
    }

    // Build 45-slot roulette tape proportional to chances, locking winner at index 34
    const tape: Array<{ username: string; avatarColor: string; chance: number }> = [];
    for (let i = 0; i < 45; i++) {
      if (i === this.winIndex) {
        tape.push({ username: picked.username, avatarColor: picked.avatarColor, chance: picked.chance });
      } else {
        const r = Math.random() * totalPot;
        let a = 0;
        let slot = this.participants[0];
        for (const p of this.participants) {
          a += p.amount;
          if (r <= a) {
            slot = p;
            break;
          }
        }
        tape.push({ username: slot.username, avatarColor: slot.avatarColor, chance: slot.chance });
      }
    }
    this.rouletteTape = tape;
    this.emit();

    setTimeout(() => {
      const payout = roundTon(totalPot * 0.95);
      this.phase = 'result';
      this.winner = {
        username: picked.username,
        avatarColor: picked.avatarColor,
        chance: picked.chance,
        payout,
        roundId: this.roundId,
      };
      this.lastGame = { username: picked.username, payout, chance: picked.chance };
      if (payout > this.topOfDay.payout) {
        this.topOfDay = { username: picked.username, payout, chance: picked.chance };
      }

      if (!picked.isBot && picked.userId) {
        const user = adjustUserBalance(picked.userId, payout, Math.round(payout * 40), Math.round(payout * 120));
        this.io.emit(`user:balance:${picked.userId}`, { balance: user.balance });
      }

      const now = Date.now();
      for (const p of this.participants) {
        if (!p.isBot && p.userId) {
          const won = p.userId === picked.userId ? payout : 0;
          db.prepare(
            `
            INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
            VALUES (?, 'pvp', ?, ?, ?, ?, ?, ?)
          `
          ).run(
            uuidv4(),
            p.userId,
            p.amount,
            won,
            p.amount > 0 ? roundTon(won / p.amount) : 0,
            JSON.stringify({ roundId: this.roundId, winner: picked.username }),
            now
          );
        }
      }

      this.emit();

      this.timer = setTimeout(() => {
        this.startNewRound();
      }, 4200);
    }, 4800);
  }

  public joinBattle(userId: number, amount: number, inventoryIds: string[] = []): { balance: number } {
    if (this.phase !== 'countdown' && this.phase !== 'waiting') {
      throw new Error('Round is already spinning — join the next battle');
    }

    let stake = roundTon(Math.max(0, amount));
    const giftNames: string[] = [];

    const tx = db.transaction(() => {
      if (inventoryIds.length > 0) {
        for (const invId of inventoryIds) {
          const row = db
            .prepare(
              `
              SELECT ui.id, g.name, g.price
              FROM user_inventory ui
              JOIN gifts g ON g.id = ui.gift_id
              WHERE ui.id = ? AND ui.user_id = ? AND ui.status = 'available'
            `
            )
            .get(invId, userId) as { id: string; name: string; price: number } | undefined;
          if (!row) throw new Error('Selected gift is no longer available');
          db.prepare("UPDATE user_inventory SET status = 'in_game' WHERE id = ?").run(row.id);
          stake = roundTon(stake + row.price);
          giftNames.push(row.name);
        }
      }
      if (stake < 0.05) throw new Error('Minimum PvP entry is 0.05 TON');

      if (amount > 0) {
        adjustUserBalance(userId, -roundTon(amount), Math.round(stake * 25), Math.round(stake * 60));
      } else {
        adjustUserBalance(userId, 0, Math.round(stake * 25), Math.round(stake * 60));
      }
      return getUserById(userId)!;
    });

    const user = tx();
    const existing = this.participants.find((p) => p.userId === userId);
    if (existing) {
      existing.amount = roundTon(existing.amount + stake);
      existing.giftNames.push(...giftNames);
    } else {
      this.participants.push({
        id: uuidv4(),
        userId,
        username: user.username,
        avatarColor: COLORS[this.participants.length % COLORS.length],
        amount: stake,
        chance: 0,
        giftNames,
        isBot: false,
      });
    }

    this.emit();
    return { balance: user.balance };
  }
}
