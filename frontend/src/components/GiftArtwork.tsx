import React from 'react';

interface ArtworkProps {
  iconKey: string;
  size?: number;
  accent?: string;
  animated?: boolean;
  className?: string;
}

/**
 * Maps every Gift or Case icon_key to a real official transparent Telegram NFT Gift image
 * stored in /public/gifts/<file>.webp
 */
const REAL_GIFT_FILE: Record<string, string> = {
  pepe: 'pepe',
  resistance_dog: 'resistance_dog',
  mighty_arm: 'mighty_arm',
  peach: 'peach',
  perfume: 'perfume',
  loot_bag: 'loot_bag',
  gem_signet: 'gem_signet',
  durovs_cap: 'durovs_cap',
  scared_cat: 'scared_cat',
  helmet: 'helmet',
  glasses: 'glasses',
  brick: 'brick',
  lamp: 'lamp',
  heart_locket: 'heart_locket',
  astral_shard: 'astral_shard',
  nail_bracelet: 'nail_bracelet',
  oscar: 'oscar',
  frog: 'frog',
  cigar: 'cigar',
  low_rider: 'low_rider',
  rose: 'rose',
  signet_ring: 'signet_ring',
  banded_ring: 'banded_ring',
  diamond_ring: 'diamond_ring',
  toy_bear: 'toy_bear',
  cupid: 'cupid',
  skull: 'skull',
  crystal_ball: 'crystal_ball',
  record_player: 'record_player',
  bells: 'bells',
  top_hat: 'top_hat',
  trapped_heart: 'trapped_heart',
  pumpkin: 'pumpkin',
  muffin: 'muffin',
  cookie: 'cookie',
  skull_flower: 'skull_flower',
  candle: 'candle',
  sword: 'sword',
  chimp: 'chimp',
  witch_hat: 'witch_hat',
  santa_hat: 'santa_hat',
  pen: 'pen',
  wreath: 'wreath',
  snoop: 'snoop',
  basket: 'basket',
  book: 'book',
  cake: 'cake',
  posy: 'posy',
  rocket: 'rocket',
  jack_box: 'jack_box',
  snake_box: 'snake_box',
  snake: 'snake',
  stocking: 'stocking',
  socks: 'socks',
  money_pot: 'money_pot',
  mood_pack: 'mood_pack',
  medal: 'medal',
  brownie: 'brownie',
  ice_cream: 'ice_cream',
  vice_cream: 'vice_cream',
  cupcake: 'cupcake',
  ramen: 'ramen',
  flame: 'flame',
  snow_globe: 'snow_globe',
  hanging_star: 'hanging_star',
  magic_potion: 'magic_potion',
  ion_gem: 'ion_gem',
  swiss_watch: 'swiss_watch',
  evil_eye: 'evil_eye',
  voodoo_doll: 'voodoo_doll',
  love_potion: 'love_potion',
  neko_helmet: 'neko_helmet',
  valentine_box: 'valentine_box',
  swag_bag: 'swag_bag',
  westside_sign: 'westside_sign',
  sakura_flower: 'sakura_flower',
  candy_cane: 'candy_cane',
  lol_pop: 'lol_pop',
  tama_gadget: 'tama_gadget',
  myth_mask: 'myth_mask',
  hoarse_horse: 'hoarse_horse',
  ufc_strike: 'ufc_strike',
  khabib: 'khabib',
  rare_bird: 'rare_bird',
  hex_pot: 'hex_pot',
  flying_broom: 'flying_broom',
  scatter_star: 'hanging_star',
  // Case fallback hero mappings
  free24: 'nail_bracelet',
  free: 'valentine_box',
  farm: 'pepe',
  winter: 'resistance_dog',
  hell: 'pumpkin',
  heaven: 'crystal_ball',
  movie: 'oscar',
  telegram: 'durovs_cap',
  space: 'rocket',
  adult18: 'heart_locket',
  money: 'money_pot',
  black: 'skull',
  onyx_black: 'helmet',
  arm: 'mighty_arm',
  heart: 'heart_locket',
  fortune: 'magic_potion',
  ring: 'diamond_ring',
  gem: 'ion_gem',
  magic: 'witch_hat',
  kitty: 'scared_cat',
  cap: 'durovs_cap',
  epic: 'pepe',
  vip: 'loot_bag',
  elite: 'perfume',
};

/**
 * 3-Gift layered composition for each of the 28 Case Boxes on Home (left, center hero, right)
 */
export const CASE_COMPOSITIONS: Record<string, [string, string, string]> = {
  free24: ['banded_ring', 'nail_bracelet', 'diamond_ring'],
  free: ['cupcake', 'valentine_box', 'lol_pop'],
  farm: ['money_pot', 'pepe', 'socks'],
  winter: ['snow_globe', 'resistance_dog', 'santa_hat'],
  hell: ['skull', 'pumpkin', 'trapped_heart'],
  heaven: ['astral_shard', 'crystal_ball', 'hanging_star'],
  movie: ['record_player', 'oscar', 'cigar'],
  telegram: ['glasses', 'durovs_cap', 'diamond_ring'],
  space: ['astral_shard', 'rocket', 'ion_gem'],
  adult18: ['love_potion', 'heart_locket', 'rose'],
  money: ['loot_bag', 'money_pot', 'swiss_watch'],
  pepe: ['frog', 'pepe', 'rare_bird'],
  black: ['top_hat', 'skull', 'cigar'],
  onyx_black: ['brick', 'helmet', 'sword'],
  arm: ['ufc_strike', 'mighty_arm', 'medal'],
  heart: ['cupid', 'heart_locket', 'rose'],
  oscar: ['lamp', 'oscar', 'top_hat'],
  fortune: ['hex_pot', 'magic_potion', 'crystal_ball'],
  ring: ['signet_ring', 'diamond_ring', 'gem_signet'],
  gem: ['astral_shard', 'ion_gem', 'gem_signet'],
  magic: ['flying_broom', 'witch_hat', 'crystal_ball'],
  peach: ['sakura_flower', 'peach', 'candle'],
  snoop: ['low_rider', 'snoop', 'westside_sign'],
  kitty: ['neko_helmet', 'scared_cat', 'toy_bear'],
  cap: ['khabib', 'durovs_cap', 'santa_hat'],
  epic: ['mighty_arm', 'pepe', 'resistance_dog'],
  vip: ['nail_bracelet', 'loot_bag', 'swiss_watch'],
  elite: ['pepe', 'perfume', 'peach'],
};

export const GiftArtwork: React.FC<ArtworkProps> = ({
  iconKey,
  size = 64,
  animated = false,
  className = '',
}) => {
  if (iconKey === 'ton_balance') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={`${animated ? 'anim-float' : ''} ${className}`}
        style={{ flexShrink: 0, filter: 'drop-shadow(0 6px 14px rgba(56, 189, 248, 0.45))' }}
      >
        <defs>
          <linearGradient id="tonBalGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="50%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="27" fill="url(#tonBalGrad)" />
        <circle cx="32" cy="32" r="24" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
        <path
          d="M44.5 21H19.5c-2.2 0-3.55 2.4-2.42 4.3L30.08 46.8c.88 1.45 2.96 1.45 3.84 0l13-21.5c1.13-1.9-.22-4.3-2.42-4.3Zm-14.1 19.3-7.6-13.1c-.3-.53.08-1.2.7-1.2h6.9v14.3Zm3.2 0V26h6.9c.62 0 1 .67.7 1.2l-7.6 13.1Z"
          fill="#ffffff"
        />
      </svg>
    );
  }

  const fileKey = REAL_GIFT_FILE[iconKey] || 'diamond_ring';
  return (
    <img
      src={`/gifts/${fileKey}.webp`}
      alt={iconKey}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={`real-gift-img ${animated ? 'anim-float' : ''} ${className}`}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        flexShrink: 0,
        filter: 'drop-shadow(0 6px 14px rgba(0, 0, 0, 0.48))',
      }}
    />
  );
};

export const CaseShowcase: React.FC<{ caseId: string; accentColor: string }> = ({
  caseId,
  accentColor,
}) => {
  const [leftKey, centerKey, rightKey] = CASE_COMPOSITIONS[caseId] || [
    'diamond_ring',
    caseId,
    'astral_shard',
  ];

  return (
    <div className="case-showcase">
      <div
        className="case-showcase-glow"
        style={{ background: `radial-gradient(circle, ${accentColor}55 0%, transparent 70%)` }}
      />
      <img
        src={`/gifts/${REAL_GIFT_FILE[leftKey] || 'diamond_ring'}.webp`}
        alt=""
        loading="lazy"
        draggable={false}
        className="case-gift-side case-gift-left"
      />
      <img
        src={`/gifts/${REAL_GIFT_FILE[rightKey] || 'astral_shard'}.webp`}
        alt=""
        loading="lazy"
        draggable={false}
        className="case-gift-side case-gift-right"
      />
      <img
        src={`/gifts/${REAL_GIFT_FILE[centerKey] || 'pepe'}.webp`}
        alt={caseId}
        loading="lazy"
        draggable={false}
        className="case-gift-hero"
      />
    </div>
  );
};
