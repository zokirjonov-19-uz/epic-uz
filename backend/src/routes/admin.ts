import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { adminMiddleware, authMiddleware, type AuthedRequest } from '../auth/telegramAuth.js';
import { config } from '../config.js';
import { db, adjustUserBalance, getSetting, getUserById, roundTon, setSetting } from '../db/database.js';
import { flushCloudBackup, getCloudDbStatus } from '../db/cloudSync.js';
import { rebuildPaidCasePools } from '../db/seed.js';
import { getAllCases, getAllGifts } from '../services/giftCatalog.js';
import { getPriceSyncStatus, syncLiveGiftPrices } from '../services/priceSyncService.js';
import { getLivePaymentRatesSnapshot, refreshLivePaymentRates } from '../services/paymentRatesService.js';
import { finalizeDeposit } from '../services/tonService.js';
import { notifyUserViaBot } from '../bot/telegramBot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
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
  const pendingDeposits = (
    db.prepare("SELECT COUNT(*) as c FROM deposits WHERE status = 'pending' AND currency = 'UZS'").get() as { c: number }
  ).c;
  const gameStats = db
    .prepare(
      'SELECT COUNT(*) as totalGames, COALESCE(SUM(bet_amount), 0) as totalWagered, COALESCE(SUM(payout_amount), 0) as totalPayout FROM game_history'
    )
    .get() as { totalGames: number; totalWagered: number; totalPayout: number };

  const paymentRates = getLivePaymentRatesSnapshot();

  res.json({
    totalUsers,
    totalDeposits: roundTon(totalDeposits),
    pendingWithdrawals,
    pendingDeposits,
    totalGames: gameStats.totalGames,
    totalWagered: roundTon(gameStats.totalWagered),
    totalPayout: roundTon(gameStats.totalPayout),
    houseProfit: roundTon(gameStats.totalWagered - gameStats.totalPayout),
    botCommissionBalance: roundTon(parseFloat(getSetting('bot_commission_balance', '0')) || 0),
    settings: {
      referralCommissionPct: getSetting('referral_commission_pct', '10'),
      sellBackPct: getSetting('sell_back_pct', '95'),
      maintenanceMode: getSetting('maintenance_mode', 'false'),
      tvtBotEnabled: getSetting('tvt_bot_enabled', 'true') !== 'false',
      tvtBotMin: getSetting('tvt_bot_min', '0.5'),
      tvtBotMax: getSetting('tvt_bot_max', '15'),
      tvtCommissionPct: getSetting('tvt_commission_pct', '5'),
      pvpBotEnabled: getSetting('pvp_bot_enabled', 'true') !== 'false',
      pvpBotMin: getSetting('pvp_bot_min', '0.5'),
      pvpBotMax: getSetting('pvp_bot_max', '10'),
      pvpCommissionPct: getSetting('pvp_commission_pct', '5'),
      starsCommissionPct: String(paymentRates.starsCommissionPct),
      uzsCommissionPct: String(paymentRates.uzsMarkupPct),
      uzsCardNumber: paymentRates.uzsCardNumber,
      uzsCardHolder: paymentRates.uzsCardHolder,
      livePriceSyncEnabled: getSetting('live_price_sync_enabled', 'true') !== 'false',
    },
    paymentRates,
    priceSync: getPriceSyncStatus(),
    cloudDb: getCloudDbStatus(),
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
  if (price !== undefined && Number(price) !== Number(existing.price)) {
    rebuildPaidCasePools();
  }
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
  const {
    referralCommissionPct,
    sellBackPct,
    maintenanceMode,
    tvtBotEnabled,
    tvtBotMin,
    tvtBotMax,
    tvtCommissionPct,
    pvpBotEnabled,
    pvpBotMin,
    pvpBotMax,
    pvpCommissionPct,
    starsCommissionPct,
    uzsCommissionPct,
    uzsCardNumber,
    uzsCardHolder,
    livePriceSyncEnabled,
  } = req.body || {};

  if (referralCommissionPct !== undefined) setSetting('referral_commission_pct', String(referralCommissionPct));
  if (sellBackPct !== undefined) setSetting('sell_back_pct', String(sellBackPct));
  if (maintenanceMode !== undefined) setSetting('maintenance_mode', String(Boolean(maintenanceMode)));

  if (tvtBotEnabled !== undefined) setSetting('tvt_bot_enabled', String(Boolean(tvtBotEnabled)));
  if (tvtBotMin !== undefined || tvtBotMax !== undefined) {
    const min = Math.max(0.05, Number(tvtBotMin ?? getSetting('tvt_bot_min', '0.5')) || 0.5);
    const max = Math.max(min, Number(tvtBotMax ?? getSetting('tvt_bot_max', '15')) || min);
    setSetting('tvt_bot_min', String(roundTon(min)));
    setSetting('tvt_bot_max', String(roundTon(max)));
  }
  if (tvtCommissionPct !== undefined) {
    const pct = Math.max(0, Math.min(25, Number(tvtCommissionPct)));
    if (Number.isFinite(pct)) setSetting('tvt_commission_pct', String(roundTon(pct)));
  }

  if (pvpBotEnabled !== undefined) setSetting('pvp_bot_enabled', String(Boolean(pvpBotEnabled)));
  if (pvpBotMin !== undefined || pvpBotMax !== undefined) {
    const min = Math.max(0.05, Number(pvpBotMin ?? getSetting('pvp_bot_min', '0.5')) || 0.5);
    const max = Math.max(min, Number(pvpBotMax ?? getSetting('pvp_bot_max', '10')) || min);
    setSetting('pvp_bot_min', String(roundTon(min)));
    setSetting('pvp_bot_max', String(roundTon(max)));
  }
  if (pvpCommissionPct !== undefined) {
    const pct = Math.max(0, Math.min(25, Number(pvpCommissionPct)));
    if (Number.isFinite(pct)) setSetting('pvp_commission_pct', String(roundTon(pct)));
  }

  if (starsCommissionPct !== undefined) {
    const pct = Math.max(0, Math.min(50, Number(starsCommissionPct)));
    if (Number.isFinite(pct)) setSetting('stars_commission_pct', String(roundTon(pct)));
  }
  if (uzsCommissionPct !== undefined) {
    const pct = Math.max(0, Math.min(30, Number(uzsCommissionPct)));
    if (Number.isFinite(pct)) setSetting('uzs_commission_pct', String(roundTon(pct)));
  }
  if (uzsCardNumber !== undefined) {
    setSetting('uzs_card_number', String(uzsCardNumber).trim().slice(0, 40));
  }
  if (uzsCardHolder !== undefined) {
    setSetting('uzs_card_holder', String(uzsCardHolder).trim().slice(0, 60));
  }

  if (livePriceSyncEnabled !== undefined) {
    setSetting('live_price_sync_enabled', String(Boolean(livePriceSyncEnabled)));
  }

  res.json({ ok: true });
});

// GET /api/admin/deposits (UZS / CryptoBot / Stars / TON deposit queue)
adminRouter.get('/deposits', (_req, res) => {
  const rows = db
    .prepare(
      `
      SELECT d.*, u.username, u.first_name, u.telegram_id
      FROM deposits d
      JOIN users u ON u.id = d.user_id
      ORDER BY CASE WHEN d.status = 'pending' AND d.currency = 'UZS' THEN 0 WHEN d.status = 'pending' THEN 1 ELSE 2 END, d.created_at DESC
      LIMIT 80
    `
    )
    .all();
  res.json({ deposits: rows });
});

// POST /api/admin/deposits/:id/resolve (Approve or reject pending UZS / manual deposits)
adminRouter.post('/deposits/:id/resolve', (req, res) => {
  const action = req.body?.action as 'approve' | 'reject' | undefined;
  if (action !== 'approve' && action !== 'reject') {
    res.status(400).json({ error: 'action must be approve or reject' });
    return;
  }
  const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(String(req.params.id)) as any;
  if (!dep) {
    res.status(404).json({ error: 'Deposit topilmadi' });
    return;
  }
  if (dep.status !== 'pending') {
    res.status(400).json({ error: 'Deposit allaqachon yakunlangan' });
    return;
  }

  if (action === 'approve') {
    const { deposit, user } = finalizeDeposit(dep.id, `admin_approved_${Date.now()}`);
    notifyUserViaBot(
      user.telegram_id,
      `✅ <b>To'lovingiz tasdiqlandi!</b>\nBalansingizga <b>+${deposit.amount} TON</b> qo'shildi.\nYangi balans: <b>${user.balance.toFixed(3)} TON</b>`
    );
    res.json({ ok: true, status: 'confirmed', balance: user.balance });
    return;
  }

  db.prepare("UPDATE deposits SET status = 'rejected' WHERE id = ?").run(dep.id);
  const user = getUserById(dep.user_id);
  if (user) {
    notifyUserViaBot(
      user.telegram_id,
      `❌ <b>So‘m (UZS) depozit so‘rovi rad etildi</b> (${dep.memo}). Savollar uchun @${config.supportUsername} ga murojaat qiling.`
    );
  }
  res.json({ ok: true, status: 'rejected' });
});

// POST /api/admin/rates/sync
adminRouter.post('/rates/sync', async (_req, res) => {
  const rates = await refreshLivePaymentRates(true);
  res.json({ ok: true, rates });
});

// POST /api/admin/prices/sync
adminRouter.post('/prices/sync', async (_req, res) => {
  const result = await syncLiveGiftPrices();
  if (!result.ok) {
    res.status(502).json({ error: result.error || 'Live price sync failed', ...result });
    return;
  }
  res.json(result);
});

// POST /api/admin/db/backup
adminRouter.post('/db/backup', async (_req, res) => {
  const result = await flushCloudBackup();
  if (!result.ok) {
    res.status(400).json({ error: result.error || 'Cloud backup failed' });
    return;
  }
  res.json(result);
});

function resolveUserbotPaths() {
  const repoRoot = path.resolve(__dirname, '../../..');
  const scriptCandidates = ['/app/userbot/web_auth.py', path.join(repoRoot, 'userbot/web_auth.py')];
  const pythonCandidates = [
    '/app/userbot/.venv/bin/python',
    path.join(repoRoot, 'userbot/.venv/bin/python'),
    'python3',
  ];
  const scriptPath = scriptCandidates.find((p) => fs.existsSync(p)) || scriptCandidates[1];
  const pythonBin = pythonCandidates.find((p) => p === 'python3' || fs.existsSync(p)) || 'python3';
  const sessionBase =
    (process.env.TG_SESSION_NAME || '').trim() ||
    (fs.existsSync('/var/data') ? '/var/data/epickv2_relayer' : path.join(repoRoot, 'userbot/epickv2_relayer'));
  const cardxabarSessionBase =
    (process.env.CARDXABAR_SESSION_NAME || '').trim() ||
    (fs.existsSync('/var/data') ? '/var/data/cardxabar_listener' : path.join(repoRoot, 'userbot/cardxabar_listener'));
  return {
    scriptPath,
    pythonBin,
    sessionFile: `${sessionBase}.session`,
    cardxabarSessionFile: `${cardxabarSessionBase}.session`,
  };
}

function runUserbotWebAuth(action: 'send-code' | 'verify-code', payload: Record<string, unknown>): Promise<any> {
  return new Promise((resolve, reject) => {
    const { scriptPath, pythonBin } = resolveUserbotPaths();
    if (!fs.existsSync(scriptPath)) {
      reject(new Error('web_auth.py script not found on server'));
      return;
    }
    const child = spawn(pythonBin, [scriptPath, action], {
      env: process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Telegram javob bermadi (timeout). Qayta urinib ko‘ring.'));
    }, 45000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', () => {
      clearTimeout(timer);
      const lines = stdout
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const lastLine = lines[lines.length - 1] || '';
      try {
        resolve(JSON.parse(lastLine));
      } catch {
        reject(new Error(stderr.trim() || lastLine || 'Userbot auth script failed'));
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

// GET /api/admin/userbot/status
adminRouter.get('/userbot/status', (_req, res) => {
  const { sessionFile, cardxabarSessionFile } = resolveUserbotPaths();
  const apiConfigured = Boolean((process.env.TG_API_ID || '').trim() && (process.env.TG_API_HASH || '').trim());
  const hasSessionString = Boolean((process.env.TG_SESSION_STRING || '').trim());
  const hasSessionFile = fs.existsSync(sessionFile);
  const hasCardxabarSessionString = Boolean((process.env.CARDXABAR_SESSION_STRING || '').trim());
  const hasCardxabarSessionFile = fs.existsSync(cardxabarSessionFile);

  res.json({
    relayerUsername: config.giftRelayerUsername,
    apiConfigured,
    hasSessionString,
    hasSessionFile,
    active: apiConfigured && (hasSessionString || hasSessionFile),
    cardxabar: {
      hasSessionString: hasCardxabarSessionString,
      hasSessionFile: hasCardxabarSessionFile,
      active: apiConfigured && (hasCardxabarSessionString || hasCardxabarSessionFile),
    },
  });
});

// POST /api/admin/userbot/send-code
adminRouter.post('/userbot/send-code', async (req, res) => {
  const phone = String(req.body?.phone || '').trim();
  const target = req.body?.target === 'cardxabar' ? 'cardxabar' : 'relayer';
  if (!phone) {
    res.status(400).json({ error: 'Telefon raqamni kiriting' });
    return;
  }
  try {
    const result = await runUserbotWebAuth('send-code', { phone, target });
    if (!result?.ok) {
      res.status(400).json({ error: result?.error || 'Kod yuborilmadi' });
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Kod yuborishda xato' });
  }
});

// POST /api/admin/userbot/verify-code
adminRouter.post('/userbot/verify-code', async (req, res) => {
  const code = String(req.body?.code || '').trim();
  const password = String(req.body?.password || '').trim();
  const target = req.body?.target === 'cardxabar' ? 'cardxabar' : 'relayer';
  if (!code && !password) {
    res.status(400).json({ error: 'Telegram kodini kiriting' });
    return;
  }
  try {
    const result = await runUserbotWebAuth('verify-code', { code, password, target });
    if (!result?.ok) {
      res.status(400).json({
        error: result?.error || 'Tasdiqlashda xato',
        needsPassword: Boolean(result?.needsPassword),
      });
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Tasdiqlashda xato' });
  }
});
