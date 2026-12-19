import fs from 'fs';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config.js';
import { db } from '../db/database.js';
import { upsertTelegramUser } from '../auth/telegramAuth.js';
import { notifyUserViaBot } from '../bot/telegramBot.js';

export const userbotRouter = Router();

function getExpectedSecret(): string {
  const envSecret = (config.userbotApiSecret || '').trim();
  if (envSecret && envSecret !== 'change-this-to-a-strong-random-secret') {
    return envSecret;
  }
  try {
    if (fs.existsSync('/tmp/.userbot_secret')) {
      const fileSecret = fs.readFileSync('/tmp/.userbot_secret', 'utf8').trim();
      if (fileSecret) return fileSecret;
    }
  } catch {
    // ignore
  }
  return envSecret;
}

function verifyUserbotSecret(req: Request, res: Response, next: NextFunction): void {
  const raw = req.headers['x-userbot-secret'];
  const secret = (Array.isArray(raw) ? raw[0] : raw || '').trim();
  const expected = getExpectedSecret();
  if (!secret || secret !== expected) {
    res.status(401).json({ error: 'Invalid userbot secret' });
    return;
  }
  next();
}

userbotRouter.use(verifyUserbotSecret);

/**
 * Called by Python Telethon/Pyrogram Userbot when a user sends a Telegram Star Gift
 * to the relayer account (@giftbackpack). Credits the gift into user's Backpack.
 */
userbotRouter.post('/gift-received', (req, res) => {
  const { telegramId, username, firstName, giftSlug, giftName, skin, price, tgGiftMsgId } = req.body || {};
  if (!telegramId || !tgGiftMsgId) {
    res.status(400).json({ error: 'telegramId and tgGiftMsgId are required' });
    return;
  }

  // Idempotency check
  const existing = db.prepare('SELECT id FROM user_inventory WHERE tg_gift_msg_id = ?').get(String(tgGiftMsgId));
  if (existing) {
    res.json({ ok: true, duplicate: true });
    return;
  }

  const user = upsertTelegramUser({
    id: Number(telegramId),
    username: username || undefined,
    first_name: firstName || undefined,
  });

  // Match gift in catalog by slug or name, or create a catalog entry dynamically
  let gift = db
    .prepare('SELECT * FROM gifts WHERE slug = ? OR LOWER(name) = LOWER(?) LIMIT 1')
    .get(String(giftSlug || ''), String(giftName || '')) as any;

  if (!gift) {
    const dynamicId = `tg_${String(giftSlug || giftName || 'gift')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`;
    db.prepare(
      `
      INSERT INTO gifts (id, slug, name, skin, price, rarity, bg_color, icon_key, is_balance_reward, balance_amount)
      VALUES (?, ?, ?, ?, ?, 'rare', '#1e2845', 'diamond_ring', 0, 0)
    `
    ).run(dynamicId, giftSlug || dynamicId, giftName || 'Telegram Gift', skin || 'Collectible', Number(price) || 10);
    gift = db.prepare('SELECT * FROM gifts WHERE id = ?').get(dynamicId);
  }

  const inventoryId = uuidv4();
  db.prepare(
    `
    INSERT INTO user_inventory (id, user_id, gift_id, status, source, tg_gift_msg_id, created_at)
    VALUES (?, ?, ?, 'available', 'userbot_deposit', ?, ?)
  `
  ).run(inventoryId, user.id, gift.id, String(tgGiftMsgId), Date.now());

  notifyUserViaBot(
    user.telegram_id,
    `🎁 <b>Gift Deposited!</b>\n<b>${gift.name}</b> (${gift.price} TON) has been added to your Backpack.`
  );

  res.json({ ok: true, inventoryId, userId: user.id, giftId: gift.id });
});

/**
 * Polled by Python Userbot to fetch queued gift withdrawals to deliver automatically.
 */
userbotRouter.get('/pending-withdrawals', (_req, res) => {
  const rows = db
    .prepare(
      `
      SELECT w.id, w.target_telegram_id, w.target_username, w.inventory_id,
             g.id as gift_id, g.slug as gift_slug, g.name as gift_name, g.skin, g.price,
             ui.tg_gift_msg_id
      FROM withdrawals w
      JOIN gifts g ON g.id = w.gift_id
      JOIN user_inventory ui ON ui.id = w.inventory_id
      WHERE w.status = 'pending'
      ORDER BY w.created_at ASC
      LIMIT 10
    `
    )
    .all();

  res.json({ withdrawals: rows });
});

/**
 * Called by Python Userbot after sending (or failing to send) the Telegram Gift.
 */
userbotRouter.post('/withdrawals/:id/status', (req, res) => {
  const { status, txRef, errorMessage } = req.body as {
    status?: 'processing' | 'completed' | 'rejected';
    txRef?: string;
    errorMessage?: string;
  };
  if (!status || !['processing', 'completed', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const w = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(req.params.id) as any;
  if (!w) {
    res.status(404).json({ error: 'Withdrawal not found' });
    return;
  }

  db.transaction(() => {
    db.prepare('UPDATE withdrawals SET status = ?, tx_ref = ?, admin_note = ?, updated_at = ? WHERE id = ?').run(
      status,
      txRef || w.tx_ref,
      errorMessage || w.admin_note,
      Date.now(),
      w.id
    );
    if (status === 'completed') {
      db.prepare("UPDATE user_inventory SET status = 'withdrawn' WHERE id = ?").run(w.inventory_id);
    } else if (status === 'rejected') {
      db.prepare("UPDATE user_inventory SET status = 'available' WHERE id = ?").run(w.inventory_id);
    }
  })();

  if (status === 'completed') {
    notifyUserViaBot(w.target_telegram_id, `✅ <b>Gift Sent!</b> Check your Telegram profile for your delivered NFT Gift.`);
  } else if (status === 'rejected') {
    notifyUserViaBot(
      w.target_telegram_id,
      `⚠️ <b>Gift Delivery Failed</b> — returned to your Backpack. ${errorMessage || ''}`
    );
  }

  res.json({ ok: true });
});

/**
 * Called by Python Telethon Userbot (@EpickV2) when an incoming @CardXabarBot or @HUMOcardbot
 * transfer notification arrives, automatically crediting the matching unique-UZS deposit.
 */
userbotRouter.post('/uzs-payment-detected', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const source = String(req.body?.source || 'cardxabar_userbot');
  if (!text) {
    res.status(400).json({ error: 'text is required' });
    return;
  }
  const { matchAndFinalizeUzsPayment } = await import('../services/cardXabarService.js');
  const result = matchAndFinalizeUzsPayment(text, source);
  res.json(result);
});
