import { Flame, Gamepad2, Gift, Rocket, Sparkles, Swords } from 'lucide-react';
import {
  PlayHubBannerVisual,
  PvPBannerVisual,
  RocketBannerVisual,
} from '../components/AnimatedGameVisuals';
import { CaseShowcase } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';
import type { CaseDef, Route } from '../types';

interface HomePageProps {
  cases: CaseDef[];
  onNavigate: (r: Route) => void;
}

export function HomePage({ cases, onNavigate }: HomePageProps) {
  return (
    <div className="col" style={{ gap: 12 }}>
      {/* Hero Game Mode Banners — Exact 1:1 Epic Gift Stack with Animated Visuals */}
      <section className="hero-banners" aria-label="Featured game modes">
        {/* ROCKET Banner */}
        <button
          id="banner-rocket"
          className="hero-banner banner-rocket"
          onClick={() => onNavigate({ name: 'rocket' })}
        >
          <div>
            <span className="banner-tag tag-hot-white">
              <Flame size={12} color="#f97316" /> HOT
            </span>
            <div className="banner-title">
              <Rocket size={20} /> ROCKET
            </div>
          </div>
          <RocketBannerVisual />
        </button>

        {/* PVP HUB Banner */}
        <button
          id="banner-pvp-hub"
          className="hero-banner banner-pvp"
          onClick={() => onNavigate({ name: 'pvp-hub' })}
        >
          <div>
            <div className="banner-title" style={{ marginTop: 22 }}>
              <Swords size={20} /> PVP HUB
            </div>
          </div>
          <PvPBannerVisual />
        </button>

        {/* PLAY HUB Banner */}
        <button
          id="banner-play-hub"
          className="hero-banner banner-play"
          onClick={() => onNavigate({ name: 'play-hub' })}
        >
          <div>
            <span className="banner-tag tag-new-white">
              <Sparkles size={12} color="#16a34a" /> NEW
            </span>
            <div className="banner-title">
              <Gamepad2 size={20} /> PLAY HUB
            </div>
          </div>
          <PlayHubBannerVisual />
        </button>
      </section>

      {/* 28 Cases 2-Column Grid with Real 3-Gift Telegram NFT Showcases */}
      <section className="cases-grid" aria-label="NFT Gift Boxes">
        {cases.map((c) => {
          const isFree24 = c.id === 'free24';
          const isFree = c.id === 'free';
          const isBlackCase = c.id === 'black';
          const isOnyxCase = c.id === 'onyx_black';
          const badgeClass =
            c.badge === 'NEW'
              ? 'badge-new'
              : c.badge === 'LIMITED'
                ? 'badge-limited'
                : c.badge === 'FREE24'
                  ? 'badge-free24'
                  : c.badge === 'FREE'
                    ? 'badge-free'
                    : c.badge === 'FARM'
                      ? 'badge-farm'
                      : c.badge === 'BLACK'
                        ? 'badge-black'
                        : c.badge === 'ONYX'
                          ? 'badge-onyx'
                          : 'badge-new';

          const pillClass = isFree24
            ? 'price-pill price-pill-gold'
            : c.id === 'farm'
              ? 'price-pill price-pill-green'
              : c.id === 'winter'
                ? 'price-pill price-pill-blue'
                : 'price-pill';

          return (
            <button
              key={c.id}
              id={`case-card-${c.id}`}
              className={`case-card ${isFree24 ? 'case-card-free24' : isFree ? 'case-card-free' : isBlackCase ? 'case-card-black' : isOnyxCase ? 'case-card-onyx' : ''}`}
              style={
                !isFree24 && !isFree && !isBlackCase && !isOnyxCase
                  ? {
                      background: `radial-gradient(circle at 50% 24%, ${c.accent_color}30, #151622 72%)`,
                    }
                  : undefined
              }
              onClick={() => onNavigate({ name: 'case', caseId: c.id })}
            >
              {c.badge && <span className={`case-badge ${badgeClass}`}>{c.badge}</span>}

              <div className="case-art-wrap">
                <CaseShowcase caseId={c.id} accentColor={c.accent_color} />
              </div>

              <div className="case-footer">
                <span className="case-name">{c.name}</span>
                <span className={pillClass}>
                  {c.price === 0 ? (
                    <>
                      <Gift size={12} />
                      <span>FREE</span>
                    </>
                  ) : (
                    <>
                      <span>{c.price}</span>
                      <TonIcon size={13} />
                    </>
                  )}
                </span>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
