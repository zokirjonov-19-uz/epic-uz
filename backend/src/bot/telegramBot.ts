import { Bot, InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { upsertTelegramUser } from '../auth/telegramAuth.js';
import { finalizeDeposit } from '../services/tonService.js';

let botInstance: Bot | null = null;

export function getBot(): Bot | null {
  return botInstance;
}

export async function createTelegramStarsInvoice(
  depositId: string,
  starsAmount: number,
  tonCredit: number
): Promise<string | null> {
  if (!botInstance) return null;
  try {
    const link = await botInstance.api.createInvoiceLink(
      `EpicV2 Top-Up (${tonCredit} TON)`,
      `Instant balance deposit: ${starsAmount} Telegram Stars → ${tonCredit} TON`,
      `stars_dep_${depositId}`,
      '', // Empty provider_token for Telegram Stars (XTR)
      'XTR',
      [{ label: `${tonCredit} TON Balance`, amount: Math.round(starsAmount) }]
    );
    return link;
  } catch (err: any) {
    console.error('[Bot] createInvoiceLink error:', err?.message || err);
    return null;
  }
}

export function startTelegramBot(): void {
  if (!config.botToken) {
    console.log('[Bot] BOT_TOKEN not set — running in Mini App / Dev mode without Telegram polling.');
    return;
  }

  const bot = new Bot(config.botToken);
  botInstance = bot;

  bot.command('start', async (ctx) => {
    const from = ctx.from;
    if (!from) return;

    const payload = ctx.match?.trim() || '';
    upsertTelegramUser(
      {
        id: from.id,
        username: from.username,
        first_name: from.first_name,
      },
      payload
    );

    const kb = new InlineKeyboard();
    if (config.publicAppUrl.startsWith('https://')) {
      kb.webApp('🚀 Start', config.publicAppUrl).row();
    }
    kb.url('👥 Community', `https://t.me/${config.channelUsername}`).url(
      '🆘 Support',
      `https://t.me/${config.supportUsername}`
    );

    const welcomeText = [
      '🎉 <b>Welcome to EpicV2</b>',
      '',
      '🆓 Open the Free24 Box every day',
      '🚀 Play Rocket Mode for big wins &amp; rare gifts',
      '⚔️ Battle in PvP Hub — winner takes all',
      '🎁 Open cases and collect gifts',
      '⬆️ Use Upgrades &amp; Crafts',
      '🏆 Climb the leaderboard and win prizes',
      '',
      '👉 <b>Start playing now!</b>',
    ].join('\n');

    await ctx.reply(welcomeText, {
      parse_mode: 'HTML',
      reply_markup: kb,
    });
  });

  bot.command('ref', async (ctx) => {
    if (!ctx.from) return;
    const refLink = `https://t.me/${config.botUsername}?start=ref_${ctx.from.id}`;
    await ctx.reply(
      `🤝 <b>Your Invite Link:</b>\n<code>${refLink}</code>\n\nEarn <b>10%</b> in TON from every friend's deposit!`,
      { parse_mode: 'HTML' }
    );
  });

  // Telegram Stars (XTR) pre-checkout approval
  bot.on('pre_checkout_query', async (ctx) => {
    try {
      await ctx.answerPreCheckoutQuery(true);
    } catch (err: any) {
      console.error('[Bot] pre_checkout_query error:', err?.message || err);
    }
  });

  // Telegram Stars (XTR) successful payment confirmation -> credit user balance
  bot.on('message:successful_payment', async (ctx) => {
    const payment = ctx.message?.successful_payment;
    if (!payment) return;
    const payload = payment.invoice_payload || '';
    if (payload.startsWith('stars_dep_')) {
      const depositId = payload.slice('stars_dep_'.length);
      try {
        const { deposit, user } = finalizeDeposit(
          depositId,
          payment.telegram_payment_charge_id || `xtr_${Date.now()}`
        );
        await ctx.reply(
          `✅ <b>Payment Confirmed!</b>\nCredited <b>+${deposit.amount} TON</b> (${payment.total_amount} Stars).\nNew balance: <b>${user.balance.toFixed(3)} TON</b>`,
          { parse_mode: 'HTML' }
        );
      } catch (err: any) {
        console.error('[Bot] Failed to finalize Stars deposit:', err?.message || err);
      }
    }
  });

  // 1-tap Admin Approve / Reject inline buttons for UZS deposits
  bot.on('callback_query:data', async (ctx) => {
    const fromId = String(ctx.from?.id || '');
    if (!config.adminTelegramIds.includes(fromId)) {
      await ctx.answerCallbackQuery({ text: 'Faqat admin uchun', show_alert: true });
      return;
    }

    const data = ctx.callbackQuery.data || '';
    if (!data.startsWith('uzs_approve:') && !data.startsWith('uzs_reject:')) {
      await ctx.answerCallbackQuery();
      return;
    }

    const action = data.startsWith('uzs_approve:') ? 'approve' : 'reject';
    const depositId = data.split(':')[1] || '';
    const { db, getUserById } = await import('../db/database.js');
    const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId) as any;
    if (!dep) {
      await ctx.answerCallbackQuery({ text: 'Depozit topilmadi', show_alert: true });
      return;
    }
    if (dep.status !== 'pending') {
      await ctx.answerCallbackQuery({ text: `Allaqachon ${dep.status}`, show_alert: true });
      return;
    }

    if (action === 'approve') {
      const { deposit, user } = finalizeDeposit(dep.id, `admin_bot_${Date.now()}`);
      await notifyUserViaBot(
        user.telegram_id,
        `✅ <b>So‘m to‘lovingiz tasdiqlandi!</b>\nBalansingizga <b>+${deposit.amount} TON</b> qo‘shildi.\nYangi balans: <b>${user.balance.toFixed(3)} TON</b>`
      );
      await ctx.answerCallbackQuery({ text: `Tasdiqlandi (+${deposit.amount} TON)!` });
      try {
        await ctx.editMessageReplyMarkup({ reply_markup: undefined });
        await ctx.reply(`✅ <b>Tasdiqlandi:</b> @${user.username} (+${deposit.amount} TON, ${deposit.memo})`, {
          parse_mode: 'HTML',
        });
      } catch {
        // ignore edit errors
      }
      return;
    }

    db.prepare("UPDATE deposits SET status = 'rejected' WHERE id = ?").run(dep.id);
    const user = getUserById(dep.user_id);
    if (user) {
      await notifyUserViaBot(
        user.telegram_id,
        `❌ <b>So‘m (UZS) depozit so‘rovi rad etildi</b> (${dep.memo}). Savollar uchun @${config.supportUsername} ga murojaat qiling.`
      );
    }
    await ctx.answerCallbackQuery({ text: 'Rad etildi' });
    try {
      await ctx.editMessageReplyMarkup({ reply_markup: undefined });
      await ctx.reply(`❌ <b>Rad etildi:</b> ${dep.memo}`, { parse_mode: 'HTML' });
    } catch {
      // ignore
    }
  });

  // Auto-match forwarded @CardXabarBot / @HUMOcardbot messages sent by Admin to @uz_epic_bot
  bot.on('message:text', async (ctx) => {
    const fromId = String(ctx.from?.id || '');
    if (!config.adminTelegramIds.includes(fromId)) return;
    const text = ctx.message?.text || '';
    if (!/UZS|so['‘’`]?m|Perevod na kartu|Popolnenie/i.test(text)) return;

    const { matchAndFinalizeUzsPayment } = await import('../services/cardXabarService.js');
    const result = matchAndFinalizeUzsPayment(text, 'admin_cardxabar_fwd');
    if (result.matched) {
      await ctx.reply(
        `✅ <b>CardXabar tasdiqlandi!</b>\n@${result.username} balansiga <b>+${result.tonAmount} TON</b> (${result.amountUzs?.toLocaleString('en-US')} so‘m) qo‘shildi.`,
        { parse_mode: 'HTML' }
      );
    } else if (result.amountUzs) {
      await ctx.reply(
        `ℹ️ <b>${result.amountUzs.toLocaleString('en-US')} so‘m</b> uchun kutayotgan so‘rov topilmadi.`,
        { parse_mode: 'HTML' }
      );
    }
  });

  bot.catch((err) => {
    console.error('[Bot] Error:', err.message);
  });

  bot
    .start({
      onStart: async (botInfo) => {
        console.log(`[Bot] Started as @${botInfo.username}`);
        if (config.publicAppUrl.startsWith('https://')) {
          try {
            await bot.api.setChatMenuButton({
              menu_button: {
                type: 'web_app',
                text: 'start',
                web_app: { url: config.publicAppUrl },
              },
            });
            console.log(`[Bot] Menu Button set to ${config.publicAppUrl}`);
          } catch (err: any) {
            console.warn('[Bot] Could not set Menu Button:', err?.message || err);
          }
        }
      },
    })
    .catch((err) => {
      console.error('[Bot] Failed to start polling:', err?.message || err);
    });
}

export async function notifyUserViaBot(telegramId: string, htmlMessage: string): Promise<void> {
  if (!botInstance) return;
  try {
    await botInstance.api.sendMessage(telegramId, htmlMessage, { parse_mode: 'HTML' });
  } catch {
    // Ignore if user blocked bot or bot not started
  }
}

export async function notifyAdminUzsDeposit(
  adminTelegramId: string,
  depositId: string,
  tonAmount: number,
  htmlMessage: string
): Promise<void> {
  if (!botInstance) return;
  try {
    const kb = new InlineKeyboard()
      .text(`✅ Tasdiqlash (+${tonAmount} TON)`, `uzs_approve:${depositId}`)
      .text('❌ Rad etish', `uzs_reject:${depositId}`);
    await botInstance.api.sendMessage(adminTelegramId, htmlMessage, {
      parse_mode: 'HTML',
      reply_markup: kb,
    });
  } catch {
    // Ignore if admin hasn't started bot
  }
}
