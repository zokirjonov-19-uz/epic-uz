import crypto from 'crypto';
import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { db, adjustUserBalance, getSetting, getUserById, roundTon, setSetting, type GiftRow } from '../db/database.js';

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
  giftIcons: string[];
  isBot?: boolean;
}

export interface TvtJoinBanner {
  username: string;
  team: TeamSide;
  amount: number;
  isBot: boolean;
  isGift: boolean;
}

export interface TvtState {
  roundId: number;
  phase: 'countdown' | 'battling' | 'result';
  countdown: number;
  nextRoundIn: number;
  commissionPct: number;
  iceTotal: number;
  fireTotal: number;
  iceChance: number;
  fireChance: number;
  players: TvtPlayer[];
  winningTeam: TeamSide | null;
  stoneLandingPct: number | null;
  lastJoinBanner: TvtJoinBanner | null;
  payouts: TvtPlayer[];
}

export class TvtEngine {
  private io: Server;
  private roundId = 121220;
  private phase: 'countdown' | 'battling' | 'result' = 'countdown';
  private countdown = 15;
  private nextRoundIn = 0;
  private players: TvtPlayer[] = [];
  private winningTeam: TeamSide | null = null;
  private stoneLandingPct: number | null = null;
  private lastJoinBanner: TvtJoinBanner | null = null;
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
    const rawComm = parseFloat(getSetting('tvt_commission_pct', '5'));
    const min = Number.isFinite(rawMin) && rawMin >= 0.05 ? rawMin : 0.5;
    const max = Number.isFinite(rawMax) && rawMax >= min ? rawMax : Math.max(min, 15);
    const commissionPct = Number.isFinite(rawComm) ? Math.max(0, Math.min(25, rawComm)) : 5;
    return { enabled, min, max, commissionPct };
  }

  private pickBotStake(min: number, max: number): { amount: number; giftName?: string; giftIconKey?: string; giftIcons: string[] } {
    // 50% chance to stake 1-3 real Telegram Gifts within [min, max]
    if (Math.random() < 0.5) {
      const gifts = db
        .prepare("SELECT * FROM gifts WHERE is_balance_reward = 0 AND id NOT LIKE 'themed_%' AND id NOT LIKE 'tierbal_%' AND price >= ? AND price <= ?")
        .all(min, max) as GiftRow[];
      if (gifts.length > 0) {
        const picked: GiftRow[] = [];
        let total = 0;
        const targetCount = 1 + Math.floor(Math.random() * Math.min(3, gifts.length));
        for (let i = 0; i < targetCount; i++) {
          const g = gifts[Math.floor(Math.random() * gifts.length)];
          if (picked.length === 0 || total + g.price <= max) {
            picked.push(g);
            total += g.price;
          }
        }
        return {
          amount: roundTon(total),
          giftName: picked[0].name,
          giftIconKey: picked[0].icon_key,
          giftIcons: picked.map((g) => g.icon_key),
        };
      }
    }
    const raw = min + Math.random() * Math.max(0.01, max - min);
    return { amount: Math.max(0.05, Math.round(raw * 100) / 100), giftIcons: [] };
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
    const { commissionPct } = this.getBotConfig();
    return {
      roundId: this.roundId,
      phase: this.phase,
      countdown: this.countdown,
      nextRoundIn: this.nextRoundIn,
      commissionPct,
      iceTotal,
      fireTotal,
      iceChance,
      fireChance,
      players: [...this.players].sort((a, b) => b.amount - a.amount),
      winningTeam: this.winningTeam,
      stoneLandingPct: this.stoneLandingPct,
      lastJoinBanner: this.lastJoinBanner,
      payouts: this.payouts,
    };
  }

  private emit(): void {
    this.io.emit('tvt:state', this.getState());
  }

  private addTeamBot(team: TeamSide, min: number, max: number): void {
    const stake = this.pickBotStake(min, max);
    const name = team === 'ice' ? 'Ice' : 'Fire';
    this.players.push({
      id: uuidv4(),
      userId: null,
      username: name,
      team,
      amount: roundTon(stake.amount),
      teamSharePct: 0,
      profit: 0,
      giftName: stake.giftName,
      giftIconKey: stake.giftIconKey,
      giftIcons: stake.giftIcons,
      isBot: true,
    });
    this.lastJoinBanner = {
      username: name,
      team,
      amount: roundTon(stake.amount),
      isBot: true,
      isGift: stake.giftIcons.length > 0,
    };
  }

  private startNewRound(): void {
    this.roundId++;
    this.phase = 'countdown';
    this.countdown = 15;
    this.nextRoundIn = 0;
    this.players = [];
    this.winningTeam = null;
    this.stoneLandingPct = null;
    this.lastJoinBanner = null;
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
    const { commissionPct } = this.getBotConfig();
    const total = iceTotal + fireTotal;
    const roll = (crypto.randomBytes(4).readUInt32BE(0) / 0xffffffff) * Math.max(0.01, total);
    const winner: TeamSide = roll <= iceTotal ? 'ice' : 'fire';
    this.winningTeam = winner;

    // White orb landing position strictly inside the winning side relative to visual seam
    const seam = Math.max(14, Math.min(86, iceChance));
    if (winner === 'ice') {
      const low = 12;
      const high = Math.max(low + 2, seam - 7);
      this.stoneLandingPct = Math.round((low + Math.random() * (high - low)) * 10) / 10;
    } else {
      const low = Math.min(86, seam + 7);
      const high = 88;
      this.stoneLandingPct = Math.round((low + Math.random() * Math.max(2, high - low)) * 10) / 10;
    }

    this.emit();

    setTimeout(() => {
      this.phase = 'result';
      this.nextRoundIn = 5;
      const loserPot = winner === 'ice' ? fireTotal : iceTotal;
      const winnerPot = winner === 'ice' ? iceTotal : fireTotal;

      // Exact configurable commission % credited to Bot Balance, remainder split strictly by team share %
      const commissionAmount = roundTon(loserPot * (commissionPct / 100));
      const distributableProfit = roundTon(Math.max(0, loserPot - commissionAmount));
      const now = Date.now();

      const hasRealPlayers = this.players.some((p) => !p.isBot && p.userId);
      if (hasRealPlayers && commissionAmount > 0) {
        const curBotBal = parseFloat(getSetting('bot_commission_balance', '0')) || 0;
        setSetting('bot_commission_balance', String(roundTon(curBotBal + commissionAmount)));
      }

      const winners = this.players.filter((p) => p.team === winner);
      for (const p of winners) {
        const share = winnerPot > 0 ? p.amount / winnerPot : 0;
        const profit = roundTon(distributableProfit * share);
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
            JSON.stringify({ roundId: this.roundId, team: p.team, winningTeam: winner, commissionPct }),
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
          JSON.stringify({ roundId: this.roundId, team: p.team, winningTeam: winner, commissionPct }),
          now
        );
      }

      this.payouts = winners.sort((a, b) => b.profit - a.profit);
      this.emit();

      // Tick nextRoundIn down cleanly every second before next round
      this.timer = setInterval(() => {
        this.nextRoundIn--;
        if (this.nextRoundIn <= 0) {
          if (this.timer) clearInterval(this.timer);
          this.startNewRound();
        } else {
          this.emit();
        }
      }, 1000);
    }, 3900);
  }

  public joinTeam(userId: number, team: TeamSide, amount: number, inventoryIds: string[] = []): { balance: number } {
    if (this.phase !== 'countdown') {
      throw new Error('Battle in progress — wait for next round');
    }

    let stake = roundTon(Math.max(0, amount));
    let firstGiftName: string | undefined;
    let firstGiftIconKey: string | undefined;
    const giftIcons: string[] = [];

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
          giftIcons.push(row.icon_key);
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
      existing.giftIcons.push(...giftIcons);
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
        giftIcons,
        isBot: false,
      });
    }

    this.lastJoinBanner = {
      username: user.username,
      team,
      amount: stake,
      isBot: false,
      isGift: giftIcons.length > 0,
    };

    this.emit();
    return { balance: user.balance };
  }
}
