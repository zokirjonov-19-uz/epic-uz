import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { authMiddleware, type AuthedRequest } from '../auth/telegramAuth.js';
import { config } from '../config.js';
import { db, adjustUserBalance, getSetting, getUserById, roundTon } from '../db/database.js';
import {
  getAllCases,
  getAllGifts,
  getCaseWithItems,
  getRecentLiveDrops,
  getUserInventory,
  openCaseForUser,
} from '../services/giftCatalog.js';
import { createTonDepositIntent, finalizeDeposit, verifyDepositOnChain } from '../services/tonService.js';
import {
  calculateTonFromStars,
  checkCryptoBotInvoicePaid,
  createCryptoBotInvoice,
  refreshLivePaymentRates,
} from '../services/paymentRatesService.js';
import { allocateUniqueUzsAmount } from '../services/cardXabarService.js';
import { createTelegramStarsInvoice, notifyAdminUzsDeposit, notifyUserViaBot } from '../bot/telegramBot.js';

export const apiRouter = Router();

apiRouter.use(authMiddleware);

// GET /api/me
apiRouter.get('/me', (req: AuthedRequest, res) => {
  const user = getUserById(req.user!.id)!;
  const inventory = getUserInventory(user.id);
  const invitedCount = (
    db.prepare('SELECT COUNT(*) as c FROM users WHERE referred_by = ?').get(user.id) as { c: number }
  ).c;

  res.json({
    user: {
      id: user.id,
      telegramId: user.telegram_id,
      username: user.username,
      firstName: user.first_name,
      photoUrl: user.photo_url,
      balance: roundTon(user.balance),
      points: user.points,
      pvpPoints: user.pvp_points,
      referralEarnings: roundTon(user.referral_earnings),
      invitedCount,
      free24LastClaim: user.free24_last_claim,
      free24NextClaimAt: user.free24_last_claim ? user.free24_last_claim + 24 * 60 * 60 * 1000 : 0,
      freeBoxUnlocked: user.free_box_unlocked,
      isAdmin: Boolean(user.is_admin),
      tonWallet: user.ton_wallet,
    },
    inventoryCount: inventory.length,
    config: {
      botUsername: config.botUsername,
      channelUsername: config.channelUsername,
      supportUsername: config.supportUsername,
      giftRelayerUsername: config.giftRelayerUsername,
      tonWalletAddress: config.tonWalletAddress,
      allowDevAuth: config.allowDevAuth,
      sellBackPct: parseFloat(getSetting('sell_back_pct', '95')) || 95,
      referralCommissionPct: parseFloat(getSetting('referral_commission_pct', '10')) || 10,
    },
  });
});

// GET /api/live-drops
apiRouter.get('/live-drops', (_req, res) => {
  res.json({ drops: getRecentLiveDrops(25) });
});

// GET /api/gifts
apiRouter.get('/gifts', (_req, res) => {
  res.json({
    gifts: getAllGifts().filter(
      (g) => !g.is_balance_reward && !g.id.startsWith('themed_') && !g.id.startsWith('tierbal_')
    ),
  });
});

// GET /api/cases
apiRouter.get('/cases', (_req, res) => {
  res.json({ cases: getAllCases(false) });
});

// GET /api/cases/:id
apiRouter.get('/cases/:id', (req, res) => {
  const found = getCaseWithItems(req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Case not found' });
    return;
  }
  const topDrops = db
    .prepare(
      `
      SELECT ld.id, ld.username, ld.price, ld.created_at, g.name, g.skin, g.icon_key, g.rarity, g.bg_color
      FROM live_drops ld
      JOIN gifts g ON g.id = ld.gift_id
      WHERE ld.case_id = ?
      ORDER BY ld.price DESC, ld.created_at DESC
      LIMIT 6
    `
    )
    .all(found.caseData.id);

  res.json({
    caseData: found.caseData,
    items: found.items,
    topDrops,
  });
});

// POST /api/cases/:id/open
apiRouter.post('/cases/:id/open', (req: AuthedRequest, res) => {
  try {
    const result = openCaseForUser(req.user!.id, String(req.params.id));
    res.json(result);
  } catch (err: any) {
    const msg = err?.message || 'Failed to open case';
    if (msg.startsWith('COOLDOWN:')) {
      res.status(429).json({ error: 'Daily box already claimed', remainingMs: Number(msg.split(':')[1]) });
      return;
    }
    res.status(400).json({ error: msg });
  }
});

// GET /api/backpack
apiRouter.get('/backpack', (req: AuthedRequest, res) => {
  const items = getUserInventory(req.user!.id);
  const withdrawals = db
    .prepare(
      `
      SELECT w.*, g.name as gift_name, g.skin as gift_skin, g.price as gift_price, g.icon_key
      FROM withdrawals w
      JOIN gifts g ON g.id = w.gift_id
      WHERE w.user_id = ?
      ORDER BY w.created_at DESC
      LIMIT 30
    `
    )
    .all(req.user!.id);
  const totalValue = roundTon((items as any[]).reduce((sum, i) => sum + Number(i.price || 0), 0));
  res.json({
    items,
    withdrawals,
    totalValue,
    sellBackPct: parseFloat(getSetting('sell_back_pct', '95')) || 95,
    giftRelayerUsername: config.giftRelayerUsername,
  });
});

// POST /api/backpack/sell
apiRouter.post('/backpack/sell', (req: AuthedRequest, res) => {
  const { inventoryIds } = req.body as { inventoryIds?: string[] };
  if (!Array.isArray(inventoryIds) || inventoryIds.length === 0) {
    res.status(400).json({ error: 'Select at least one gift to sell' });
    return;
  }

  const sellPct = parseFloat(getSetting('sell_back_pct', '95')) || 95;
  try {
    const result = db.transaction(() => {
      let totalCredit = 0;
      let soldCount = 0;
      for (const invId of inventoryIds) {
        const row = db
          .prepare(
            `
            SELECT ui.id, ui.status, g.price
            FROM user_inventory ui
            JOIN gifts g ON g.id = ui.gift_id
            WHERE ui.id = ? AND ui.user_id = ? AND ui.status = 'available'
          `
          )
          .get(invId, req.user!.id) as { id: string; status: string; price: number } | undefined;
        if (!row) continue;
        db.prepare("UPDATE user_inventory SET status = 'sold' WHERE id = ?").run(row.id);
        totalCredit += (row.price * sellPct) / 100;
        soldCount++;
      }
      if (soldCount === 0) throw new Error('No available gifts matched');
      const credited = roundTon(totalCredit);
      const user = adjustUserBalance(req.user!.id, credited, 0, 0);
      return { soldCount, credited, balance: user.balance };
    })();

    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Sell failed' });
  }
});

// POST /api/backpack/withdraw
apiRouter.post('/backpack/withdraw', (req: AuthedRequest, res) => {
  const { inventoryId, targetUsername } = req.body as { inventoryId?: string; targetUsername?: string };
  if (!inventoryId) {
    res.status(400).json({ error: 'inventoryId is required' });
    return;
  }

  try {
    const user = getUserById(req.user!.id)!;
    const withdrawal = db.transaction(() => {
      const inv = db
        .prepare(
          `
          SELECT ui.id, ui.gift_id, g.name, g.price
          FROM user_inventory ui
          JOIN gifts g ON g.id = ui.gift_id
          WHERE ui.id = ? AND ui.user_id = ? AND ui.status = 'available'
        `
        )
        .get(inventoryId, user.id) as { id: string; gift_id: string; name: string; price: number } | undefined;

      if (!inv) throw new Error('Gift not found or already withdrawn');

      db.prepare("UPDATE user_inventory SET status = 'withdraw_pending' WHERE id = ?").run(inv.id);
      const id = uuidv4();
      const now = Date.now();
      const cleanUser = (targetUsername || user.username || '').replace(/^@/, '');

      db.prepare(
        `
        INSERT INTO withdrawals (id, user_id, inventory_id, gift_id, target_telegram_id, target_username, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `
      ).run(id, user.id, inv.id, inv.gift_id, user.telegram_id, cleanUser, now, now);

      return { id, giftName: inv.name, status: 'pending', targetUsername: cleanUser };
    })();

    notifyUserViaBot(
      user.telegram_id,
      `📦 <b>Withdrawal Requested</b>\nGift: <b>${withdrawal.giftName}</b>\nStatus: Queued for @${config.giftRelayerUsername} delivery.`
    );

    res.json({ withdrawal });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Withdraw failed' });
  }
});

// POST /api/backpack/withdraw/cancel — allow user to cancel their own pending withdrawal
apiRouter.post('/backpack/withdraw/cancel', (req: AuthedRequest, res) => {
  const { withdrawalId, inventoryId } = (req.body || {}) as {
    withdrawalId?: string;
    inventoryId?: string;
  };
  if (!withdrawalId && !inventoryId) {
    res.status(400).json({ error: 'withdrawalId yoki inventoryId kerak' });
    return;
  }

  try {
    const user = getUserById(req.user!.id)!;
    const cancelled = db.transaction(() => {
      const row = (withdrawalId
        ? db
            .prepare(
              `
              SELECT w.id, w.inventory_id, w.status, g.name as gift_name
              FROM withdrawals w
              JOIN gifts g ON g.id = w.gift_id
              WHERE w.id = ? AND w.user_id = ?
            `
            )
            .get(withdrawalId, user.id)
        : db
            .prepare(
              `
              SELECT w.id, w.inventory_id, w.status, g.name as gift_name
              FROM withdrawals w
              JOIN gifts g ON g.id = w.gift_id
              WHERE w.inventory_id = ? AND w.user_id = ? AND w.status = 'pending'
              ORDER BY w.created_at DESC
              LIMIT 1
            `
            )
            .get(inventoryId, user.id)) as
        | { id: string; inventory_id: string; status: string; gift_name: string }
        | undefined;

      if (!row) {
        throw new Error('Yechib olish arizasi topilmadi');
      }
      if (row.status !== 'pending') {
        throw new Error('Faqat pending holatidagi arizani bekor qilish mumkin');
      }

      const now = Date.now();
      const upd = db
        .prepare("UPDATE withdrawals SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = 'pending'")
        .run(now, row.id);
      if (upd.changes === 0) {
        throw new Error('Ariza allaqachon qayta ishlangan');
      }

      db.prepare("UPDATE user_inventory SET status = 'available' WHERE id = ? AND user_id = ? AND status = 'withdraw_pending'").run(
        row.inventory_id,
        user.id
      );

      return { id: row.id, inventoryId: row.inventory_id, giftName: row.gift_name };
    })();

    notifyUserViaBot(
      user.telegram_id,
      `↩️ <b>Yechib olish bekor qilindi</b>\nGift: <b>${cancelled.giftName}</b> Backpack'ga qaytarildi.`
    );

    res.json({ ok: true, cancelled });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Bekor qilishda xato' });
  }
});

// POST /api/deposit/intent
apiRouter.post('/deposit/intent', (req: AuthedRequest, res) => {
  const { amount, walletAddress } = req.body as { amount?: number; walletAddress?: string };
  const numAmount = Number(amount);
  if (!numAmount || numAmount < 0.05 || numAmount > 10000) {
    res.status(400).json({ error: 'Amount must be between 0.05 and 10,000 TON' });
    return;
  }
  const intent = createTonDepositIntent(req.user!.id, numAmount, walletAddress || '');
  res.json({ intent });
});

// GET /api/deposit/rates (Live Fragment Stars + 17% commission, TON->UZS rate, UZS card, CryptoBot status)
apiRouter.get('/deposit/rates', async (_req, res) => {
  const rates = await refreshLivePaymentRates(false);
  res.json({ rates });
});

// POST /api/deposit/stars-intent (Telegram Stars XTR payment priced live via Fragment + 17% commission)
apiRouter.post('/deposit/stars-intent', async (req: AuthedRequest, res) => {
  const stars = Math.round(Number(req.body?.stars || 0));
  if (!stars || stars < 10 || stars > 100000) {
    res.status(400).json({ error: 'Stars amount must be between 10 and 100,000' });
    return;
  }
  await refreshLivePaymentRates(false);
  const calc = calculateTonFromStars(stars);
  const tonAmount = calc.tonAmount;
  const id = uuidv4();
  const memo = `XTR-${req.user!.id}-${id.slice(0, 6).toUpperCase()}`;

  db.prepare(`
    INSERT INTO deposits (id, user_id, amount, currency, memo, wallet_address, status, created_at)
    VALUES (?, ?, ?, 'XTR', ?, 'telegram_stars', 'pending', ?)
  `).run(id, req.user!.id, tonAmount, memo, Date.now());

  const invoiceUrl = await createTelegramStarsInvoice(id, stars, tonAmount);
  res.json({
    intent: {
      id,
      stars,
      tonAmount,
      fragmentTon: calc.fragmentTon,
      commissionPct: calc.commissionPct,
      effectiveStarsPerTon: calc.effectiveStarsPerTon,
      currency: 'XTR',
      invoiceUrl,
      memo,
    },
  });
});

// POST /api/deposit/cryptobot-intent (@CryptoBot / Crypto Pay API)
apiRouter.post('/deposit/cryptobot-intent', async (req: AuthedRequest, res) => {
  const tonAmount = roundTon(Number(req.body?.amount || 0));
  const asset = String(req.body?.asset || 'TON').toUpperCase();
  if (!tonAmount || tonAmount < 0.1 || tonAmount > 10000) {
    res.status(400).json({ error: 'Miqdor 0.1 dan 10,000 TON gacha bo‘lishi kerak' });
    return;
  }
  if (!['TON', 'USDT'].includes(asset)) {
    res.status(400).json({ error: 'Qo‘llab-quvvatlanadigan valyutalar: TON, USDT' });
    return;
  }

  try {
    await refreshLivePaymentRates(false);
    const id = uuidv4();
    const inv = await createCryptoBotInvoice({
      depositId: id,
      tonAmount,
      asset,
    });
    const memo = `CB-${inv.invoiceId}`;
    db.prepare(`
      INSERT INTO deposits (id, user_id, amount, currency, memo, wallet_address, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'cryptobot', 'pending', ?)
    `).run(id, req.user!.id, tonAmount, `CB_${asset}`, memo, Date.now());

    res.json({
      intent: {
        id,
        invoiceId: inv.invoiceId,
        tonAmount,
        payAmount: inv.amount,
        asset: inv.asset,
        payUrl: inv.payUrl,
        miniAppUrl: inv.miniAppUrl,
        memo,
      },
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'CryptoBot xatoligi' });
  }
});

// POST /api/deposit/cryptobot/:id/verify
apiRouter.post('/deposit/cryptobot/:id/verify', async (req: AuthedRequest, res) => {
  const dep = db
    .prepare('SELECT * FROM deposits WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id) as any;
  if (!dep) {
    res.status(404).json({ error: 'Deposit topilmadi' });
    return;
  }
  if (dep.status === 'confirmed') {
    const user = getUserById(req.user!.id)!;
    res.json({ verified: true, balance: roundTon(user.balance) });
    return;
  }
  const invoiceId = parseInt(String(dep.memo || '').replace(/^CB-/, ''), 10);
  if (!invoiceId) {
    res.status(400).json({ error: 'CryptoBot invoice ID topilmadi' });
    return;
  }
  try {
    const check = await checkCryptoBotInvoicePaid(invoiceId);
    if (!check.paid) {
      res.json({ verified: false, status: check.status, error: 'To‘lov hali tasdiqlanmadi. CryptoBot’da to‘lab qayta bosing.' });
      return;
    }
    const { user } = finalizeDeposit(dep.id, `cryptobot_${invoiceId}`);
    res.json({ verified: true, balance: roundTon(user.balance) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Tekshirishda xato' });
  }
});

// POST /api/deposit/uzs-intent (So'm — Uzcard / Humo card transfer with live TON->UZS rate & Admin approval)
apiRouter.post('/deposit/uzs-intent', async (req: AuthedRequest, res) => {
  const tonAmount = roundTon(Number(req.body?.amount || 0));
  const note = String(req.body?.note || '').trim().slice(0, 140);
  if (!tonAmount || tonAmount < 0.5 || tonAmount > 5000) {
    res.status(400).json({ error: 'So‘mda eng kam to‘ldirish 0.5 TON (maksimum 5,000 TON)' });
    return;
  }

  const rates = await refreshLivePaymentRates(false);
  if (!rates.uzsCardNumber) {
    res.status(400).json({ error: 'Admin hali Uzcard/Humo karta raqamini kiritmagan' });
    return;
  }

  const baseUzs = Math.round(tonAmount * rates.effectiveTonUzs);
  const uzsAmount = allocateUniqueUzsAmount(baseUzs);
  const id = uuidv4();
  const code = `UZS-${Math.floor(1000 + Math.random() * 9000)}`;
  const metaText = `${uzsAmount.toLocaleString('en-US')} UZS${note ? ` | ${note}` : ''}`;

  db.prepare(`
    INSERT INTO deposits (id, user_id, amount, currency, memo, wallet_address, status, created_at)
    VALUES (?, ?, ?, 'UZS', ?, ?, 'pending', ?)
  `).run(id, req.user!.id, tonAmount, code, metaText, Date.now());

  const user = getUserById(req.user!.id)!;
  // Notify all admins immediately via Telegram Bot with 1-tap Approve / Reject buttons
  for (const adminTgId of config.adminTelegramIds) {
    notifyAdminUzsDeposit(
      adminTgId,
      id,
      tonAmount,
      `💳 <b>Yangi So‘m (UZS) depozit so‘rovi!</b>\n` +
        `👤 User: @${user.username} (#${user.telegram_id})\n` +
        `💎 Miqdor: <b>${tonAmount} TON</b>\n` +
        `💵 Aniq summa: <b>${uzsAmount.toLocaleString('en-US')} so‘m</b>\n` +
        `🔖 Kod: <code>${code}</code>\n` +
        (note ? `📝 Izoh: ${note}\n` : '') +
        `\n<i>@CardXabarBot xabarini shu chatga forward qilsangiz yoki pastdagi tugmani bossangiz darhol tasdiqlanadi.</i>`
    );
  }

  res.json({
    intent: {
      id,
      tonAmount,
      uzsAmount,
      effectiveTonUzs: rates.effectiveTonUzs,
      code,
      cardNumber: rates.uzsCardNumber,
      cardHolder: rates.uzsCardHolder,
    },
  });
});

// GET /api/deposit/:id/status (allows frontend to check auto-confirmed UZS / Stars / CryptoBot deposits)
apiRouter.get('/deposit/:id/status', (req: AuthedRequest, res) => {
  const dep = db
    .prepare('SELECT id, amount, currency, status, memo FROM deposits WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id) as any;
  if (!dep) {
    res.status(404).json({ error: 'Deposit not found' });
    return;
  }
  const user = getUserById(req.user!.id)!;
  res.json({
    id: dep.id,
    status: dep.status,
    confirmed: dep.status === 'confirmed',
    amount: dep.amount,
    balance: roundTon(user.balance),
  });
});

// POST /api/deposit/:id/verify
apiRouter.post('/deposit/:id/verify', async (req: AuthedRequest, res) => {
  const result = await verifyDepositOnChain(String(req.params.id));
  const user = getUserById(req.user!.id)!;
  res.json({ ...result, balance: roundTon(user.balance) });
});

// POST /api/deposit/:id/dev-confirm (works when ALLOW_DEV_AUTH=true or admin)
apiRouter.post('/deposit/:id/dev-confirm', (req: AuthedRequest, res) => {
  if (!config.allowDevAuth && !req.user!.is_admin) {
    res.status(403).json({ error: 'Test deposit confirmation disabled in production' });
    return;
  }
  try {
    const { deposit, user } = finalizeDeposit(String(req.params.id), `dev_ton_${Date.now()}`);
    res.json({ deposit, balance: roundTon(user.balance) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Confirm failed' });
  }
});

// GET /api/deposits
apiRouter.get('/deposits', (req: AuthedRequest, res) => {
  const deposits = db
    .prepare('SELECT * FROM deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(req.user!.id);
  res.json({ deposits });
});

// GET /api/invite
apiRouter.get('/invite', (req: AuthedRequest, res) => {
  const user = getUserById(req.user!.id)!;
  const referrals = db
    .prepare(
      `
      SELECT id, username, first_name, points, created_at,
             COALESCE((SELECT SUM(amount) FROM deposits d WHERE d.user_id = users.id AND d.status = 'confirmed'), 0) as total_deposited
      FROM users
      WHERE referred_by = ?
      ORDER BY created_at DESC
      LIMIT 50
    `
    )
    .all(user.id);

  res.json({
    inviteLink: `https://t.me/${config.botUsername}?start=ref_${user.telegram_id}`,
    commissionPct: parseFloat(getSetting('referral_commission_pct', '10')) || 10,
    totalInvited: referrals.length,
    totalEarnings: roundTon(user.referral_earnings),
    referrals,
  });
});

// GET /api/earn
apiRouter.get('/earn', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const tasks = db.prepare('SELECT * FROM tasks WHERE active = 1').all() as any[];
  const completedRows = db
    .prepare('SELECT task_id FROM user_tasks WHERE user_id = ?')
    .all(userId) as Array<{ task_id: string }>;
  const completedSet = new Set(completedRows.map((r) => r.task_id));

  const invitedCount = (
    db.prepare('SELECT COUNT(*) as c FROM users WHERE referred_by = ?').get(userId) as { c: number }
  ).c;
  const casesOpened = (
    db.prepare("SELECT COUNT(*) as c FROM game_history WHERE user_id = ? AND game_type = 'case'").get(userId) as {
      c: number;
    }
  ).c;
  const gamesPlayed = (
    db.prepare("SELECT COUNT(*) as c FROM game_history WHERE user_id = ? AND game_type != 'case'").get(userId) as {
      c: number;
    }
  ).c;

  const enriched = tasks.map((t) => {
    let progress = 0;
    if (t.task_type === 'invite') progress = invitedCount;
    else if (t.task_type === 'open_cases') progress = casesOpened;
    else if (t.task_type === 'play_games') progress = gamesPlayed;
    else if (t.task_type === 'channel') progress = completedSet.has(t.id) ? 1 : 0;

    return {
      ...t,
      progress: Math.min(progress, t.target_count),
      completed: completedSet.has(t.id),
      canClaim: !completedSet.has(t.id) && (t.task_type === 'channel' || progress >= t.target_count),
    };
  });

  res.json({ tasks: enriched });
});

// POST /api/earn/tasks/:id/claim
apiRouter.post('/earn/tasks/:id/claim', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND active = 1').get(req.params.id) as any;
  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const already = db
    .prepare('SELECT 1 FROM user_tasks WHERE user_id = ? AND task_id = ?')
    .get(userId, task.id);
  if (already) {
    res.status(400).json({ error: 'Task already claimed' });
    return;
  }

  // Verify count-based tasks
  if (task.task_type === 'invite') {
    const c = (db.prepare('SELECT COUNT(*) as c FROM users WHERE referred_by = ?').get(userId) as { c: number }).c;
    if (c < task.target_count) {
      res.status(400).json({ error: `Invite ${task.target_count} friends first (${c}/${task.target_count})` });
      return;
    }
  } else if (task.task_type === 'open_cases') {
    const c = (
      db.prepare("SELECT COUNT(*) as c FROM game_history WHERE user_id = ? AND game_type = 'case'").get(userId) as {
        c: number;
      }
    ).c;
    if (c < task.target_count) {
      res.status(400).json({ error: `Open ${task.target_count} cases first (${c}/${task.target_count})` });
      return;
    }
  } else if (task.task_type === 'play_games') {
    const c = (
      db.prepare("SELECT COUNT(*) as c FROM game_history WHERE user_id = ? AND game_type != 'case'").get(userId) as {
        c: number;
      }
    ).c;
    if (c < task.target_count) {
      res.status(400).json({ error: `Play ${task.target_count} games first (${c}/${task.target_count})` });
      return;
    }
  }

  const updated = db.transaction(() => {
    db.prepare('INSERT INTO user_tasks (user_id, task_id, completed_at) VALUES (?, ?, ?)').run(
      userId,
      task.id,
      Date.now()
    );
    return adjustUserBalance(userId, task.reward_ton, task.reward_points, 0);
  })();

  res.json({
    claimed: true,
    rewardTon: task.reward_ton,
    rewardPoints: task.reward_points,
    balance: roundTon(updated.balance),
  });
});

// POST /api/earn/promocode
apiRouter.post('/earn/promocode', (req: AuthedRequest, res) => {
  const rawCode = String(req.body?.code || '').trim().toUpperCase();
  if (!rawCode) {
    res.status(400).json({ error: 'Enter a promocode' });
    return;
  }

  try {
    const result = db.transaction(() => {
      const promo = db.prepare('SELECT * FROM promocodes WHERE code = ? AND active = 1').get(rawCode) as any;
      if (!promo) throw new Error('Invalid or expired promocode');
      if (promo.used_count >= promo.max_uses) throw new Error('Promocode usage limit reached');

      const claimed = db
        .prepare('SELECT 1 FROM promocode_claims WHERE code = ? AND user_id = ?')
        .get(rawCode, req.user!.id);
      if (claimed) throw new Error('You already activated this promocode');

      db.prepare('INSERT INTO promocode_claims (code, user_id, claimed_at) VALUES (?, ?, ?)').run(
        rawCode,
        req.user!.id,
        Date.now()
      );
      db.prepare('UPDATE promocodes SET used_count = used_count + 1 WHERE code = ?').run(rawCode);

      let rewardMessage = '';
      if (promo.reward_type === 'balance') {
        const amt = parseFloat(promo.reward_value) || 0;
        adjustUserBalance(req.user!.id, amt, 100, 0);
        rewardMessage = `+${amt} TON added to your balance!`;
      } else if (promo.reward_type === 'free_box') {
        const cnt = parseInt(promo.reward_value, 10) || 1;
        db.prepare('UPDATE users SET free_box_unlocked = free_box_unlocked + ? WHERE id = ?').run(cnt, req.user!.id);
        rewardMessage = `Unlocked ${cnt} Free Box spin!`;
      } else if (promo.reward_type === 'gift') {
        db.prepare(
          "INSERT INTO user_inventory (id, user_id, gift_id, status, source, created_at) VALUES (?, ?, ?, 'available', 'promo', ?)"
        ).run(uuidv4(), req.user!.id, promo.reward_value, Date.now());
        rewardMessage = `Gift added to your Backpack!`;
      }

      const user = getUserById(req.user!.id)!;
      return {
        message: rewardMessage,
        balance: roundTon(user.balance),
        freeBoxUnlocked: user.free_box_unlocked,
      };
    })();

    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to redeem promocode' });
  }
});

// GET /api/leaderboard?type=global|pvp
apiRouter.get('/leaderboard', (req: AuthedRequest, res) => {
  const type = req.query.type === 'pvp' ? 'pvp' : 'global';
  const col = type === 'pvp' ? 'pvp_points' : 'points';
  const endsAtKey = type === 'pvp' ? 'pvp_leaderboard_ends_at' : 'leaderboard_ends_at';

  const top = db
    .prepare(
      `
      SELECT id, username, first_name, photo_url, ${col} as score
      FROM users
      WHERE is_banned = 0
      ORDER BY ${col} DESC
      LIMIT 50
    `
    )
    .all() as any[];

  const me = getUserById(req.user!.id)!;
  const myScore = type === 'pvp' ? me.pvp_points : me.points;
  const rankRow = db
    .prepare(`SELECT COUNT(*) + 1 as rank FROM users WHERE is_banned = 0 AND ${col} > ?`)
    .get(myScore) as { rank: number };

  const prizeGifts =
    type === 'pvp'
      ? [
          { rank: 1, name: 'Resistance Dog', icon_key: 'resistance_dog', price: 4861.28 },
          { rank: 2, name: 'Heart Locket', icon_key: 'heart_locket', price: 295.0 },
          { rank: 3, name: 'Scared Cat', icon_key: 'scared_cat', price: 579.87 },
        ]
      : [
          { rank: 1, name: 'Plush Pepe', icon_key: 'pepe', price: 5400.0 },
          { rank: 2, name: 'Mighty Arm', icon_key: 'mighty_arm', price: 3493.29 },
          { rank: 3, name: 'Precious Peach', icon_key: 'peach', price: 1630.78 },
        ];

  res.json({
    type,
    endsAt: Number(getSetting(endsAtKey, String(Date.now() + 86400000 * 6))),
    prizesCount: type === 'pvp' ? 25 : 250,
    prizeGifts,
    players: top.map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      username: p.username,
      firstName: p.first_name,
      score: p.score,
      prizeIcon: prizeGifts[idx]?.icon_key || (idx < 10 ? 'diamond_ring' : 'money_pot'),
    })),
    me: {
      rank: rankRow.rank,
      username: me.username,
      score: myScore,
    },
  });
});
