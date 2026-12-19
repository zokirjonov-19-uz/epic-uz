import type { Server } from 'socket.io';
import { db, getSetting, roundTon, setSetting, type GiftRow } from '../db/database.js';

export interface LiveFloorEntry {
  slug: string;
  name: string;
  price: number;
  source: string;
}

export interface BackdropFloorEntry {
  black: number | null;
  onyx: number | null;
}

export interface PriceSyncResult {
  ok: boolean;
  updatedCount: number;
  matchedCollections: number;
  sources: Record<string, number>;
  syncedAt: number;
  error?: string;
}

let syncInterval: NodeJS.Timeout | null = null;
let ioRef: Server | null = null;
let onPricesChangedCb: (() => void) | null = null;

function normalizeGiftKey(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[’'`"-]/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (cleaned.endsWith('ches') || cleaned.endsWith('shes') || cleaned.endsWith('xes')) {
    return cleaned.slice(0, -2);
  }
  if (cleaned.endsWith('ies') && cleaned.length > 4) {
    return cleaned.slice(0, -3) + 'y';
  }
  if (cleaned.endsWith('s') && !cleaned.endsWith('ss') && cleaned.length > 3) {
    return cleaned.slice(0, -1);
  }
  return cleaned;
}

function parseNumber(raw: string): number {
  const n = parseFloat(raw.replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Fetches live Telegram NFT Gift floor prices from tggifts.com/floors,
 * consolidating MRKT, Portals, Getgems, Tonnel & Fragment live market floors.
 */
async function fetchLiveFloors(): Promise<Map<string, LiveFloorEntry>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const resp = await fetch('https://tggifts.com/floors', {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; EpicV2PriceSync/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} from live floor feed`);
    }
    const html = await resp.text();
    const map = new Map<string, LiveFloorEntry>();

    // 1. Parse main Fragment live floors table (120+ collections)
    const fragRegex =
      /href="\/c\/([^"]+)"[^>]*>(?:<img[^>]+>)?([^<]+)<\/a><\/td><td[^>]*data-l="Floor \(Fragment\)"[^>]*>([0-9,.]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = fragRegex.exec(html)) !== null) {
      const slug = m[1].trim().toLowerCase();
      const name = m[2].trim();
      const price = parseNumber(m[3]);
      if (price > 0) {
        const entry: LiveFloorEntry = { slug, name, price, source: 'Fragment' };
        map.set(normalizeGiftKey(name), entry);
        map.set(normalizeGiftKey(slug), entry);
      }
    }

    // 2. Override with live MRKT / Portals / Getgems / Tonnel best market floors whenever available
    const marketRegex =
      /<tr><td><a href="\/c\/([^"]+)">([^<]+)<\/a><\/td><td><bdi[^>]*>([^<]+)<\/bdi><\/td><td>([^<]+)<bdi[^>]*>([^<]+)<\/bdi>/gi;
    while ((m = marketRegex.exec(html)) !== null) {
      const slug = m[1].trim().toLowerCase();
      const name = m[2].trim();
      const marketRaw = m[4].trim();
      const marketPrice = parseNumber(m[5]);
      if (marketPrice > 0) {
        const source = /mrkt/i.test(marketRaw)
          ? 'MRKT'
          : /portals/i.test(marketRaw)
            ? 'Portals'
            : /tonnel/i.test(marketRaw)
              ? 'Tonnel'
              : /getgems/i.test(marketRaw)
                ? 'Getgems'
                : marketRaw || 'Market';
        const entry: LiveFloorEntry = { slug, name, price: marketPrice, source };
        map.set(normalizeGiftKey(name), entry);
        map.set(normalizeGiftKey(slug), entry);
      }
    }

    return map;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches live Black & Onyx Black backdrop floor prices for a collection slug
 * from tggifts.com/c/<slug> (Fragment / MRKT / Portals backdrop index).
 */
async function fetchCollectionBackdropFloors(slug: string): Promise<BackdropFloorEntry> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const resp = await fetch(`https://tggifts.com/c/${slug}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EpicV2PriceSync/1.0)' },
    });
    if (!resp.ok) return { black: null, onyx: null };
    const html = await resp.text();
    const blackMatch = html.match(/>Black<\/span><\/td><td>[^<]+<\/td><td>(?:<a[^>]+>)?([0-9,.]+)/i);
    const onyxMatch = html.match(/>Onyx Black<\/span><\/td><td>[^<]+<\/td><td>(?:<a[^>]+>)?([0-9,.]+)/i);
    return {
      black: blackMatch ? parseNumber(blackMatch[1]) || null : null,
      onyx: onyxMatch ? parseNumber(onyxMatch[1]) || null : null,
    };
  } catch {
    return { black: null, onyx: null };
  } finally {
    clearTimeout(timer);
  }
}

const BACKDROP_PRIORITY_SLUGS = [
  'plushpepe', 'resistancedog', 'durovscap', 'preciouspeach', 'perfumebottle',
  'lootbag', 'scaredcat', 'heroichelmet', 'astralshard', 'minioscar',
  'kissedfrog', 'eternalrose', 'diamondring', 'signetring', 'toybear',
  'crystalball', 'jinglebells', 'tophat', 'madpumpkin', 'lovecandle',
  'witchhat', 'santahat', 'lunarsnake', 'lolpop', 'candycane',
  'evilEye', 'hexpot', 'voodoodoll', 'swagbag', 'swisswatch',
].map((s) => s.toLowerCase());

async function fetchLiveBackdropMap(): Promise<Map<string, BackdropFloorEntry>> {
  const result = new Map<string, BackdropFloorEntry>();
  const batchSize = 6;
  for (let i = 0; i < BACKDROP_PRIORITY_SLUGS.length; i += batchSize) {
    const slice = BACKDROP_PRIORITY_SLUGS.slice(i, i + batchSize);
    const entries = await Promise.all(
      slice.map(async (slug) => ({ slug, data: await fetchCollectionBackdropFloors(slug) }))
    );
    for (const { slug, data } of entries) {
      if (data.black || data.onyx) {
        result.set(normalizeGiftKey(slug), data);
      }
    }
  }
  return result;
}

export async function syncLiveGiftPrices(): Promise<PriceSyncResult> {
  const syncedAt = Date.now();
  try {
    const [floors, backdropFloors] = await Promise.all([
      fetchLiveFloors(),
      fetchLiveBackdropMap(),
    ]);

    if (floors.size === 0) {
      throw new Error('Live floor feed returned 0 collections');
    }

    // Only update regular catalog gifts & dedicated Black/Onyx backdrop gifts;
    // themed_<caseId>_* slots are automatically recalibrated in rebuildPaidCasePools().
    const gifts = db
      .prepare("SELECT * FROM gifts WHERE is_balance_reward = 0 AND id NOT LIKE 'themed_%'")
      .all() as GiftRow[];

    const sources: Record<string, number> = {};
    let updatedCount = 0;

    const nameGroups = new Map<string, GiftRow[]>();
    for (const g of gifts) {
      if (g.skin === 'Black' || g.skin === 'Onyx Black') continue;
      const key = normalizeGiftKey(g.name);
      const list = nameGroups.get(key) || [];
      list.push(g);
      nameGroups.set(key, list);
    }

    const updateStmt = db.prepare('UPDATE gifts SET price = ? WHERE id = ?');

    const tx = db.transaction(() => {
      for (const g of gifts) {
        const keyByName = normalizeGiftKey(g.name);
        const keyBySlug = normalizeGiftKey(g.slug);
        const hit = floors.get(keyByName) || floors.get(keyBySlug);
        const bdHit = backdropFloors.get(keyByName) || backdropFloors.get(keyBySlug);

        // Dedicated Black backdrop gift
        if (g.skin === 'Black') {
          let nextPrice: number | null = null;
          if (bdHit?.black) {
            nextPrice = bdHit.black;
            sources['BlackMarket'] = (sources['BlackMarket'] || 0) + 1;
          } else if (hit) {
            // Market-indexed Black backdrop premium (~3.4x live regular floor)
            nextPrice = hit.price * 3.4;
          }
          if (nextPrice !== null) {
            const rounded = Math.max(0.5, roundTon(nextPrice));
            if (Math.abs(rounded - g.price) >= 0.01) {
              updateStmt.run(rounded, g.id);
              updatedCount++;
            }
          }
          continue;
        }

        // Dedicated Onyx Black backdrop gift
        if (g.skin === 'Onyx Black') {
          let nextPrice: number | null = null;
          if (bdHit?.onyx) {
            nextPrice = bdHit.onyx;
            sources['OnyxMarket'] = (sources['OnyxMarket'] || 0) + 1;
          } else if (hit) {
            // Market-indexed Onyx Black backdrop premium (~2.1x live regular floor)
            nextPrice = hit.price * 2.1;
          }
          if (nextPrice !== null) {
            const rounded = Math.max(0.5, roundTon(nextPrice));
            if (Math.abs(rounded - g.price) >= 0.01) {
              updateStmt.run(rounded, g.id);
              updatedCount++;
            }
          }
          continue;
        }

        if (!hit) continue;

        let nextPrice = hit.price;
        const siblings = nameGroups.get(keyByName) || [];
        if (siblings.length > 1 && g.skin.toLowerCase() !== 'random') {
          const sorted = [...siblings].sort((a, b) => a.price - b.price);
          const idx = sorted.findIndex((s) => s.id === g.id);
          if (idx > 0) {
            nextPrice = hit.price * (1 + idx * 0.18);
          }
        }

        nextPrice = Math.max(0.05, roundTon(nextPrice));
        if (Math.abs(nextPrice - g.price) >= 0.01) {
          updateStmt.run(nextPrice, g.id);
          updatedCount++;
        }
        sources[hit.source] = (sources[hit.source] || 0) + 1;
      }
    });
    tx();

    setSetting('last_price_sync_at', String(syncedAt));
    setSetting('last_price_sync_count', String(updatedCount));
    setSetting('last_price_sync_sources', JSON.stringify(sources));
    setSetting('last_price_sync_error', '');

    if (onPricesChangedCb) {
      onPricesChangedCb();
    }

    if (ioRef) {
      ioRef.emit('prices:updated', { syncedAt, updatedCount, sources });
    }

    console.log(
      `[PriceSync] Updated ${updatedCount} gift prices (incl. Black/Onyx backdrops):`,
      JSON.stringify(sources)
    );

    return {
      ok: true,
      updatedCount,
      matchedCollections: floors.size,
      sources,
      syncedAt,
    };
  } catch (err: any) {
    const msg = err?.message || 'Live price sync failed';
    setSetting('last_price_sync_error', msg);
    console.warn('[PriceSync] Failed:', msg);
    return {
      ok: false,
      updatedCount: 0,
      matchedCollections: 0,
      sources: {},
      syncedAt,
      error: msg,
    };
  }
}

export function getPriceSyncStatus() {
  let sources: Record<string, number> = {};
  try {
    sources = JSON.parse(getSetting('last_price_sync_sources', '{}'));
  } catch {
    sources = {};
  }
  return {
    enabled: getSetting('live_price_sync_enabled', 'true') !== 'false',
    lastSyncAt: Number(getSetting('last_price_sync_at', '0')) || 0,
    lastUpdatedCount: Number(getSetting('last_price_sync_count', '0')) || 0,
    sources,
    lastError: getSetting('last_price_sync_error', ''),
  };
}

export function startLivePriceSync(io: Server, onPricesChanged?: () => void): void {
  ioRef = io;
  onPricesChangedCb = onPricesChanged || null;

  setTimeout(() => {
    if (getSetting('live_price_sync_enabled', 'true') !== 'false') {
      void syncLiveGiftPrices();
    }
  }, 3500);

  if (syncInterval) clearInterval(syncInterval);
  syncInterval = setInterval(() => {
    if (getSetting('live_price_sync_enabled', 'true') !== 'false') {
      void syncLiveGiftPrices();
    }
  }, 15 * 60 * 1000);
}
