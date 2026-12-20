import { Flame, Sparkles } from 'lucide-react';
import {
  CraftsCardVisual,
  DiceCardVisual,
  EscapeCardVisual,
  MinesCardVisual,
  PlinkoCardVisual,
  RaceCardVisual,
  SpinsCardVisual,
  UpgradeCardVisual,
} from '../components/AnimatedGameVisuals';
import type { Route } from '../types';

export function PlayHubPage({ onNavigate }: { onNavigate: (r: Route) => void }) {
  return (
    <div className="playhub-grid">
      {/* 1. Upgrade — Full Width Bright Vibrant Green Card (1:1 Epic Gift) */}
      <button
        id="playhub-upgrade"
        className="playhub-card playhub-wide epic-card-upgrade"
        onClick={() => onNavigate({ name: 'upgrade' })}
      >
        <div className="col" style={{ gap: 6, zIndex: 2, alignItems: 'flex-start' }}>
          <span className="epic-hot-pill">
            <Flame size={12} color="#f97316" /> HOT
          </span>
          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 25, fontWeight: 900, lineHeight: 1.08 }}>Upgrade</div>
            <div style={{ fontSize: 13, opacity: 0.9, marginTop: 3 }}>Choose a dream gift</div>
          </div>
        </div>
        <UpgradeCardVisual />
      </button>

      {/* 2. Race — 1:1 Epic Gift Card */}
      <button
        id="playhub-race"
        className="playhub-card epic-card-race"
        onClick={() => onNavigate({ name: 'race' })}
      >
        <RaceCardVisual />
        <div className="epic-card-foot">
          <div className="row" style={{ gap: 6 }}>
            <span style={{ fontSize: 18, fontWeight: 900 }}>Race</span>
            <span className="epic-new-pill">
              <Sparkles size={10} color="#16a34a" /> NEW
            </span>
          </div>
          <div style={{ fontSize: 11.5, opacity: 0.78 }}>First one wins</div>
        </div>
      </button>

      {/* 3. Mines — 1:1 Epic Gift Card */}
      <button
        id="playhub-mines"
        className="playhub-card epic-card-mines"
        onClick={() => onNavigate({ name: 'mines' })}
      >
        <MinesCardVisual />
        <div className="epic-card-foot">
          <div style={{ fontSize: 18, fontWeight: 900 }}>Mines</div>
          <div style={{ fontSize: 11.5, opacity: 0.85 }}>Dodge the mines</div>
        </div>
      </button>

      {/* 4. Spins — 1:1 Epic Gift Card */}
      <button
        id="playhub-spins"
        className="playhub-card epic-card-spins"
        onClick={() => onNavigate({ name: 'spins' })}
      >
        <SpinsCardVisual />
        <div className="epic-card-foot">
          <div style={{ fontSize: 18, fontWeight: 900 }}>Spins</div>
          <div style={{ fontSize: 11.5, opacity: 0.88 }}>Match the gifts</div>
        </div>
      </button>

      {/* 5. Plinko — 1:1 Epic Gift Card */}
      <button
        id="playhub-plinko"
        className="playhub-card epic-card-plinko"
        onClick={() => onNavigate({ name: 'plinko' })}
      >
        <PlinkoCardVisual />
        <div className="epic-card-foot">
          <div style={{ fontSize: 18, fontWeight: 900 }}>Plinko</div>
          <div style={{ fontSize: 11.5, opacity: 0.88 }}>Win up to 1000x</div>
        </div>
      </button>

      {/* 6. Dice — 1:1 Epic Gift Card */}
      <button
        id="playhub-dice"
        className="playhub-card epic-card-dice"
        onClick={() => onNavigate({ name: 'dice' })}
      >
        <DiceCardVisual />
        <div className="epic-card-foot">
          <div style={{ fontSize: 18, fontWeight: 900 }}>Dice</div>
          <div style={{ fontSize: 11.5, opacity: 0.86 }}>Higher or Lower</div>
        </div>
      </button>

      {/* 7. Crafts — 1:1 Epic Gift Card */}
      <button
        id="playhub-crafts"
        className="playhub-card epic-card-crafts"
        onClick={() => onNavigate({ name: 'crafts' })}
      >
        <CraftsCardVisual />
        <div className="epic-card-foot">
          <div style={{ fontSize: 18, fontWeight: 900 }}>Crafts</div>
          <div style={{ fontSize: 11.5, opacity: 0.88 }}>Merge your gifts</div>
        </div>
      </button>

      {/* 8. Escape — Full Width Neon Rotating Ring Card */}
      <button
        id="playhub-escape"
        className="playhub-card playhub-wide epic-card-escape"
        onClick={() => onNavigate({ name: 'escape' })}
      >
        <div className="col" style={{ gap: 6, zIndex: 2, alignItems: 'flex-start' }}>
          <span className="epic-new-pill">
            <Sparkles size={11} color="#16a34a" /> NEW
          </span>
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 23, fontWeight: 900, lineHeight: 1.08 }}>Escape</div>
            <div style={{ fontSize: 12.5, opacity: 0.88, marginTop: 3 }}>Bounce &amp; escape to win</div>
          </div>
        </div>
        <EscapeCardVisual />
      </button>
    </div>
  );
}
