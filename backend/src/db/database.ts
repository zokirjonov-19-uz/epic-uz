import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

const dbDir = path.dirname(config.sqlitePath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(config.sqlitePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL DEFAULT 'player',
      first_name TEXT NOT NULL DEFAULT 'Player',
      photo_url TEXT DEFAULT '',
      balance REAL NOT NULL DEFAULT 0,
      points INTEGER NOT NULL DEFAULT 0,
      pvp_points INTEGER NOT NULL DEFAULT 0,
      referred_by INTEGER,
      referral_earnings REAL NOT NULL DEFAULT 0,
      free24_last_claim INTEGER NOT NULL DEFAULT 0,
      free_box_unlocked INTEGER NOT NULL DEFAULT 0,
      is_admin INTEGER NOT NULL DEFAULT 0,
      is_banned INTEGER NOT NULL DEFAULT 0,
      ton_wallet TEXT DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gifts (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      skin TEXT NOT NULL DEFAULT 'Random',
      price REAL NOT NULL,
      rarity TEXT NOT NULL DEFAULT 'common',
      bg_color TEXT NOT NULL DEFAULT '#1e2235',
      icon_key TEXT NOT NULL,
      is_balance_reward INTEGER NOT NULL DEFAULT 0,
      balance_amount REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      badge TEXT DEFAULT '',
      accent_color TEXT NOT NULL DEFAULT '#7c3aed',
      icon_key TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      rtp REAL NOT NULL DEFAULT 92.0,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS case_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      weight REAL NOT NULL,
      FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
      FOREIGN KEY (gift_id) REFERENCES gifts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      gift_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available',
      source TEXT NOT NULL DEFAULT 'case',
      tg_gift_msg_id TEXT DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (gift_id) REFERENCES gifts(id)
    );

    CREATE TABLE IF NOT EXISTS deposits (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'TON',
      memo TEXT UNIQUE NOT NULL,
      tx_hash TEXT DEFAULT '',
      wallet_address TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      confirmed_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS withdrawals (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      inventory_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      target_telegram_id TEXT NOT NULL,
      target_username TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT DEFAULT '',
      tx_ref TEXT DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS promocodes (
      code TEXT PRIMARY KEY,
      reward_type TEXT NOT NULL DEFAULT 'balance',
      reward_value TEXT NOT NULL,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promocode_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      claimed_at INTEGER NOT NULL,
      UNIQUE(code, user_id)
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      task_type TEXT NOT NULL,
      target_url TEXT DEFAULT '',
      target_count INTEGER NOT NULL DEFAULT 1,
      reward_ton REAL NOT NULL DEFAULT 0,
      reward_points INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS user_tasks (
      user_id INTEGER NOT NULL,
      task_id TEXT NOT NULL,
      completed_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, task_id)
    );

    CREATE TABLE IF NOT EXISTS live_drops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      case_id TEXT DEFAULT '',
      source TEXT NOT NULL DEFAULT 'case',
      price REAL NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS game_history (
      id TEXT PRIMARY KEY,
      game_type TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      bet_amount REAL NOT NULL,
      payout_amount REAL NOT NULL,
      multiplier REAL NOT NULL DEFAULT 0,
      details_json TEXT DEFAULT '{}',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_inventory_user ON user_inventory(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_case_items_case ON case_items(case_id);
    CREATE INDEX IF NOT EXISTS idx_game_history_user ON game_history(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_live_drops_created ON live_drops(created_at DESC);
  `);
}

export interface UserRow {
  id: number;
  telegram_id: string;
  username: string;
  first_name: string;
  photo_url: string;
  balance: number;
  points: number;
  pvp_points: number;
  referred_by: number | null;
  referral_earnings: number;
  free24_last_claim: number;
  free_box_unlocked: number;
  is_admin: number;
  is_banned: number;
  ton_wallet: string;
  created_at: number;
}

export interface GiftRow {
  id: string;
  slug: string;
  name: string;
  skin: string;
  price: number;
  rarity: string;
  bg_color: string;
  icon_key: string;
  is_balance_reward: number;
  balance_amount: number;
}

export interface CaseRow {
  id: string;
  slug: string;
  name: string;
  price: number;
  badge: string;
  accent_color: string;
  icon_key: string;
  sort_order: number;
  rtp: number;
  enabled: number;
}

export function roundTon(val: number): number {
  return Math.round(val * 10000) / 10000;
}

export function getUserById(userId: number): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
}

export function getUserByTelegramId(telegramId: string): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId) as UserRow | undefined;
}

export function adjustUserBalance(userId: number, delta: number, addPoints = 0, addPvpPoints = 0): UserRow {
  const tx = db.transaction(() => {
    const user = getUserById(userId);
    if (!user) throw new Error('User not found');
    const nextBalance = roundTon(user.balance + delta);
    if (nextBalance < -0.00001) {
      throw new Error('Insufficient balance');
    }
    const clamped = Math.max(0, nextBalance);
    db.prepare(
      'UPDATE users SET balance = ?, points = points + ?, pvp_points = pvp_points + ? WHERE id = ?'
    ).run(clamped, Math.max(0, Math.round(addPoints)), Math.max(0, Math.round(addPvpPoints)), userId);
    return getUserById(userId)!;
  });
  return tx();
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}
