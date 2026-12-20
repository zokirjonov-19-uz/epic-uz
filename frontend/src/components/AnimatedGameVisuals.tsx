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

/** 8. Escape PlayHub wide card visual: rotating glowing neon blue open ring + bouncing orb + green/red bar */
export const EscapeCardVisual = () => (
  <div className="ph-epic-escape">
    <svg width="96" height="84" viewBox="0 0 96 84" fill="none">
      <defs>
        <filter id="escCardGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g className="anim-escape-ring" style={{ transformOrigin: '48px 36px' }}>
        <path
          d="M 68 50 A 25 25 0 1 1 71.5 27.5"
          stroke="#38bdf8"
          strokeWidth="4.4"
          strokeLinecap="round"
          filter="url(#escCardGlow)"
        />
      </g>
      <circle cx="46" cy="34" r="5.2" fill="#ffffff" filter="url(#escCardGlow)" className="anim-escape-ball" />
      <rect x="12" y="71" width="44" height="6" rx="3" fill="#4ade80" />
      <rect x="58" y="71" width="26" height="6" rx="3" fill="#f87171" />
    </svg>
  </div>
);
