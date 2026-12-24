const SUFFIXES = [
  '',
  'K',   // 10^3  Thousand
  'M',   // 10^6  Million
  'B',   // 10^9  Billion
  'T',   // 10^12 Trillion
  'Qa',  // 10^15 Quadrillion
  'Qi',  // 10^18 Quintillion
  'Sx',  // 10^21 Sextillion
  'Sp',  // 10^24 Septillion
  'Oc',  // 10^27 Octillion
  'No',  // 10^30 Nonillion
  'Dc',  // 10^33 Decillion
  'Ud',  // 10^36 Undecillion
  'Dd',  // 10^39 Duodecillion
  'Td',  // 10^42 Tredecillion
  'Qad', // 10^45 Quattuordecillion
  'Qid', // 10^48 Quindecillion
  'Sxd', // 10^51 Sexdecillion
  'Spd', // 10^54 Septendecillion
  'Ocd', // 10^57 Octodecillion
  'Nod', // 10^60 Novemdecillion
  'Vg',  // 10^63 Vigintillion
];

/**
 * Formats TON / monetary numbers cleanly so huge values never stretch mobile layouts.
 * - Values < 1,000 keep exact fixed decimals (default 2, or 3 for header balance)
 * - Values >= 1,000 compact to K, M, B, T, Qa, Qi, Sx, Sp, Oc, No, Dc...
 */
export function formatTon(value: number | string | null | undefined, smallDecimals = 2): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return (0).toFixed(smallDecimals);

  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  if (abs < 1000) {
    return `${sign}${abs.toFixed(smallDecimals)}`;
  }

  const tier = Math.min(SUFFIXES.length - 1, Math.floor(Math.log10(abs) / 3));
  const scaled = abs / Math.pow(1000, tier);
  // Keep 2 decimals under 100 (e.g. 19.50B), 1 decimal for 100..999 (e.g. 195.0B) and strip trailing zeros
  const raw = scaled >= 100 ? scaled.toFixed(1) : scaled.toFixed(2);
  const trimmed = raw.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
  return `${sign}${trimmed}${SUFFIXES[tier]}`;
}

/**
 * Formats leaderboard / point integers cleanly (e.g. 6628382674000 -> 6.63T).
 */
export function formatPoints(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';

  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  if (abs < 1000) {
    return `${sign}${Math.round(abs)}`;
  }

  const tier = Math.min(SUFFIXES.length - 1, Math.floor(Math.log10(abs) / 3));
  const scaled = abs / Math.pow(1000, tier);
  const raw = scaled >= 100 ? scaled.toFixed(1) : scaled.toFixed(2);
  const trimmed = raw.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
  return `${sign}${trimmed}${SUFFIXES[tier]}`;
}
