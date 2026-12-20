import crypto from 'crypto';
import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import {
  db,
  adjustUserBalance,
  getSetting,
  getUserById,
  roundTon,
  setSetting,
  type GiftRow,
} from '../db/database.js';

export type ArenaRoomId = '1' | '2';

export interface ArenaBetChip {
  id: string;
  amount: number;
  giftName?: string;
  giftIconKey?: string;
}

export interface ArenaPlayer {
  id: string;
  userId: number | null;
  username: string;
  photoUrl: string;
  color: string;
  amount: number;
  chance: number;
  isBot: boolean;
  chips: ArenaBetChip[];
}

export interface ArenaRoomState {
  roomId: ArenaRoomId;
  label: string;
  minBet: number;
  maxBet: number;
  roundId: number;
  phase: 'waiting' | 'countdown' | 'live' | 'result';
  countdown: number;
  totalPot: number;
  commissionPct: number;
  commitHash: string;
  revealedSeed: string | null;
  players: ArenaPlayer[];
  winnerId: string | null;
  winner: {
    id: string;
    username: string;
    photoUrl: string;
    color: string;
    stake: number;
    payout: number;
    multiplier: number;
    chance: number;
    giftIconKey?: string;
    roundId: number;
  } | null;
  lastGame: { username: string; payout: number; multiplier: number } | null;
  topGame: { username: string; payout: number; multiplier: number } | null;
}

export interface ArenaMultiState {
  rooms: Record<ArenaRoomId, ArenaRoomState>;
  onlineCount: number;
}

const TERRITORY_COLORS = [
  '#eab308', // Vivid Gold Yellow
  '#ec4899', // Hot Pink Magenta
  '#22c55e', // Emerald Lime
  '#06b6d4', // Electric Cyan
  '#f97316', // Coral Orange
  '#3b82f6', // Royal Blue
  '#a855f7', // Neon Purple
  '#ef4444', // Crimson Red
];

interface InternalRoom {
  roomId: ArenaRoomId;
  label: string;
  minBet: number;
  maxBet: number;
  roundId: number;
  phase: 'waiting' | 'countdown' | 'live' | 'result';
  countdown: number;
  serverSeed: string;
  commitHash: string;
  revealedSeed: string | null;
  players: ArenaPlayer[];
  winnerId: string | null;
  winner: ArenaRoomState['winner'];
  lastGame: ArenaRoomState['lastGame'];
  topGame: ArenaRoomState['topGame'];
  timer: NodeJS.Timeout | null;
  botTimer: NodeJS.Timeout | null;
}

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

export class ArenaEngine {
  private io: Server;
  private rooms: Record<ArenaRoomId, InternalRoom>;

  constructor(io: Server) {
    this.io = io;
    this.rooms = {
      '1': this.createRoom('1', '#1', 0.1, 50, 712665),
      '2': this.createRoom('2', '#2', 1.0, 500, 812100),
    };
    this.seedInitialBot('1');
    this.seedInitialBot('2');
  }

  private createRoom(
    roomId: ArenaRoomId,
    label: string,
    minBet: number,
    maxBet: number,
    startRound: number
  ): InternalRoom {
    const seed = crypto.randomBytes(32).toString('hex');
    return {
      roomId,
      label,
      minBet,
      maxBet,
      roundId: startRound,
      phase: 'waiting',
      countdown: 15,
      serverSeed: seed,
      commitHash: sha256(seed),
      revealedSeed: null,
      players: [],
      winnerId: null,
      winner: null,
      lastGame: null,
      topGame: null,
      timer: null,
      botTimer: null,
    };
  }

  private getConfig() {
    const botEnabled = getSetting('pvp_bot_enabled', 'true') !== 'false';
    const rawMin = parseFloat(getSetting('pvp_bot_min', '0.5'));
    const rawMax = parseFloat(getSetting('pvp_bot_max', '10'));
    const rawComm = parseFloat(getSetting('pvp_commission_pct', '5'));
    const botMin = Number.isFinite(rawMin) && rawMin >= 0.1 ? rawMin : 0.5;
    const botMax = Number.isFinite(rawMax) && rawMax >= botMin ? rawMax : Math.max(botMin, 10);
    const commissionPct = Number.isFinite(rawComm) && rawComm >= 0 && rawComm <= 25 ? rawComm : 5;
    return { botEnabled, botMin, botMax, commissionPct };
  }

  private pickBotStake(room: InternalRoom): ArenaBetChip {
    const { botMin, botMax } = this.getConfig();
    const min = Math.max(room.minBet, room.roomId === '2' ? Math.max(1, botMin) : botMin);
    const max = Math.min(room.maxBet, room.roomId === '2' ? Math.max(min + 2, botMax * 2) : botMax);

    if (Math.random() < 0.35) {
      const gifts = db
        .prepare('SELECT * FROM gifts WHERE is_balance_reward = 0 AND price >= ? AND price <= ?')
        .all(min, max) as GiftRow[];
      if (gifts.length > 0) {
        const g = gifts[Math.floor(Math.random() * gifts.length)];
        return {
          id: uuidv4(),
          amount: roundTon(g.price),
          giftName: g.name,
          giftIconKey: g.icon_key,
        };
      }
    }

    const amt = Math.max(room.minBet, Math.round((min + Math.random() * Math.max(0.2, max - min)) * 10) / 10);
    return { id: uuidv4(), amount: amt };
  }

  private seedInitialBot(roomId: ArenaRoomId): void {
    const room = this.rooms[roomId];
    const { botEnabled } = this.getConfig();
    if (!botEnabled || room.players.length > 0) return;

    const chip = this.pickBotStake(room);
    room.players.push({
      id: `bot_arena_${roomId}_${room.roundId}`,
      userId: null,
      username: 'Arena BOT',
      photoUrl: '',
      color: TERRITORY_COLORS[0],
      amount: chip.amount,
      chance: 100,
      isBot: true,
      chips: [chip],
    });
    this.recompute(room);
  }

  private recompute(room: InternalRoom): number {
    const total = roundTon(room.players.reduce((s, p) => s + p.amount, 0));
    for (const p of room.players) {
      p.chance = total > 0 ? Math.round((p.amount / total) * 10000) / 100 : 0;
    }
    return total;
  }

  private serializeRoom(room: InternalRoom): ArenaRoomState {
    const totalPot = this.recompute(room);
    const { commissionPct } = this.getConfig();
    return {
      roomId: room.roomId,
      label: room.label,
      minBet: room.minBet,
      maxBet: room.maxBet,
      roundId: room.roundId,
      phase: room.phase,
      countdown: room.countdown,
      totalPot,
      commissionPct,
      commitHash: room.commitHash,
      revealedSeed: room.revealedSeed,
      players: room.players,
      winnerId: room.winnerId,
      winner: room.winner,
      lastGame: room.lastGame,
      topGame: room.topGame,
    };
  }

  public getState(): ArenaMultiState {
    const onlineCount = Math.max(1, this.io.engine?.clientsCount || 1);
    return {
      rooms: {
        '1': this.serializeRoom(this.rooms['1']),
        '2': this.serializeRoom(this.rooms['2']),
      },
      onlineCount,
    };
  }

  private emit(): void {
    this.io.emit('arena:state', this.getState());
  }

  private clearTimers(room: InternalRoom): void {
    if (room.timer) {
      clearInterval(room.timer);
      room.timer = null;
    }
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
  }

  private startCountdownIfReady(room: InternalRoom): void {
    if (room.phase !== 'waiting') return;
    if (room.players.length < 2) {
      // If a real player is alone and bot is enabled, schedule Arena BOT to join so the round starts
      const { botEnabled } = this.getConfig();
      const hasBot = room.players.some((p) => p.isBot);
      if (botEnabled && !hasBot && !room.botTimer) {
        room.botTimer = setTimeout(() => {
          room.botTimer = null;
          if (room.phase !== 'waiting') return;
          const chip = this.pickBotStake(room);
          room.players.push({
            id: `bot_arena_${room.roomId}_${room.roundId}`,
            userId: null,
            username: 'Arena BOT',
            photoUrl: '',
            color: TERRITORY_COLORS[room.players.length % TERRITORY_COLORS.length],
            amount: chip.amount,
            chance: 0,
            isBot: true,
            chips: [chip],
          });
          this.recompute(room);
          this.startCountdownIfReady(room);
          this.emit();
        }, 1400);
      }
      return;
    }

    room.phase = 'countdown';
    room.countdown = 15;
    this.emit();

    room.timer = setInterval(() => {
      room.countdown -= 1;
      if (room.countdown <= 0) {
        if (room.timer) {
          clearInterval(room.timer);
          room.timer = null;
        }
        this.runLivePhase(room);
      } else {
        this.emit();
      }
    }, 1000);
  }

  private runLivePhase(room: InternalRoom): void {
    room.phase = 'live';
    const totalPot = this.recompute(room);
    const { commissionPct } = this.getConfig();

    // Provably Fair deterministic interval roll derived from committed serverSeed
    const hmac = crypto
      .createHmac('sha256', room.serverSeed)
      .update(`arena:${room.roomId}:${room.roundId}:${totalPot}`)
      .digest();
    const roll = (hmac.readUInt32BE(0) / 0x100000000) * Math.max(0.0001, totalPot);

    let acc = 0;
    let chosen = room.players[room.players.length - 1];
    for (const p of room.players) {
      acc += p.amount;
      if (roll <= acc) {
        chosen = p;
        break;
      }
    }

    // Exact Portals Arena commission formula: commission taken ONLY from opponents' stakes (B - S) * f
    const opponentBank = Math.max(0, totalPot - chosen.amount);
    const commissionAmount = roundTon(opponentBank * (commissionPct / 100));
    const payout = roundTon(Math.max(chosen.amount, totalPot - commissionAmount));
    const mult = chosen.amount > 0 ? Math.round((payout / chosen.amount) * 100) / 100 : 1;

    room.winnerId = chosen.id;
    room.winner = {
      id: chosen.id,
      username: chosen.username,
      photoUrl: chosen.photoUrl,
      color: chosen.color,
      stake: chosen.amount,
      payout,
      multiplier: mult,
      chance: chosen.chance,
      giftIconKey: chosen.chips.find((c) => c.giftIconKey)?.giftIconKey,
      roundId: room.roundId,
    };

    this.emit();

    // After 4.2s bouncing target animation, settle payouts and show Winner Sheet
    room.botTimer = setTimeout(() => {
      room.phase = 'result';
      room.revealedSeed = room.serverSeed;
      const now = Date.now();

      const hasRealPlayers = room.players.some((p) => !p.isBot && p.userId);
      if (hasRealPlayers && commissionAmount > 0) {
        const curBotBal = parseFloat(getSetting('bot_commission_balance', '0')) || 0;
        setSetting('bot_commission_balance', String(roundTon(curBotBal + commissionAmount)));
      }

      if (!chosen.isBot && chosen.userId) {
        const updated = adjustUserBalance(
          chosen.userId,
          payout,
          Math.round(payout * 25),
          Math.round(payout * 100)
        );
        this.io.emit(`user:balance:${chosen.userId}`, { balance: updated.balance });
        db.prepare(
          `
          INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
          VALUES (?, 'arena', ?, ?, ?, ?, ?, ?)
        `
        ).run(
          uuidv4(),
          chosen.userId,
          chosen.amount,
          payout,
          mult,
          JSON.stringify({
            roomId: room.roomId,
            roundId: room.roundId,
            totalPot,
            chance: chosen.chance,
            commitHash: room.commitHash,
          }),
          now
        );
      }

      // Record losing real players
      for (const p of room.players) {
        if (p.id !== chosen.id && !p.isBot && p.userId) {
          db.prepare(
            `
            INSERT INTO game_history (id, game_type, user_id, bet_amount, payout_amount, multiplier, details_json, created_at)
            VALUES (?, 'arena', ?, ?, 0, 0, ?, ?)
          `
          ).run(
            uuidv4(),
            p.userId,
            p.amount,
            JSON.stringify({
              roomId: room.roomId,
              roundId: room.roundId,
              totalPot,
              winner: chosen.username,
              commitHash: room.commitHash,
            }),
            now
          );
        }
      }

      room.lastGame = { username: chosen.username, payout, multiplier: mult };
      if (!room.topGame || payout > room.topGame.payout) {
        room.topGame = { username: chosen.username, payout, multiplier: mult };
      }

      this.emit();

      // Start fresh round after 4.6s winner reveal
      room.botTimer = setTimeout(() => {
        this.resetRoom(room);
      }, 4600);
    }, 4200);
  }

  private resetRoom(room: InternalRoom): void {
    this.clearTimers(room);
    const nextSeed = crypto.randomBytes(32).toString('hex');
    room.roundId += 1;
    room.phase = 'waiting';
    room.countdown = 15;
    room.serverSeed = nextSeed;
    room.commitHash = sha256(nextSeed);
    room.revealedSeed = null;
    room.players = [];
    room.winnerId = null;
    room.winner = null;
    this.seedInitialBot(room.roomId);
    this.emit();
  }

  public joinRoom(
    userId: number,
    roomIdRaw: string,
    amount: number,
    inventoryIds: string[] = []
  ): { balance: number; room: ArenaRoomState } {
    const roomId: ArenaRoomId = roomIdRaw === '2' ? '2' : '1';
    const room = this.rooms[roomId];

    if (room.phase === 'live' || room.phase === 'result') {
      throw new Error('Raund ketmoqda — keyingi raundni kuting');
    }
    if (room.phase === 'countdown' && room.countdown <= 1) {
      throw new Error('Stavkalar yopildi (1s qoldi)');
    }

    let stake = roundTon(Math.max(0, amount));
    const newChips: ArenaBetChip[] = [];

    const tx = db.transaction(() => {
      if (inventoryIds.length > 0) {
        for (const invId of inventoryIds) {
          const item = db
            .prepare(
              `
              SELECT inv.id, g.price, g.name, g.icon_key
              FROM inventory inv JOIN gifts g ON g.id = inv.gift_id
              WHERE inv.id = ? AND inv.user_id = ? AND inv.status = 'active'
            `
            )
            .get(invId, userId) as { id: string; price: number; name: string; icon_key: string } | undefined;
          if (!item) throw new Error('Tanlangan gift topilmadi');
          db.prepare("UPDATE inventory SET status = 'bet' WHERE id = ?").run(invId);
          stake = roundTon(stake + item.price);
          newChips.push({
            id: uuidv4(),
            amount: roundTon(item.price),
            giftName: item.name,
            giftIconKey: item.icon_key,
          });
        }
      }

      if (stake < room.minBet) {
        throw new Error(`Minimal stavka Room ${room.label} uchun ${room.minBet} TON`);
      }

      const existing = room.players.find((p) => p.userId === userId);
      const nextPlayerTotal = roundTon((existing?.amount || 0) + stake);
      if (nextPlayerTotal > room.maxBet) {
        throw new Error(`Maksimal stavka Room ${room.label} uchun ${room.maxBet} TON`);
      }

      if (amount > 0) {
        const cleanTon = roundTon(amount);
        adjustUserBalance(userId, -cleanTon, Math.round(cleanTon * 15), Math.round(cleanTon * 30));
        newChips.push({ id: uuidv4(), amount: cleanTon });
      }
      return getUserById(userId)!;
    });

    const user = tx();

    const existing = room.players.find((p) => p.userId === user.id);
    if (existing) {
      existing.amount = roundTon(existing.amount + stake);
      existing.chips.push(...newChips);
    } else {
      const usedColors = new Set(room.players.map((p) => p.color));
      const color =
        TERRITORY_COLORS.find((c) => !usedColors.has(c)) ||
        TERRITORY_COLORS[room.players.length % TERRITORY_COLORS.length];
      room.players.push({
        id: `u_${user.id}`,
        userId: user.id,
        username: user.username ? `@${user.username}` : user.first_name || 'Player',
        photoUrl: user.photo_url || '',
        color,
        amount: stake,
        chance: 0,
        isBot: false,
        chips: newChips,
      });
    }

    this.recompute(room);
    this.startCountdownIfReady(room);
    this.emit();

    return {
      balance: user.balance,
      room: this.serializeRoom(room),
    };
  }
}
