import { config } from '../config.js';
import { db, getSetting, getUserById } from '../db/database.js';
import { finalizeDeposit } from './tonService.js';
import { notifyUserViaBot } from '../bot/telegramBot.js';

export interface ParsedCardXabar {
  amountUzs: number;
  cardLast4: string;
  isIncoming: boolean;
}

/**
 * Parses Uzcard @CardXabarBot & @HUMOcardbot incoming transfer messages.
 * Example (@CardXabarBot):
 *   🟢 Perevod na kartu
 *   ➕ 20 000.00 UZS
 *   💳 ***7394
 *   📍 TBC EDIN EPOS H2U, UZ
 *   🕒 18.12.26 12:55
 *   💵 21 031.16 UZS
 */
export function parseCardXabarMessage(text: string): ParsedCardXabar | null {
  if (!text || typeof text !== 'string') return null;

  // Reject outgoing payments explicitly (🔴 Platezh / Spisanie / Oplata / ➖)
  const isOutgoing =
    /🔴|➖|\b(platezh|oplata|spisanie|yechildi|chiqim|pokupka)\b/i.test(text) &&
    !/🟢|➕|\b(perevod na kartu|popolnenie|kirim|tushum|zachislenie)\b/i.test(text);
  if (isOutgoing) return null;

  const isIncoming =
    /🟢|➕|\b(perevod na kartu|popolnenie|kirim|tushum|zachislenie|postuplenie)\b/i.test(text);
  if (!isIncoming) return null;

  // Extract incoming amount on the ➕ line first (so we never confuse it with the 💵 balance line)
  let amountMatch = text.match(/(?:➕|\+)\s*([0-9][0-9\s.,]*)\s*(?:UZS|so['‘’`]?m|sum)/i);
  if (!amountMatch) {
    // Fallback: first UZS amount before 💵
    const beforeBalance = text.split('💵')[0] || text;
    amountMatch = beforeBalance.match(/([0-9][0-9\s.,]*)\s*(?:UZS|so['‘’`]?m|sum)/i);
  }
  if (!amountMatch) return null;

  const cleaned = amountMatch[1].replace(/\s+/g, '').replace(/,(?=\d{2}$)/, '.').replace(/,/g, '');
  const amountUzs = Math.round(parseFloat(cleaned));
  if (!Number.isFinite(amountUzs) || amountUzs < 100) return null;

  // Extract card last 4 digits (e.g. "***7394", "*7394", "••7394")
  const cardMatch = text.match(/(?:\*+|•+)\s*(\d{4})\b/);
  const cardLast4 = cardMatch ? cardMatch[1] : '';

  return { amountUzs, cardLast4, isIncoming: true };
}

/**
 * Generates a unique exact UZS amount (adding +1..+199 so'm) not currently used
 * by any pending UZS deposit in the last 45 minutes, enabling 100% automatic matching.
 */
export function allocateUniqueUzsAmount(baseUzs: number): number {
  const cutoff = Date.now() - 45 * 60 * 1000;
  const rows = db
    .prepare("SELECT wallet_address FROM deposits WHERE currency = 'UZS' AND status = 'pending' AND created_at > ?")
    .all(cutoff) as Array<{ wallet_address: string }>;

  const used = new Set<number>();
  for (const r of rows) {
    const m = String(r.wallet_address || '').match(/^([0-9,]+)\s*UZS/i);
    if (m) {
      used.add(parseInt(m[1].replace(/,/g, ''), 10));
    }
  }

  // Always add at least +1..+99 random offset so two identical 1 TON requests never collide
  const startOffset = 1 + Math.floor(Math.random() * 89);
  for (let i = 0; i < 200; i++) {
    const candidate = Math.round(baseUzs) + ((startOffset + i) % 199) + 1;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return Math.round(baseUzs) + Math.floor(Math.random() * 900) + 100;
}

/**
 * Matches a parsed @CardXabarBot / @HUMOcardbot incoming transfer against pending UZS deposits
 * and automatically credits the user's TON balance.
 */
export function matchAndFinalizeUzsPayment(
  text: string,
  sourceTag = 'cardxabar'
): { matched: boolean; reason?: string; depositId?: string; amountUzs?: number; tonAmount?: number; username?: string } {
  const parsed = parseCardXabarMessage(text);
  if (!parsed) {
    return { matched: false, reason: 'Not an incoming UZS transfer notification' };
  }

  // If Admin configured a card number, verify last 4 digits match when present in CardXabar text
  const configuredCard = getSetting('uzs_card_number', process.env.UZS_CARD_NUMBER || '').replace(/\D/g, '');
  if (configuredCard.length >= 4 && parsed.cardLast4) {
    const expectedLast4 = configuredCard.slice(-4);
    if (parsed.cardLast4 !== expectedLast4) {
      return {
        matched: false,
        reason: `Card mismatch (got ***${parsed.cardLast4}, expected ***${expectedLast4})`,
      };
    }
  }

  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  const pending = db
    .prepare(
      "SELECT * FROM deposits WHERE currency = 'UZS' AND status = 'pending' AND created_at > ? ORDER BY created_at DESC"
    )
    .all(cutoff) as any[];

  let matchedDep: any = null;
  for (const dep of pending) {
    const m = String(dep.wallet_address || '').match(/^([0-9,]+)\s*UZS/i);
    if (!m) continue;
    const expectedUzs = parseInt(m[1].replace(/,/g, ''), 10);
    if (expectedUzs === parsed.amountUzs) {
      matchedDep = dep;
      break;
    }
  }

  if (!matchedDep) {
    return {
      matched: false,
      amountUzs: parsed.amountUzs,
      reason: `No pending UZS deposit found for ${parsed.amountUzs.toLocaleString('en-US')} UZS`,
    };
  }

  const { deposit, user } = finalizeDeposit(matchedDep.id, `${sourceTag}_${parsed.amountUzs}_${Date.now()}`);

  notifyUserViaBot(
    user.telegram_id,
    `✅ <b>So‘m to‘lovingiz avtomatik tasdiqlandi!</b>\n` +
      `💵 Tushum: <b>${parsed.amountUzs.toLocaleString('en-US')} so‘m</b>\n` +
      `💎 Balansga qo‘shildi: <b>+${deposit.amount} TON</b>\n` +
      `💰 Yangi balans: <b>${user.balance.toFixed(3)} TON</b>`
  );

  for (const adminTgId of config.adminTelegramIds) {
    notifyUserViaBot(
      adminTgId,
      `🤖 <b>CardXabar avto-tasdiqlash!</b>\n` +
        `👤 @${user.username} (#${user.telegram_id})\n` +
        `💵 <b>${parsed.amountUzs.toLocaleString('en-US')} so‘m</b> → <b>+${deposit.amount} TON</b> (${deposit.memo})`
    );
  }

  return {
    matched: true,
    depositId: deposit.id,
    amountUzs: parsed.amountUzs,
    tonAmount: deposit.amount,
    username: user.username,
  };
}
