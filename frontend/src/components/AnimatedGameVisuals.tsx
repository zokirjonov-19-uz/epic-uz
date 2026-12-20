import React from 'react';
import { Crown, Flame, Snowflake } from 'lucide-react';
import { GiftArtwork } from './GiftArtwork';

/** 1:1 ROCKET banner scene matching Epic Gift screenshot (tilted green multipliers + soaring Stellar Rocket) */
export const RocketBannerVisual: React.FC = () => (
  <div className="banner-scene-rocket">
    {/* Decorative angled paper arrows */}
    <svg className="rocket-bg-arrows" viewBox="0 0 180 86" fill="none">
      <polygon points="18,62 28,54 24,66" fill="rgba(255,255,255,0.22)" />
      <polygon points="62,22 72,15 68,27" fill="rgba(255,255,255,0.18)" />
      <polygon points="154,28 164,22 159,34" fill="rgba(255,255,255,0.18)" />
    </svg>

    <span className="rocket-mult-pill mult-lg anim-float-slow" style={{ top: 6, right: 76, transform: 'rotate(20deg)' }}>
      x3.60
    </span>
    <span className="rocket-mult-pill mult-md anim-float-alt" style={{ bottom: 16, right: 74, transform: 'rotate(24deg)' }}>
      x2.46
    </span>
    <span className="rocket-mult-pill mult-md anim-float-slow" style={{ bottom: 22, right: 2, transform: 'rotate(22deg)' }}>
      x3.57
    </span>
    <span className="rocket-mult-pill mult-sm" style={{ bottom: 4, right: 24, transform: 'rotate(22deg)' }}>
      x1.11
    </span>

    <div className="rocket-hero-gift" style={{ marginRight: 28 }}>
      <GiftArtwork iconKey="rocket" size={68} />
    </div>
  </div>
);

/** 1:1 PVP HUB banner scene matching Epic Gift screenshot (SOLO gold avatar card + TEAM Ice/Fire VS card) */
export const PvPBannerVisual: React.FC = () => (
  <div className="pvp-banner-cards">
    {/* SOLO tilted golden card */}
    <div className="pvp-mini-solo anim-tilt-left">
      <div className="pvp-solo-crown">
        <Crown size={13} color="#fde047" fill="#facc15" />
      </div>
      <div className="pvp-solo-avatars">
        <div className="pvp-mini-av av-sm" style={{ background: '#475569' }}>
          <GiftArtwork iconKey="scared_cat" size={20} />
          <span>8.0%</span>
        </div>
        <div className="pvp-mini-av av-main" style={{ background: '#92400e' }}>
          <GiftArtwork iconKey="resistance_dog" size={28} />
          <span>9.7%</span>
        </div>
        <div className="pvp-mini-av av-sm" style={{ background: '#7f1d1d' }}>
          <GiftArtwork iconKey="pepe" size={20} />
          <span>7.0%</span>
        </div>
      </div>
      <div className="pvp-mini-label label-solo">SOLO</div>
    </div>

    {/* TEAM Ice vs Fire VS tilted card */}
    <div className="pvp-mini-team anim-tilt-right">
      <div className="pvp-team-split">
        <div className="pvp-team-ice">
          <Snowflake size={12} color="#e0f2fe" />
          <GiftArtwork iconKey="snow_globe" size={24} />
        </div>
        <span className="pvp-team-vs">VS</span>
        <div className="pvp-team-fire">
          <Flame size={12} color="#fed7aa" />
          <GiftArtwork iconKey="flame" size={24} />
        </div>
      </div>
      <div className="pvp-mini-label label-team">TEAM</div>
    </div>
  </div>
);

/** 1:1 PLAY HUB banner scene matching Epic Gift screenshot (3 fanned cards: Upgrade, Plinko, Mines) */
export const PlayHubBannerVisual: React.FC = () => (
  <div className="playhub-fan-cards">
    {/* 1. Upgrade green tilted card */}
    <div className="fan-card fan-upgrade">
      <div className="fan-upgrade-ring">
        <svg width="42" height="42" viewBox="0 0 42 42" className="anim-spin-slow">
          <circle cx="21" cy="21" r="17" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="3.5" />
          <circle cx="21" cy="21" r="17" fill="none" stroke="#fef08a" strokeWidth="3.5" strokeDasharray="68 42" strokeLinecap="round" />
        </svg>
        <div className="mini-gauge-center">
          <GiftArtwork iconKey="heart_locket" size={24} />
        </div>
      </div>
      <span className="fan-pct-tag">24%</span>
      <span className="fan-label">Upgrade</span>
    </div>

    {/* 2. Plinko purple tilted card */}
    <div className="fan-card fan-plinko">
      <svg width="50" height="46" viewBox="0 0 50 46" fill="none">
        {[0, 1, 2, 3].map((r) =>
          Array.from({ length: r + 2 }, (_, c) => (
            <circle key={`${r}-${c}`} cx={25 - (r + 1) * 4.5 + c * 9} cy={7 + r * 9} r="2.2" fill="#fff" opacity="0.9" />
          ))
        )}
        <rect x="6" y="40" width="9" height="5" rx="1.5" fill="#c084fc" />
        <rect x="17" y="40" width="9" height="5" rx="1.5" fill="#7c3aed" />
        <rect x="28" y="40" width="9" height="5" rx="1.5" fill="#c084fc" />
      </svg>
      <span className="fan-label">Plinko</span>
    </div>

    {/* 3. Mines blue tilted card */}
    <div className="fan-card fan-mines">
      <div className="fan-mines-grid">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
          const isGift = i === 4 || i === 7;
          return (
            <div key={i} className={`fan-mine-tile ${isGift ? 'hit' : ''}`}>
              {isGift && <GiftArtwork iconKey="astral_shard" size={14} />}
            </div>
          );
        })}
      </div>
      <span className="fan-label">Mines</span>
    </div>
  </div>
);

/** 1. Upgrade card 1:1 Epic Gift visual — concentric green radar + thick white arc + orange arrow + gift + white pct pill */
export const UpgradeCardVisual: React.FC = () => (
  <div className="ph-epic-upgrade">
    <div className="ph-up-ring r3" />
    <div className="ph-up-ring r2" />
    <svg width="114" height="114" viewBox="0 0 114 114" className="ph-up-arc-svg">
      <circle cx="57" cy="57" r="46" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="14" />
      <circle
        cx="57"
        cy="57"
        r="46"
        fill="none"
        stroke="#ffffff"
        strokeWidth="14"
        strokeDasharray="76 220"
        strokeDashoffset="-12"
        strokeLinecap="butt"
        transform="rotate(-70 57 57)"
      />
      {/* Orange triangular pointer */}
      <polygon points="88,24 101,34 84,38" fill="#fb923c" />
    </svg>
    <div className="ph-up-center-gift">
      <GiftArtwork iconKey="neko_helmet" size={50} animated />
    </div>
    <span className="ph-up-pct-pill">24%</span>
  </div>
);

/** 2. Race card 1:1 Epic Gift visual — pink sunset + dark skyline + 3 dashed lanes + checkered finish + x20 badge */
export const RaceCardVisual: React.FC = () => (
  <div className="ph-epic-race">
    <div className="ph-race-sun" />
    <div className="ph-race-skyline">
      <span style={{ height: 12, width: 10 }} />
      <span style={{ height: 18, width: 13 }} />
      <span style={{ height: 10, width: 8 }} />
      <span style={{ height: 16, width: 14 }} />
      <span style={{ height: 20, width: 12 }} />
      <span style={{ height: 13, width: 11 }} />
      <span style={{ height: 16, width: 13 }} />
      <span style={{ height: 11, width: 10 }} />
    </div>
    <div className="ph-race-track">
      <div className="ph-race-checkered" />
      <div className="ph-epic-lane l1">
        <GiftArtwork iconKey="pepe" size={24} />
      </div>
      <div className="ph-epic-lane l2">
        <span className="ph-epic-mult-tag">x20</span>
        <GiftArtwork iconKey="scared_cat" size={24} />
      </div>
      <div className="ph-epic-lane l3">
        <GiftArtwork iconKey="chimp" size={24} />
      </div>
    </div>
  </div>
);

/** 3. Mines card 1:1 Epic Gift visual — glossy white 3D tiles + glowing emerald diamond tiles + x3.4 tag */
export const MinesCardVisual: React.FC = () => (
  <div className="ph-epic-mines">
    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => {
      const isGem = idx === 2 || idx === 7 || idx === 8;
      return (
        <div key={idx} className={`ph-epic-mine-tile ${isGem ? 'gem' : ''}`}>
          {isGem && <GiftArtwork iconKey="astral_shard" size={23} />}
        </div>
      );
    })}
    <span className="ph-epic-mines-tag">x3.4</span>
  </div>
);

/** 4. Spins card 1:1 Epic Gift visual — sunburst rays + 3x3 circular glossy gift coins with center Pepe pop */
export const SpinsCardVisual: React.FC = () => (
  <div className="ph-epic-spins">
    <div className="ph-spins-rays" />
    <div className="ph-epic-spins-grid">
      {['lol_pop', 'rocket', 'heart_locket', 'chimp', 'pepe', 'lol_pop', 'lol_pop', 'chimp', 'rocket'].map((k, idx) => (
        <div key={`${k}-${idx}`} className={`ph-epic-spin-coin ${idx === 4 ? 'center-pop' : ''}`}>
          <GiftArtwork iconKey={k} size={idx === 4 ? 34 : 23} />
        </div>
      ))}
    </div>
  </div>
);

/** 5. Plinko card 1:1 Epic Gift visual — crisp 4-row glowing white pegs + 6 buckets + x2 green badge */
export const PlinkoCardVisual: React.FC = () => (
  <div className="ph-epic-plinko">
    <svg width="132" height="84" viewBox="0 0 132 84" fill="none">
      {[0, 1, 2, 3].map((row) =>
        Array.from({ length: row + 2 }, (_, col) => {
          const spacing = 22;
          const rowW = (row + 1) * spacing;
          const x = (132 - rowW) / 2 + col * spacing;
          const y = 12 + row * 16;
          return (
            <circle
              key={`${row}-${col}`}
              cx={x}
              cy={y}
              r="3.8"
              fill="#ffffff"
              style={{ filter: 'drop-shadow(0 0 4px rgba(255,255,255,0.85))' }}
            />
          );
        })
      )}
      <circle cx="66" cy="8" r="4.5" fill="#fef08a" className="anim-plinko-ball" />
      {[0, 1, 2, 3, 4, 5].map((b) => (
        <rect
          key={b}
          x={14 + b * 18}
          y={71}
          width={14}
          height={10}
          rx={3.5}
          fill={b === 3 ? '#4ade80' : 'rgba(255,255,255,0.16)'}
        />
      ))}
    </svg>
    <span className="ph-epic-plinko-tag">x2</span>
  </div>
);

/** 6. Dice card 1:1 Epic Gift visual — 3D dark matte rounded cube die with Plush Pepe face */
export const DiceCardVisual: React.FC = () => (
  <div className="ph-epic-dice">
    <div className="ph-dice-bg-mini left" />
    <div className="ph-dice-bg-mini right" />
    <div className="ph-dice-cube anim-dice-rock">
      <div className="ph-dice-top-face">
        <GiftArtwork iconKey="peach" size={18} />
      </div>
      <div className="ph-dice-front-face">
        <GiftArtwork iconKey="pepe" size={44} />
      </div>
    </div>
  </div>
);

/** 7. Crafts card 1:1 Epic Gift visual — 3 tilted glossy cream gift tiles linked by white + badges */
export const CraftsCardVisual: React.FC = () => (
  <div className="ph-epic-crafts">
    <div className="ph-craft-tile t1">
      <GiftArtwork iconKey="frog" size={32} />
    </div>
    <span className="ph-craft-plus p1">+</span>
    <div className="ph-craft-tile t2">
      <GiftArtwork iconKey="diamond_ring" size={32} />
    </div>
    <span className="ph-craft-plus p2">+</span>
    <div className="ph-craft-tile t3">
      <GiftArtwork iconKey="astral_shard" size={30} />
    </div>
  </div>
);

/** 8. Escape PlayHub wide card rich vector artwork: orbital radar + rotating electric open ring + comet ball + +0.2x tag + MoneyBag/Skull floor */
export const EscapeCardVisual: React.FC = () => (
  <div className="ph-epic-escape-rich">
    <svg width="136" height="106" viewBox="0 0 136 106" fill="none">
      <defs>
        <linearGradient id="escRingStroke" x1="28" y1="8" x2="108" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="50%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <radialGradient id="escBallCore" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#e0f2fe" />
          <stop offset="100%" stopColor="#38bdf8" />
        </radialGradient>
        <linearGradient id="escWinBar" x1="16" y1="92" x2="78" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22c55e" />
          <stop offset="100%" stopColor="#4ade80" />
        </linearGradient>
        <linearGradient id="escLoseBar" x1="80" y1="92" x2="120" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#f87171" />
        </linearGradient>
      </defs>

      {/* Concentric subtle orbital radar rings */}
      <circle cx="68" cy="44" r="42" stroke="rgba(125,211,252,0.14)" strokeWidth="1.2" strokeDasharray="4 4" />
      <circle cx="68" cy="44" r="35" stroke="rgba(56,189,248,0.18)" strokeWidth="1.2" />

      {/* Ambient four-point vector sparkles */}
      <path d="M18 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill="rgba(186,230,253,0.65)" />
      <path d="M118 16l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5 1.5-3.5z" fill="rgba(74,222,128,0.75)" />
      <circle cx="114" cy="64" r="2" fill="rgba(244,114,182,0.7)" />
      <circle cx="22" cy="62" r="1.8" fill="rgba(147,197,253,0.6)" />

      {/* Rotating Neon Blue Open Ring (multi-stroke crisp glow, zero filter overhead) */}
      <g className="anim-escape-ring" style={{ transformOrigin: '68px 44px' }}>
        <path
          d="M 91 61 A 29 29 0 1 1 95.5 34.5"
          stroke="rgba(56,189,248,0.28)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 91 61 A 29 29 0 1 1 95.5 34.5"
          stroke="url(#escRingStroke)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M 91 61 A 29 29 0 1 1 95.5 34.5"
          stroke="rgba(224,242,254,0.8)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>

      {/* Bouncing comet trail + orb */}
      <g className="anim-escape-ball">
        <path d="M54 34 Q60 40 67 42" stroke="rgba(186,230,253,0.45)" strokeWidth="4" strokeLinecap="round" />
        <circle cx="67" cy="42" r="9.5" fill="rgba(56,189,248,0.26)" />
        <circle cx="67" cy="42" r="5.6" fill="url(#escBallCore)" />
      </g>

      {/* Tilted floating +0.2x pill */}
      <g transform="translate(88, 12) rotate(-8)">
        <rect x="0" y="0" width="38" height="17" rx="6" fill="#ffffff" />
        <text x="19" y="12" textAnchor="middle" fill="#16a34a" fontSize="10" fontWeight="900" fontFamily="system-ui, sans-serif">
          +0.2x
        </text>
      </g>

      {/* Bottom Win (Green Bag) vs Lose (Red Skull) floor bar */}
      <rect x="16" y="88" width="62" height="9" rx="4.5" fill="url(#escWinBar)" />
      <rect x="82" y="88" width="38" height="9" rx="4.5" fill="url(#escLoseBar)" />
      {/* Mini vector Money Bag on green zone */}
      <g transform="translate(40, 74)">
        <path d="M5 1L6.5 4H10.5L12 1C10.5 2 9.5 1.8 8.5 0.5C7.5 1.8 6.5 2 5 1Z" fill="#86efac" />
        <path d="M5.5 4.2C2.2 6 1.5 9.8 2 12.6C2.4 15.2 4.8 16.5 8.5 16.5C12.2 16.5 14.6 15.2 15 12.6C15.5 9.8 14.8 6 11.5 4.2H5.5Z" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1" />
        <text x="8.5" y="13" textAnchor="middle" fill="#052e16" fontSize="8.5" fontWeight="900" fontFamily="system-ui, sans-serif">$</text>
      </g>
      {/* Mini vector Skull on red zone */}
      <g transform="translate(94, 75)">
        <path d="M7 1C3.4 1 1 3.5 1 6.8C1 9 2.2 10.6 3.6 11.4V13.4C3.6 14.3 4.3 15 5.2 15H8.8C9.7 15 10.4 14.3 10.4 13.4V11.4C11.8 10.6 13 9 13 6.8C13 3.5 10.6 1 7 1Z" fill="#f87171" stroke="#fecaca" strokeWidth="0.9" />
        <circle cx="4.8" cy="7.2" r="1.4" fill="#450a0a" />
        <circle cx="9.2" cy="7.2" r="1.4" fill="#450a0a" />
      </g>
    </svg>
  </div>
);

/** 9. Arena PvP Hub rich vector battle-board artwork: 4 colored territories + trajectory + flying crosshair + x2.7 badge */
export const ArenaCardVisual: React.FC = () => (
  <div className="ph-epic-arena-art">
    <svg width="118" height="96" viewBox="0 0 118 96" fill="none">
      <defs>
        <clipPath id="arenaBoardClip">
          <rect x="6" y="6" width="106" height="84" rx="14" />
        </clipPath>
        <linearGradient id="arYellow" x1="0" y1="0" x2="64" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
        <linearGradient id="arPink" x1="60" y1="6" x2="112" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#db2777" />
        </linearGradient>
        <linearGradient id="arGreen" x1="6" y1="66" x2="58" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4ade80" />
          <stop offset="100%" stopColor="#16a34a" />
        </linearGradient>
        <linearGradient id="arCyan" x1="58" y1="62" x2="112" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>

      {/* Outer glossy frame */}
      <rect x="4" y="4" width="110" height="88" rx="16" fill="rgba(15,23,42,0.65)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />

      <g clipPath="url(#arenaBoardClip)">
        {/* Proportional colored battle territories */}
        <polygon points="6,6 66,6 60,72 6,62" fill="url(#arYellow)" />
        <polygon points="66,6 112,6 112,60 60,72" fill="url(#arPink)" />
        <polygon points="6,62 60,72 54,90 6,90" fill="url(#arGreen)" />
        <polygon points="60,72 112,60 112,90 54,90" fill="url(#arCyan)" />

        {/* Crisp white/dark territory seams */}
        <path d="M66 6L60 72M6 62L60 72L112 60M60 72L54 90" stroke="rgba(15,23,42,0.35)" strokeWidth="2" />

        {/* Player territory circular badges */}
        <circle cx="34" cy="36" r="13" fill="rgba(15,23,42,0.36)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.6" />
        <text x="34" y="40" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="900" fontFamily="system-ui, sans-serif">A</text>

        <circle cx="88" cy="34" r="12" fill="rgba(15,23,42,0.36)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.6" />
        <text x="88" y="38" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900" fontFamily="system-ui, sans-serif">FR</text>

        <circle cx="29" cy="79" r="7.5" fill="rgba(15,23,42,0.42)" stroke="rgba(255,255,255,0.7)" strokeWidth="1.3" />
        <circle cx="84" cy="78" r="7.5" fill="rgba(15,23,42,0.42)" stroke="rgba(255,255,255,0.7)" strokeWidth="1.3" />

        {/* Dashed bounce trajectory inside board */}
        <path d="M22 18 L96 48 L48 66 L76 32" stroke="rgba(255,255,255,0.55)" strokeWidth="1.4" strokeDasharray="3 3" fill="none" />

        {/* Animated white target crosshair puck */}
        <g className="anim-arena-puck">
          <circle cx="64" cy="48" r="10.5" fill="rgba(255,255,255,0.28)" />
          <circle cx="64" cy="48" r="7.5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
          <path d="M59 48H69M64 43V53" stroke="#0f172a" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      </g>

      {/* Floating tilted x2.7 multiplier tag */}
      <g transform="translate(76, 2) rotate(7)">
        <rect x="0" y="0" width="36" height="16" rx="6" fill="#2563eb" stroke="#93c5fd" strokeWidth="1" />
        <text x="18" y="11.5" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900" fontFamily="system-ui, sans-serif">
          x2.7
        </text>
      </g>
    </svg>
  </div>
);
