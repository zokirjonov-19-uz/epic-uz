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
      `Epic Gift Top-Up (${tonCredit} TON)`,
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
      kb.webApp('Open Epic Gift', config.publicAppUrl).row();
    }
    kb.url('Official Channel', `https://t.me/${config.channelUsername}`)
      .url('Deposit Gifts', `https://t.me/${config.giftRelayerUsername}`)
      .row()
      .url('Support', `https://t.me/${config.supportUsername}`);

    const welcomeText = [
      '<b>Welcome to Epic Gift!</b>',
      '',
      'Open exclusive NFT Gift Boxes, compete in <b>Rocket</b>, <b>PvP Jackpot</b>, <b>TvT Ice vs Fire</b>, <b>Race</b>, <b>Upgrade</b>, <b>Mines</b>, <b>Spins</b>, <b>Plinko</b>, <b>Dice</b> &amp; <b>Crafts</b>!',
      '',
      '<b>Global Leaderboard:</b> 250 prize places',
      '<b>PvP Leaderboard:</b> 25 prize places',
      '',
      'Tap <b>Open Epic Gift</b> below to start playing now:',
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
      `<b>Your Invite Link:</b>\n<code>${refLink}</code>\n\nEarn <b>10%</b> in TON from every friend's deposit!`,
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
          `<b>Payment Confirmed!</b>\nCredited <b>+${deposit.amount} TON</b> (${payment.total_amount} Stars).\nNew balance: <b>${user.balance.toFixed(3)} TON</b>`,
          { parse_mode: 'HTML' }
        );
      } catch (err: any) {
        console.error('[Bot] Failed to finalize Stars deposit:', err?.message || err);
      }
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
                text: 'Open App',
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
