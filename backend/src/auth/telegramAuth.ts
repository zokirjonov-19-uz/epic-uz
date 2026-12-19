import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.js';
import { db, getUserByTelegramId, type UserRow } from '../db/database.js';

export interface AuthedRequest extends Request {
  user?: UserRow;
}

export interface TelegramWebAppUser {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
}

/**
 * Official Telegram Mini App initData verification using HMAC-SHA256.
 * See: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(initData: string): { user: TelegramWebAppUser; startParam?: string } | null {
  if (!initData || !config.botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;

  const entries: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      entries.push(`${key}=${value}`);
    }
  });
  entries.sort();
  const dataCheckString = entries.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(config.botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const a = Buffer.from(computedHash, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  const userJson = params.get('user');
  if (!userJson) return null;
  try {
    const user = JSON.parse(userJson) as TelegramWebAppUser;
    const startParam = params.get('start_param') || undefined;
    return { user, startParam };
  } catch {
    return null;
  }
}

export function upsertTelegramUser(tgUser: TelegramWebAppUser, startParam?: string): UserRow {
  const tgId = String(tgUser.id);
  const isAdmin = config.adminTelegramIds.includes(tgId) ? 1 : 0;
  const existing = getUserByTelegramId(tgId);

  if (existing) {
    db.prepare(`
      UPDATE users
      SET username = ?, first_name = ?, photo_url = ?, is_admin = CASE WHEN ? = 1 THEN 1 ELSE is_admin END
      WHERE id = ?
    `).run(
      tgUser.username || existing.username,
      tgUser.first_name || existing.first_name,
      tgUser.photo_url || existing.photo_url,
      isAdmin,
      existing.id
    );
    return getUserByTelegramId(tgId)!;
  }

  let referredBy: number | null = null;
  if (startParam && startParam.startsWith('ref_')) {
    const refTgId = startParam.slice(4);
    if (refTgId !== tgId) {
      const refUser = getUserByTelegramId(refTgId);
      if (refUser) referredBy = refUser.id;
    }
  }

  // Dev preview demo user starts with 25 TON so all cases & games can be tested immediately
  const starterBalance = config.allowDevAuth && tgId === '100001' ? 25.0 : 0.01;
  db.prepare(`
    INSERT INTO users (telegram_id, username, first_name, photo_url, balance, points, pvp_points, referred_by, is_admin, created_at)
    VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
  `).run(
    tgId,
    tgUser.username || `user_${tgId.slice(-4)}`,
    tgUser.first_name || 'Player',
    tgUser.photo_url || '',
    starterBalance,
    referredBy,
    isAdmin,
    Date.now()
  );

  return getUserByTelegramId(tgId)!;
}

export function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  const initData = (req.headers['x-telegram-init-data'] as string) || '';

  if (initData) {
    const verified = verifyTelegramInitData(initData);
    if (verified) {
      const user = upsertTelegramUser(verified.user, verified.startParam);
      if (user.is_banned) {
        res.status(403).json({ error: 'Account is suspended' });
        return;
      }
      req.user = user;
      next();
      return;
    }
  }

  // Fallback for local development / browser preview
  if (config.allowDevAuth) {
    const devTgId = (req.headers['x-dev-user-id'] as string) || '100001';
    const devUser = upsertTelegramUser({
      id: parseInt(devTgId, 10) || 100001,
      username: devTgId === '100001' ? 'epic_admin' : `player_${devTgId}`,
      first_name: devTgId === '100001' ? 'Epic Player' : `Player ${devTgId}`,
    });
    if (devUser.is_banned) {
      res.status(403).json({ error: 'Account is suspended' });
      return;
    }
    req.user = devUser;
    next();
    return;
  }

  res.status(401).json({ error: 'Unauthorized: invalid Telegram initData' });
}

export function adminMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || !req.user.is_admin) {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
}
