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

/** 1. Upgrade card animated visual */
export const UpgradeCardVisual: React.FC = () => (
  <div className="ph-upgrade-gauge">
    <svg width="86" height="86" viewBox="0 0 86 86" className="anim-spin-slow">
      <circle cx="43" cy="43" r="36" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="6" />
      <circle
        cx="43"
        cy="43"
        r="36"
        fill="none"
        stroke="#fef08a"
        strokeWidth="6"
        strokeDasharray="165 65"
        strokeLinecap="round"
      />
    </svg>
    <div className="ph-upgrade-inner">
      <GiftArtwork iconKey="heart_locket" size={44} animated />
      <span className="ph-upgrade-pct">75%</span>
    </div>
  </div>
);

/** 2. Race card animated visual */
export const RaceCardVisual: React.FC = () => (
  <div className="ph-race-scene">
    <div className="ph-race-lane lane-1">
      <span className="ph-race-streak" style={{ background: 'linear-gradient(90deg, transparent, #22c55e)' }} />
      <GiftArtwork iconKey="pepe" size={30} />
    </div>
    <div className="ph-race-lane lane-2">
      <span className="ph-race-streak" style={{ background: 'linear-gradient(90deg, transparent, #38bdf8)' }} />
      <GiftArtwork iconKey="low_rider" size={32} />
    </div>
    <div className="ph-race-lane lane-3">
      <span className="ph-race-streak" style={{ background: 'linear-gradient(90deg, transparent, #f97316)' }} />
      <GiftArtwork iconKey="chimp" size={30} />
    </div>
  </div>
);

/** 3. Mines card animated 3x3 glowing tiles visual */
export const MinesCardVisual: React.FC = () => (
  <div className="ph-mines-grid">
    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => {
      const isGem = idx === 1 || idx === 4 || idx === 6;
      const isPulse = idx === 4;
      return (
        <div key={idx} className={`ph-mine-cell ${isGem ? 'gem' : ''} ${isPulse ? 'pulse' : ''}`}>
          {isGem ? <GiftArtwork iconKey="astral_shard" size={18} /> : <span className="ph-mine-question" />}
        </div>
      );
    })}
  </div>
);

/** 4. Spins card animated mini slot reels visual */
export const SpinsCardVisual: React.FC = () => (
  <div className="ph-spins-grid">
    {['pepe', 'diamond_ring', 'hanging_star', 'heart_locket', 'scared_cat', 'cake'].map((k, idx) => (
      <div key={k} className={`ph-spin-cell anim-slot-bob-${idx % 3}`}>
        <GiftArtwork iconKey={k} size={26} />
      </div>
    ))}
  </div>
);

/** 5. Plinko card animated peg pyramid & dropping ball */
export const PlinkoCardVisual: React.FC = () => (
  <svg width="104" height="68" viewBox="0 0 104 68" fill="none" className="ph-plinko-svg">
    {[0, 1, 2, 3].map((row) =>
      Array.from({ length: row + 3 }, (_, col) => {
        const spacing = 14;
        const rowW = (row + 2) * spacing;
        const x = (104 - rowW) / 2 + col * spacing;
        const y = 12 + row * 12;
        return <circle key={`${row}-${col}`} cx={x} cy={y} r="2.2" fill="#e9d5ff" opacity="0.85" />;
      })
    )}
    <circle cx="52" cy="10" r="4.5" fill="#fde047" className="anim-plinko-ball" />
    {[0, 1, 2, 3, 4].map((b) => (
      <rect
        key={b}
        x={12 + b * 17}
        y={56}
        width={13}
        height={9}
        rx={3}
        fill={b === 0 || b === 4 ? '#f59e0b' : b === 2 ? '#4c1d95' : '#9333ea'}
      />
    ))}
  </svg>
);

/** 6. Dice card animated 3D glossy cube visual */
export const DiceCardVisual: React.FC = () => (
  <div className="ph-dice-wrap">
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" className="anim-dice-rock">
      <defs>
        <linearGradient id="diceBody" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
      </defs>
      <rect x="11" y="11" width="42" height="42" rx="11" fill="url(#diceBody)" stroke="#bfdbfe" strokeWidth="2" />
      <circle cx="23" cy="23" r="3.6" fill="#fff" />
      <circle cx="41" cy="23" r="3.6" fill="#fff" />
      <circle cx="32" cy="32" r="3.6" fill="#fde047" />
      <circle cx="23" cy="41" r="3.6" fill="#fff" />
      <circle cx="41" cy="41" r="3.6" fill="#fff" />
    </svg>
  </div>
);

/** 7. Crafts card animated orbiting real Telegram gifts fusion visual */
export const CraftsCardVisual: React.FC = () => (
  <div className="ph-crafts-scene">
    <div className="ph-craft-core anim-pulse-glow">x100</div>
    <div className="ph-craft-orbit orb-1">
      <GiftArtwork iconKey="diamond_ring" size={26} />
    </div>
    <div className="ph-craft-orbit orb-2">
      <GiftArtwork iconKey="pepe" size={26} />
    </div>
    <div className="ph-craft-orbit orb-3">
      <GiftArtwork iconKey="heart_locket" size={24} />
    </div>
  </div>
);

/** Escape PlayHub card visual: rotating glowing blue open ring + bouncing orb + green/red bar */
export const EscapeCardVisual = () => (
  <div className="ph-visual">
    <svg width="78" height="66" viewBox="0 0 78 66" fill="none">
      <defs>
        <filter id="escCardGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {/* Rotating open neon blue ring */}
      <g className="anim-escape-ring" style={{ transformOrigin: '39px 29px' }}>
        <path
          d="M 55.5 41 A 21 21 0 1 1 58.2 21.5"
          stroke="#38bdf8"
          strokeWidth="3.8"
          strokeLinecap="round"
          filter="url(#escCardGlow)"
        />
      </g>
      {/* Bouncing luminous orb inside ring */}
      <circle cx="37" cy="27" r="4.6" fill="#ffffff" filter="url(#escCardGlow)" className="anim-escape-ball" />
      {/* Bottom Green Win / Red Lose zone bar */}
      <rect x="10" y="56" width="33" height="5" rx="2.5" fill="#4ade80" />
      <rect x="45" y="56" width="23" height="5" rx="2.5" fill="#f87171" />
    </svg>
  </div>
);
