import crypto from 'crypto';
import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getSetting, getUserById, roundTon, type GiftRow } from '../db/database.js';

export type TeamSide = 'ice' | 'fire';

export interface TvtPlayer {
  id: string;
  userId: number | null;
  username: string;
  team: TeamSide;
  amount: number;
  teamSharePct: number;
  profit: number;
  giftName?: string;
  giftIconKey?: string;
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
  stoneLandingPct: number | null;
  payouts: TvtPlayer[];
}

export class TvtEngine {
  private io: Server;
  private roundId = 13630;
  private phase: 'countdown' | 'battling' | 'result' = 'countdown';
  private countdown = 15;
  private players: TvtPlayer[] = [];
  private winningTeam: TeamSide | null = null;
  private stoneLandingPct: number | null = null;
  private payouts: TvtPlayer[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.startNewRound();
  }

  private getBotConfig() {
    const enabled = getSetting('tvt_bot_enabled', 'true') !== 'false';
    const rawMin = parseFloat(getSetting('tvt_bot_min', '0.5'));
    const rawMax = parseFloat(getSetting('tvt_bot_max', '15'));
    const min = Number.isFinite(rawMin) && rawMin >= 0.05 ? rawMin : 0.5;
    const max = Number.isFinite(rawMax) && rawMax >= min ? rawMax : Math.max(min, 15);
    return { enabled, min, max };
  }

  private pickBotStake(min: number, max: number): { amount: number; giftName?: string; giftIconKey?: string } {
    // 50% chance to stake a real Telegram Gift whose live price is within [min, max]
    if (Math.random() < 0.5) {
      const gifts = db
        .prepare('SELECT * FROM gifts WHERE is_balance_reward = 0 AND price >= ? AND price <= ?')
        .all(min, max) as GiftRow[];
      if (gifts.length > 0) {
        const picked = gifts[Math.floor(Math.random() * gifts.length)];
        return {
          amount: roundTon(picked.price),
          giftName: picked.name,
          giftIconKey: picked.icon_key,
        };
      }
    }
    const raw = min + Math.random() * Math.max(0.01, max - min);
    return { amount: Math.max(0.05, Math.round(raw * 100) / 100) };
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
      stoneLandingPct: this.stoneLandingPct,
      payouts: this.payouts,
    };
  }

  private emit(): void {
    this.io.emit('tvt:state', this.getState());
  }

  private addTeamBot(team: TeamSide, min: number, max: number): void {
    const stake = this.pickBotStake(min, max);
    this.players.push({
      id: uuidv4(),
      userId: null,
      username: team === 'ice' ? 'Ice Bot' : 'Fire Bot',
      team,
      amount: roundTon(stake.amount),
      teamSharePct: 0,
      profit: 0,
      giftName: stake.giftName,
      giftIconKey: stake.giftIconKey,
      isBot: true,
    });
  }

  private startNewRound(): void {
    this.roundId++;
    this.phase = 'countdown';
    this.countdown = 15;
    this.players = [];
    this.winningTeam = null;
    this.stoneLandingPct = null;
    this.payouts = [];

    const botCfg = this.getBotConfig();
    if (botCfg.enabled) {
      this.addTeamBot('ice', botCfg.min, botCfg.max);
      this.addTeamBot('fire', botCfg.min, botCfg.max);
    }
    this.emit();

    this.timer = setInterval(() => {
      this.countdown--;

      if (this.countdown <= 0) {
        if (this.timer) clearInterval(this.timer);
        if (this.players.length === 0) {
          this.startNewRound();
          return;
        }
        this.startBattle();
      } else {
        this.emit();
      }
    }, 1000);
  }

  private startBattle(): void {
    this.phase = 'battling';
    const { iceTotal, fireTotal, iceChance } = this.calcTotals();
    const total = iceTotal + fireTotal;
    const roll = (crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff) * Math.max(0.01, total);
    const winner: TeamSide = roll <= iceTotal ? 'ice' : 'fire';
    this.winningTeam = winner;

    // Stone toss landing coordinate matches visual Ice/Fire seam boundary cleanly
    const seam = Math.max(14, Math.min(86, iceChance));
    if (winner === 'ice') {
      const low = 10;
      const high = Math.max(low + 2, seam - 6);
      this.stoneLandingPct = Math.round((low + Math.random() * (high - low)) * 10) / 10;
    } else {
      const low = Math.min(88, seam + 6);
      const high = 90;
      this.stoneLandingPct = Math.round((low + Math.random() * Math.max(2, high - low)) * 10) / 10;
    }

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
    }, 3900);
  }

  public joinTeam(userId: number, team: TeamSide, amount: number, inventoryIds: string[] = []): { balance: number } {
    if (this.phase !== 'countdown') {
      throw new Error('Battle in progress — wait for next round');
    }

    let stake = roundTon(Math.max(0, amount));
    let firstGiftName: string | undefined;
    let firstGiftIconKey: string | undefined;

    const tx = db.transaction(() => {
      if (inventoryIds.length > 0) {
        for (const invId of inventoryIds) {
          const row = db
            .prepare(
              `
              SELECT ui.id, g.name, g.price, g.icon_key
              FROM user_inventory ui
              JOIN gifts g ON g.id = ui.gift_id
              WHERE ui.id = ? AND ui.user_id = ? AND ui.status = 'available'
            `
            )
            .get(invId, userId) as { id: string; name: string; price: number; icon_key: string } | undefined;
          if (!row) throw new Error('Gift not available');
          db.prepare("UPDATE user_inventory SET status = 'in_game' WHERE id = ?").run(row.id);
          stake = roundTon(stake + row.price);
          if (!firstGiftName) {
            firstGiftName = row.name;
            firstGiftIconKey = row.icon_key;
          }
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
      if (firstGiftName && !existing.giftName) {
        existing.giftName = firstGiftName;
        existing.giftIconKey = firstGiftIconKey;
      }
    } else {
      this.players.push({
        id: uuidv4(),
        userId,
        username: user.username,
        team,
        amount: stake,
        teamSharePct: 0,
        profit: 0,
        giftName: firstGiftName,
        giftIconKey: firstGiftIconKey,
        isBot: false,
      });
    }
    this.emit();
    return { balance: user.balance };
  }
}
