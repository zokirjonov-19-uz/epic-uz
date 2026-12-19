import crypto from 'crypto';
import { getSetting, roundTon, setSetting } from '../db/database.js';

export interface LivePaymentRates {
  fragmentStarsPerTon: number;
  starsCommissionPct: number;
  effectiveStarsPerTon: number;
  tonUsd: number;
  usdUzs: number;
  tonUzs: number;
  uzsMarkupPct: number;
  effectiveTonUzs: number;
  uzsCardNumber: string;
  uzsCardHolder: string;
  cryptobotConfigured: boolean;
  updatedAt: number;
  source: string;
}

let cachedFragmentStarsPerTon = 50.68;
let cachedTonUsd = 0.76;
let cachedUsdUzs = 12164;
let lastRatesFetchAt = 0;
let lastRateSource = 'Fragment + CoinGecko';

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches official live Stars -> TON rate directly from https://fragment.com/stars/buy
 * (parses the "50 Stars ... icon-ton">0<span class="mini-frac">.9866</span>" package).
 */
async function fetchFragmentStarsRate(): Promise<{ starsPerTon: number; tonUsd: number } | null> {
  try {
    const resp = await fetchWithTimeout('https://fragment.com/stars/buy', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; EpicV2Rates/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!resp.ok) return null;
    const html = await resp.text();

    // Match e.g. "50 Stars ... icon-usd">0.75</div> ... icon-ton">0<span class="mini-frac">.9866</span>"
    const match = html.match(
      /(\d[\d,]*)\s*Stars[\s\S]{0,220}?icon-usd">([0-9.]+)<\/div>[\s\S]{0,220}?icon-ton">(\d+)(?:<span[^>]*>(\.[0-9]+)<\/span>)?<\/div>/i
    );
    if (!match) return null;

    const stars = parseInt(match[1].replace(/,/g, ''), 10);
    const usd = parseFloat(match[2]);
    const ton = parseFloat(`${match[3]}${match[4] || ''}`);
    if (stars > 0 && ton > 0) {
      const starsPerTon = stars / ton;
      const tonUsd = usd > 0 ? usd / ton : cachedTonUsd;
      return { starsPerTon, tonUsd };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchTonUsdFallback(): Promise<number | null> {
  try {
    const resp = await fetchWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd'
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as any;
    const usd = Number(data?.['the-open-network']?.usd || 0);
    return usd > 0 ? usd : null;
  } catch {
    return null;
  }
}

async function fetchUsdUzs(): Promise<number | null> {
  try {
    const resp = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD');
    if (!resp.ok) return null;
    const data = (await resp.json()) as any;
    const uzs = Number(data?.rates?.UZS || 0);
    return uzs > 1000 ? uzs : null;
  } catch {
    return null;
  }
}

export async function refreshLivePaymentRates(force = false): Promise<LivePaymentRates> {
  const now = Date.now();
  if (!force && now - lastRatesFetchAt < 10 * 60 * 1000 && lastRatesFetchAt > 0) {
    return getLivePaymentRatesSnapshot();
  }

  const [frag, uzs] = await Promise.all([fetchFragmentStarsRate(), fetchUsdUzs()]);
  if (frag) {
    cachedFragmentStarsPerTon = frag.starsPerTon;
    cachedTonUsd = frag.tonUsd;
    lastRateSource = 'Fragment (live)';
  } else {
    const tonUsd = await fetchTonUsdFallback();
    if (tonUsd) {
      cachedTonUsd = tonUsd;
      // Telegram Fragment baseline is $0.015 per Star
      cachedFragmentStarsPerTon = tonUsd / 0.015;
      lastRateSource = 'CoinGecko fallback';
    }
  }

  if (uzs) {
    cachedUsdUzs = uzs;
  }

  lastRatesFetchAt = now;
  setSetting('fragment_stars_per_ton', cachedFragmentStarsPerTon.toFixed(4));
  setSetting('live_ton_usd', cachedTonUsd.toFixed(4));
  setSetting('live_usd_uzs', String(Math.round(cachedUsdUzs)));

  return getLivePaymentRatesSnapshot();
}

export function getLivePaymentRatesSnapshot(): LivePaymentRates {
  const rawFrag = parseFloat(getSetting('fragment_stars_per_ton', String(cachedFragmentStarsPerTon)));
  const fragmentStarsPerTon = Number.isFinite(rawFrag) && rawFrag > 1 ? rawFrag : cachedFragmentStarsPerTon;

  const rawComm = parseFloat(getSetting('stars_commission_pct', '17'));
  const starsCommissionPct = Number.isFinite(rawComm) ? Math.max(0, Math.min(50, rawComm)) : 17;

  // Adding +17% commission on top of Fragment's Stars/TON price:
  // User needs (fragmentStarsPerTon * 1.17) Stars to get 1 TON.
  const effectiveStarsPerTon = Math.round(fragmentStarsPerTon * (1 + starsCommissionPct / 100) * 100) / 100;

  const rawTonUsd = parseFloat(getSetting('live_ton_usd', String(cachedTonUsd)));
  const tonUsd = Number.isFinite(rawTonUsd) && rawTonUsd > 0 ? rawTonUsd : cachedTonUsd;

  const rawUsdUzs = parseFloat(getSetting('live_usd_uzs', String(cachedUsdUzs)));
  const usdUzs = Number.isFinite(rawUsdUzs) && rawUsdUzs > 1000 ? rawUsdUzs : cachedUsdUzs;

  const tonUzs = Math.round(tonUsd * usdUzs);
  const rawUzsMarkup = parseFloat(getSetting('uzs_commission_pct', '3'));
  const uzsMarkupPct = Number.isFinite(rawUzsMarkup) ? Math.max(0, Math.min(30, rawUzsMarkup)) : 3;
  const effectiveTonUzs = Math.round(tonUzs * (1 + uzsMarkupPct / 100));

  const uzsCardNumber = getSetting('uzs_card_number', process.env.UZS_CARD_NUMBER || '');
  const uzsCardHolder = getSetting('uzs_card_holder', process.env.UZS_CARD_HOLDER || '');
  const cryptobotConfigured = Boolean((process.env.CRYPTOBOT_API_TOKEN || '').trim());

  return {
    fragmentStarsPerTon: Math.round(fragmentStarsPerTon * 100) / 100,
    starsCommissionPct,
    effectiveStarsPerTon,
    tonUsd: Math.round(tonUsd * 1000) / 1000,
    usdUzs: Math.round(usdUzs),
    tonUzs,
    uzsMarkupPct,
    effectiveTonUzs,
    uzsCardNumber,
    uzsCardHolder,
    cryptobotConfigured,
    updatedAt: lastRatesFetchAt || Date.now(),
    source: lastRateSource,
  };
}

export function calculateTonFromStars(stars: number): {
  tonAmount: number;
  fragmentTon: number;
  effectiveStarsPerTon: number;
  commissionPct: number;
} {
  const rates = getLivePaymentRatesSnapshot();
  const fragmentTon = roundTon(stars / rates.fragmentStarsPerTon);
  const tonAmount = Math.max(0.01, Math.floor((stars / rates.effectiveStarsPerTon) * 100) / 100);
  return {
    tonAmount,
    fragmentTon,
    effectiveStarsPerTon: rates.effectiveStarsPerTon,
    commissionPct: rates.starsCommissionPct,
  };
}

/* ==================== CryptoBot (@CryptoBot / Crypto Pay API) ==================== */

const CRYPTOBOT_API_BASE = (process.env.CRYPTOBOT_API_URL || 'https://pay.crypt.bot/api').replace(/\/$/, '');

export interface CryptoBotInvoice {
  invoiceId: number;
  payUrl: string;
  miniAppUrl: string;
  status: string;
  amount: string;
  asset: string;
}

export async function createCryptoBotInvoice(params: {
  depositId: string;
  tonAmount: number;
  asset?: string;
  description?: string;
}): Promise<CryptoBotInvoice> {
  const token = (process.env.CRYPTOBOT_API_TOKEN || '').trim();
  if (!token) {
    throw new Error('CryptoBot ulanmagan (Render Environment’ga CRYPTOBOT_API_TOKEN qo‘shing)');
  }

  const asset = (params.asset || 'TON').toUpperCase();
  const rates = getLivePaymentRatesSnapshot();
  const payAmount =
    asset === 'USDT'
      ? (params.tonAmount * rates.tonUsd).toFixed(2)
      : params.tonAmount.toFixed(4);

  const resp = await fetchWithTimeout(`${CRYPTOBOT_API_BASE}/createInvoice`, {
    method: 'POST',
    headers: {
      'Crypto-Pay-API-Token': token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      currency_type: 'crypto',
      asset,
      amount: payAmount,
      description: params.description || `EpicV2 Balance +${params.tonAmount} TON`,
      payload: `cb_dep_${params.depositId}`,
      expires_in: 1800,
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as any;
  if (!resp.ok || !data?.ok || !data?.result) {
    throw new Error(data?.error?.name || data?.error || 'CryptoBot invoice yaratib bo‘lmadi');
  }

  const r = data.result;
  return {
    invoiceId: Number(r.invoice_id),
    payUrl: String(r.bot_invoice_url || r.pay_url || ''),
    miniAppUrl: String(r.mini_app_invoice_url || r.bot_invoice_url || r.pay_url || ''),
    status: String(r.status || 'active'),
    amount: String(r.amount || payAmount),
    asset: String(r.asset || asset),
  };
}

export async function checkCryptoBotInvoicePaid(invoiceId: number): Promise<{ paid: boolean; status: string }> {
  const token = (process.env.CRYPTOBOT_API_TOKEN || '').trim();
  if (!token) {
    throw new Error('CRYPTOBOT_API_TOKEN sozlanmagan');
  }

  const resp = await fetchWithTimeout(`${CRYPTOBOT_API_BASE}/getInvoices?invoice_ids=${encodeURIComponent(String(invoiceId))}`, {
    headers: {
      'Crypto-Pay-API-Token': token,
    },
  });
  const data = (await resp.json().catch(() => ({}))) as any;
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error?.name || 'CryptoBot tekshirishda xato');
  }

  const item = Array.isArray(data?.result?.items) ? data.result.items[0] : null;
  if (!item) {
    return { paid: false, status: 'not_found' };
  }
  return {
    paid: item.status === 'paid',
    status: String(item.status || 'active'),
  };
}

export function verifyCryptoBotWebhookSignature(rawBody: string, signatureHeader: string): boolean {
  const token = (process.env.CRYPTOBOT_API_TOKEN || '').trim();
  if (!token || !signatureHeader) return false;
  const secret = crypto.createHash('sha256').update(token).digest();
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return expected === signatureHeader.trim();
}

export function startPaymentRatesLoop(): void {
  setTimeout(() => {
    void refreshLivePaymentRates(true);
  }, 2500);

  setInterval(() => {
    void refreshLivePaymentRates(true);
  }, 15 * 60 * 1000);
}
