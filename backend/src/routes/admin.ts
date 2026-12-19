import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { adminMiddleware, authMiddleware, type AuthedRequest } from '../auth/telegramAuth.js';
import { db, adjustUserBalance, getSetting, getUserById, roundTon, setSetting } from '../db/database.js';
import { getAllCases, getAllGifts } from '../services/giftCatalog.js';
import { notifyUserViaBot } from '../bot/telegramBot.js';

export const adminRouter = Router();

adminRouter.use(authMiddleware, adminMiddleware);

// GET /api/admin/stats
adminRouter.get('/stats', (_req, res) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  const totalDeposits = (
    db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM deposits WHERE status = 'confirmed'").get() as { s: number }
  ).s;
  const pendingWithdrawals = (
    db.prepare("SELECT COUNT(*) as c FROM withdrawals WHERE status = 'pending'").get() as { c: number }
  ).c;
  const gameStats = db
    .prepare(
      'SELECT COUNT(*) as totalGames, COALESCE(SUM(bet_amount), 0) as totalWagered, COALESCE(SUM(payout_amount), 0) as totalPayout FROM game_history'
    )
    .get() as { totalGames: number; totalWagered: number; totalPayout: number };

  res.json({
    totalUsers,
    totalDeposits: roundTon(totalDeposits),
    pendingWithdrawals,
    totalGames: gameStats.totalGames,
    totalWagered: roundTon(gameStats.totalWagered),
    totalPayout: roundTon(gameStats.totalPayout),
    houseProfit: roundTon(gameStats.totalWagered - gameStats.totalPayout),
    settings: {
      referralCommissionPct: getSetting('referral_commission_pct', '10'),
      sellBackPct: getSetting('sell_back_pct', '95'),
      maintenanceMode: getSetting('maintenance_mode', 'false'),
    },
  });
});

// GET /api/admin/users
adminRouter.get('/users', (req, res) => {
  const q = String(req.query.q || '').trim();
  const users = q
    ? db
        .prepare(
          'SELECT * FROM users WHERE username LIKE ? OR telegram_id LIKE ? OR first_name LIKE ? ORDER BY id DESC LIMIT 100'
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT 100').all();
  res.json({ users });
});

// POST /api/admin/users/:id/balance
adminRouter.post('/users/:id/balance', (req, res) => {
  const userId = Number(req.params.id);
  const delta = Number(req.body?.delta || 0);
  if (!Number.isFinite(delta) || delta === 0) {
    res.status(400).json({ error: 'Invalid balance delta' });
    return;
  }
  try {
    const user = adjustUserBalance(userId, delta, 0, 0);
    res.json({ user });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Update failed' });
  }
});

// POST /api/admin/users/:id/grant-gift
adminRouter.post('/users/:id/grant-gift', (req, res) => {
  const userId = Number(req.params.id);
  const giftId = String(req.body?.giftId || '');
  const user = getUserById(userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const gift = db.prepare('SELECT * FROM gifts WHERE id = ?').get(giftId);
  if (!gift) {
    res.status(404).json({ error: 'Gift not found' });
    return;
  }
  const invId = uuidv4();
  db.prepare(
    "INSERT INTO user_inventory (id, user_id, gift_id, status, source, created_at) VALUES (?, ?, ?, 'available', 'admin', ?)"
  ).run(invId, userId, giftId, Date.now());
  res.json({ granted: true, inventoryId: invId });
});

// POST /api/admin/users/:id/ban
adminRouter.post('/users/:id/ban', (req, res) => {
  const userId = Number(req.params.id);
  const banned = req.body?.banned ? 1 : 0;
  db.prepare('UPDATE users SET is_banned = ? WHERE id = ?').run(banned, userId);
  res.json({ user: getUserById(userId) });
});

// GET /api/admin/cases
adminRouter.get('/cases', (_req, res) => {
  res.json({ cases: getAllCases(true), gifts: getAllGifts() });
});

// PATCH /api/admin/cases/:id
adminRouter.patch('/cases/:id', (req, res) => {
  const { name, price, rtp, enabled, badge } = req.body as any;
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Case not found' });
    return;
  }
  db.prepare(
    'UPDATE cases SET name = ?, price = ?, rtp = ?, enabled = ?, badge = ? WHERE id = ?'
  ).run(
    name ?? existing.name,
    price !== undefined ? Number(price) : existing.price,
    rtp !== undefined ? Number(rtp) : existing.rtp,
    enabled !== undefined ? (enabled ? 1 : 0) : existing.enabled,
    badge !== undefined ? String(badge) : existing.badge,
    existing.id
  );
  res.json({ caseData: db.prepare('SELECT * FROM cases WHERE id = ?').get(existing.id) });
});

// GET /api/admin/withdrawals
adminRouter.get('/withdrawals', (_req, res) => {
  const rows = db
    .prepare(
      `
      SELECT w.*, u.username, u.first_name, g.name as gift_name, g.skin as gift_skin, g.price as gift_price, g.icon_key
      FROM withdrawals w
      JOIN users u ON u.id = w.user_id
      JOIN gifts g ON g.id = w.gift_id
      ORDER BY CASE WHEN w.status = 'pending' THEN 0 ELSE 1 END, w.created_at DESC
      LIMIT 100
    `
    )
    .all();
  res.json({ withdrawals: rows });
});

// POST /api/admin/withdrawals/:id/resolve
adminRouter.post('/withdrawals/:id/resolve', (req: AuthedRequest, res) => {
  const { action, note, txRef } = req.body as { action?: 'approve' | 'reject'; note?: string; txRef?: string };
  if (action !== 'approve' && action !== 'reject') {
    res.status(400).json({ error: 'action must be approve or reject' });
    return;
  }

  const w = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(req.params.id) as any;
  if (!w) {
    res.status(404).json({ error: 'Withdrawal not found' });
    return;
  }
  if (w.status === 'completed' || w.status === 'rejected') {
    res.status(400).json({ error: 'Withdrawal already resolved' });
    return;
  }

  db.transaction(() => {
    const newStatus = action === 'approve' ? 'completed' : 'rejected';
    db.prepare('UPDATE withdrawals SET status = ?, admin_note = ?, tx_ref = ?, updated_at = ? WHERE id = ?').run(
      newStatus,
      note || '',
      txRef || '',
      Date.now(),
      w.id
    );
    db.prepare('UPDATE user_inventory SET status = ? WHERE id = ?').run(
      action === 'approve' ? 'withdrawn' : 'available',
      w.inventory_id
    );
  })();

  notifyUserViaBot(
    w.target_telegram_id,
    action === 'approve'
      ? `✅ <b>Gift Delivered!</b> Your NFT gift withdrawal has been sent.`
      : `❌ <b>Withdrawal Returned</b> Your gift has been returned to your Backpack. ${note || ''}`
  );

  res.json({ ok: true });
});

// GET /api/admin/promocodes
adminRouter.get('/promocodes', (_req, res) => {
  res.json({ promocodes: db.prepare('SELECT * FROM promocodes ORDER BY created_at DESC').all() });
});

// POST /api/admin/promocodes
adminRouter.post('/promocodes', (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const rewardType = String(req.body?.rewardType || 'balance');
  const rewardValue = String(req.body?.rewardValue || '1');
  const maxUses = parseInt(String(req.body?.maxUses || '100'), 10);

  if (!code) {
    res.status(400).json({ error: 'Code is required' });
    return;
  }
  db.prepare(
    `
    INSERT OR REPLACE INTO promocodes (code, reward_type, reward_value, max_uses, used_count, active, created_at)
    VALUES (?, ?, ?, ?, 0, 1, ?)
  `
  ).run(code, rewardType, rewardValue, maxUses, Date.now());
  res.json({ created: true, code });
});

// DELETE /api/admin/promocodes/:code
adminRouter.delete('/promocodes/:code', (req, res) => {
  db.prepare('DELETE FROM promocodes WHERE code = ?').run(String(req.params.code).toUpperCase());
  res.json({ deleted: true });
});

// POST /api/admin/settings
adminRouter.post('/settings', (req, res) => {
  const { referralCommissionPct, sellBackPct, maintenanceMode } = req.body || {};
  if (referralCommissionPct !== undefined) setSetting('referral_commission_pct', String(referralCommissionPct));
  if (sellBackPct !== undefined) setSetting('sell_back_pct', String(sellBackPct));
  if (maintenanceMode !== undefined) setSetting('maintenance_mode', String(Boolean(maintenanceMode)));
  res.json({ ok: true });
});
