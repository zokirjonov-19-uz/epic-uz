import crypto from 'crypto';
import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getUserById, roundTon } from '../db/database.js';

export type TeamSide = 'ice' | 'fire';

export interface TvtPlayer {
  id: string;
  userId: number | null;
  username: string;
  team: TeamSide;
  amount: number;
  teamSharePct: number;
  profit: number;
  isBot?: boolean;
}

export interface TvtState {
  roundId: number;
  phase: 'countdown' | 'battling' | 'result';
  countdown: number;
  iceTotal: number;
  fireTotal: number;
  iceChance: number;
  fireChance: number;
  players: TvtPlayer[];
  winningTeam: TeamSide | null;
  payouts: TvtPlayer[];
}

const BOT_NAMES = ['WorldBoss', 'Flix', 'B.B.O.G', 'Jazzy Owl', 'Bvzhshbb', 'elasti', 'vini080', 'Quartic Otter', 'bovkz', 'UA_A_V_T_O'];

export class TvtEngine {
  private io: Server;
  private roundId = 13630;
  private phase: 'countdown' | 'battling' | 'result' = 'countdown';
  private countdown = 15;
  private players: TvtPlayer[] = [];
  private winningTeam: TeamSide | null = null;
  private payouts: TvtPlayer[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.startNewRound();
  }

  private calcTotals() {
    const iceTotal = roundTon(this.players.filter((p) => p.team === 'ice').reduce((s, p) => s + p.amount, 0));
    const fireTotal = roundTon(this.players.filter((p) => p.team === 'fire').reduce((s, p) => s + p.amount, 0));
    const sum = iceTotal + fireTotal;
    const iceChance = sum > 0 ? Math.round((iceTotal / sum) * 100) : 50;
    const fireChance = sum > 0 ? 100 - iceChance : 50;

    for (const p of this.players) {
      const teamSum = p.team === 'ice' ? iceTotal : fireTotal;
      p.teamSharePct = teamSum > 0 ? Math.round((p.amount / teamSum) * 1000) / 10 : 0;
    }

    return { iceTotal, fireTotal, iceChance, fireChance };
  }

  public getState(): TvtState {
    const { iceTotal, fireTotal, iceChance, fireChance } = this.calcTotals();
    return {
      roundId: this.roundId,
      phase: this.phase,
      countdown: this.countdown,
      iceTotal,
      fireTotal,
      iceChance,
      fireChance,
      players: [...this.players].sort((a, b) => b.amount - a.amount),
      winningTeam: this.winningTeam,
      payouts: this.payouts,
    };
  }

  private emit(): void {
    this.io.emit('tvt:state', this.getState());
  }

  private addBot(name: string, team: TeamSide, amount: number): void {
    this.players.push({
      id: uuidv4(),
      userId: null,
      username: name,
      team,
      amount: roundTon(amount),
      teamSharePct: 0,
      profit: 0,
      isBot: true,
    });
  }

  private startNewRound(): void {
    this.roundId++;
    this.phase = 'countdown';
    this.countdown = 15;
    this.players = [];
    this.winningTeam = null;
    this.payouts = [];

    const shuffled = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    this.addBot(shuffled[0], 'ice', [1.5, 4.0, 12.0, 29.0][Math.floor(Math.random() * 4)]);
    this.addBot(shuffled[1], 'fire', [2.0, 5.5, 15.0, 26.0][Math.floor(Math.random() * 4)]);
    this.emit();

    let botIdx = 2;
    this.timer = setInterval(() => {
      this.countdown--;
      if ((this.countdown === 12 || this.countdown === 8 || this.countdown === 4) && botIdx < shuffled.length) {
        const side: TeamSide = Math.random() < 0.5 ? 'ice' : 'fire';
        this.addBot(shuffled[botIdx++], side, [0.8, 2.1, 4.5, 11.0, 22.0][Math.floor(Math.random() * 5)]);
      }

      if (this.countdown <= 0) {
        if (this.timer) clearInterval(this.timer);
        this.startBattle();
      } else {
        this.emit();
      }
    }, 1000);
  }

  private startBattle(): void {
    this.phase = 'battling';
    const { iceTotal, fireTotal } = this.calcTotals();
    const total = iceTotal + fireTotal;
    const roll = (crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff) * Math.max(0.01, total);
    const winner: TeamSide = roll <= iceTotal ? 'ice' : 'fire';
    this.winningTeam = winner;
    this.emit();

    setTimeout(() => {
      this.phase = 'result';
      const loserPot = winner === 'ice' ? fireTotal : iceTotal;
      const winnerPot = winner === 'ice' ? iceTotal : fireTotal;
      const distributable = roundTon(loserPot * 0.95);
      const now = Date.now();

      const winners = this.players.filter((p) => p.team === winner);
      for (const p of winners) {
        const share = winnerPot > 0 ? p.amount / winnerPot : 0;
        const profit = roundTon(distributable * share);
        const totalReturn = roundTon(p.amount + profit);
        p.profit = profit;

        if (!p.isBot && p.userId) {
          const user = adjustUserBalance(p.userId, totalReturn, Math.round(totalReturn * 25), Math.round(totalReturn * 90));
          this.io.emit(`user:balance:${p.userId}`, { balance: user.balance });
          db.prepare(
            `
            INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
            VALUES (?, 'tvt', ?, ?, ?, ?, ?, ?)
          `
          ).run(
            uuidv4(),
            p.userId,
            p.amount,
            totalReturn,
            p.amount > 0 ? roundTon(totalReturn / p.amount) : 1,
            JSON.stringify({ roundId: this.roundId, team: p.team, winningTeam: winner }),
            now
          );
        }
      }

      // Record losing real players
      for (const p of this.players.filter((pl) => pl.team !== winner && !pl.isBot && pl.userId)) {
        db.prepare(
          `
          INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
          VALUES (?, 'tvt', ?, ?, 0, 0, ?, ?)
        `
        ).run(
          uuidv4(),
          p.userId,
          p.amount,
          JSON.stringify({ roundId: this.roundId, team: p.team, winningTeam: winner }),
          now
        );
      }

      this.payouts = winners.sort((a, b) => b.profit - a.profit);
      this.emit();

      this.timer = setTimeout(() => {
        this.startNewRound();
      }, 4500);
    }, 3600);
  }

  public joinTeam(userId: number, team: TeamSide, amount: number, inventoryIds: string[] = []): { balance: number } {
    if (this.phase !== 'countdown') {
      throw new Error('Battle in progress — wait for next round');
    }

    let stake = roundTon(Math.max(0, amount));
    const tx = db.transaction(() => {
      if (inventoryIds.length > 0) {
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
          if (!row) throw new Error('Gift not available');
          db.prepare("UPDATE user_inventory SET status = 'in_game' WHERE id = ?").run(row.id);
          stake = roundTon(stake + row.price);
        }
      }
      if (stake < 0.05) throw new Error('Minimum stake is 0.05 TON');
      if (amount > 0) {
        adjustUserBalance(userId, -roundTon(amount), Math.round(stake * 20), Math.round(stake * 50));
      } else {
        adjustUserBalance(userId, 0, Math.round(stake * 20), Math.round(stake * 50));
      }
      return getUserById(userId)!;
    });

    const user = tx();
    const existing = this.players.find((p) => p.userId === userId && p.team === team);
    if (existing) {
      existing.amount = roundTon(existing.amount + stake);
    } else {
      this.players.push({
        id: uuidv4(),
        userId,
        username: user.username,
        team,
        amount: stake,
        teamSharePct: 0,
        profit: 0,
        isBot: false,
      });
    }
    this.emit();
    return { balance: user.balance };
  }
}
