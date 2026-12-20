import { useEffect, useState } from 'react';
import { Dices, Flame, Grid3X3, Hammer, Orbit, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { apiRequest } from '../api/client';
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
import { TonIcon } from '../components/TonIcon';
import type { RaceState, Route } from '../types';

export function PlayHubPage({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const [racePot, setRacePot] = useState(12.68);

  useEffect(() => {
    apiRequest<RaceState>('/games/race/state')
      .then((s) => setRacePot(s.totalPot))
      .catch(() => {});
  }, []);

  return (
    <div className="playhub-grid">
      {/* 1. Upgrade — Full Width Bright Green Card */}
      <button
        id="playhub-upgrade"
        className="playhub-card playhub-wide"
        style={{ background: 'linear-gradient(125deg, #16a34a 0%, #22c55e 52%, #15803d 100%)' }}
        onClick={() => onNavigate({ name: 'upgrade' })}
      >
        <div className="col" style={{ gap: 4 }}>
          <span className="banner-tag" style={{ width: 'fit-content' }}>
            <Flame size={11} /> HOT
          </span>
          <div style={{ fontSize: 22, fontWeight: 900 }}>Upgrade</div>
          <div style={{ fontSize: 12, opacity: 0.92 }}>Chance to dream gift</div>
        </div>
        <UpgradeCardVisual />
      </button>

      {/* 2. Escape — NEW Rotating Ring Game */}
      <button
        id="playhub-escape"
        className="playhub-card"
        style={{ background: 'linear-gradient(145deg, #0f172a 0%, #1d4ed8 68%, #0ea5e9 100%)' }}
        onClick={() => onNavigate({ name: 'escape' })}
      >
        <div className="row-between">
          <Orbit size={18} color="#93c5fd" />
          <span className="pill-stat" style={{ background: 'rgba(74,222,128,0.22)', color: '#86efac', fontSize: 10 }}>
            NEW
          </span>
        </div>
        <EscapeCardVisual />
        <div>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Escape</div>
          <div style={{ fontSize: 11, opacity: 0.88 }}>Bounce &amp; escape to win</div>
        </div>
      </button>

      {/* 3. Race */}
      <button
        id="playhub-race"
        className="playhub-card"
        style={{ background: 'linear-gradient(145deg, #1e1b4b 0%, #312e81 60%, #1e1b4b 100%)' }}
        onClick={() => onNavigate({ name: 'race' })}
      >
        <div className="row-between">
          <Trophy size={18} color="#fbbf24" />
          <span className="pill-stat" style={{ background: 'rgba(56,189,248,0.2)', color: '#7dd3fc' }}>
            <TonIcon size={11} /> {racePot.toFixed(2)}
          </span>
        </div>
        <RaceCardVisual />
        <div>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Race</div>
          <div style={{ fontSize: 11, opacity: 0.85 }}>Pick the winner</div>
        </div>
      </button>

      {/* 4. Mines */}
      <button
        id="playhub-mines"
        className="playhub-card"
        style={{ background: 'linear-gradient(145deg, #0284c7 0%, #2563eb 100%)' }}
        onClick={() => onNavigate({ name: 'mines' })}
      >
        <Grid3X3 size={18} color="#e0f2fe" />
        <MinesCardVisual />
        <div>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Mines</div>
          <div style={{ fontSize: 11, opacity: 0.88 }}>Avoid bombs, cash out</div>
        </div>
      </button>

      {/* 5. Spins */}
      <button
        id="playhub-spins"
        className="playhub-card"
        style={{ background: 'linear-gradient(145deg, #db2777 0%, #c026d3 100%)' }}
        onClick={() => onNavigate({ name: 'spins' })}
      >
        <Sparkles size={18} color="#fef08a" />
        <SpinsCardVisual />
        <div>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Spins</div>
          <div style={{ fontSize: 11, opacity: 0.88 }}>Spin &amp; win big</div>
        </div>
      </button>

      {/* 6. Plinko */}
      <button
        id="playhub-plinko"
        className="playhub-card"
        style={{ background: 'linear-gradient(145deg, #7c3aed 0%, #4c1d95 100%)' }}
        onClick={() => onNavigate({ name: 'plinko' })}
      >
        <TrendingUp size={18} color="#e9d5ff" />
        <PlinkoCardVisual />
        <div>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Plinko</div>
          <div style={{ fontSize: 11, opacity: 0.88 }}>Drop ball to win</div>
        </div>
      </button>

      {/* 7. Dice */}
      <button
        id="playhub-dice"
        className="playhub-card"
        style={{ background: 'linear-gradient(145deg, #1d4ed8 0%, #1e293b 100%)' }}
        onClick={() => onNavigate({ name: 'dice' })}
      >
        <Dices size={18} color="#93c5fd" />
        <DiceCardVisual />
        <div>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Dice</div>
          <div style={{ fontSize: 11, opacity: 0.88 }}>Roll higher or lower</div>
        </div>
      </button>

      {/* 8. Crafts */}
      <button
        id="playhub-crafts"
        className="playhub-card"
        style={{ background: 'linear-gradient(145deg, #ea580c 0%, #b45309 100%)' }}
        onClick={() => onNavigate({ name: 'crafts' })}
      >
        <Hammer size={18} color="#fef08a" />
        <CraftsCardVisual />
        <div>
          <div style={{ fontSize: 16, fontWeight: 900 }}>Crafts</div>
          <div style={{ fontSize: 11, opacity: 0.88 }}>Combine gifts up to x100</div>
        </div>
      </button>
    </div>
  );
}
