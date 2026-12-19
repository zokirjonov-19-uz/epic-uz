import { useRef, useState } from 'react';
import { ArrowLeftRight, Dices } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { TonIcon } from '../components/TonIcon';
import { playLaunch, playLose, playWin } from '../utils/sound';

interface DicePageProps {
  onBalanceUpdate: (bal: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function DicePage({ onBalanceUpdate, onToast }: DicePageProps) {
  const [threshold, setThreshold] = useState(50);
  const [mode, setMode] = useState<'higher' | 'lower'>('higher');
  const [bet, setBet] = useState('0.5');
  const [history, setHistory] = useState<Array<{ roll: number; won: boolean }>>([
    { roll: 25.46, won: false },
    { roll: 3.34, won: false },
    { roll: 32.69, won: false },
    { roll: 38.34, won: false },
    { roll: 14.8, won: false },
    { roll: 82.43, won: true },
  ]);
  const [displayRoll, setDisplayRoll] = useState<number>(50);
  const [hasRolled, setHasRolled] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<{ won: boolean; payout: number; mult: number } | null>(null);
  const animRef = useRef<number | null>(null);

  const winChance = mode === 'higher' ? Math.round((100 - threshold) * 100) / 100 : threshold;
  const multiplier = Math.floor((98 / Math.max(2, winChance)) * 100) / 100;

  const handleRoll = async () => {
    if (rolling) return;
    setRolling(true);
    setHasRolled(true);
    setLastOutcome(null);
    playLaunch();
    triggerHaptic('light');

    try {
      const res = await apiRequest('/games/dice/roll', {
        method: 'POST',
        body: JSON.stringify({ bet: parseFloat(bet), threshold, mode }),
      });

      // Smooth 560ms rolling animation gliding from current position through random bounces to target
      const startVal = displayRoll;
      const targetVal = Number(res.roll);
      const startTime = performance.now();
      const duration = 560;

      if (animRef.current) cancelAnimationFrame(animRef.current);

      const tick = (now: number) => {
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / duration);
        // Ease-out cubic with subtle oscillation during the first 60% of the roll
        const ease = 1 - Math.pow(1 - p, 3);
        const wobble = p < 0.65 ? Math.sin(p * Math.PI * 5) * (1 - p) * 18 : 0;
        const val = Math.max(0, Math.min(99.99, startVal + (targetVal - startVal) * ease + wobble));
        setDisplayRoll(Math.round(val * 100) / 100);

        if (p < 1) {
          animRef.current = requestAnimationFrame(tick);
        } else {
          setDisplayRoll(targetVal);
          setRolling(false);
          setLastOutcome({ won: res.won, payout: res.payout, mult: res.multiplier });
          setHistory((prev) => [{ roll: targetVal, won: res.won }, ...prev].slice(0, 10));
          onBalanceUpdate(res.balance);
          if (res.won) playWin();
          else playLose();
          triggerHaptic(res.won ? 'heavy' : 'light');
          onToast(
            res.won
              ? `Rolled ${targetVal.toFixed(2)}! Won +${res.payout.toFixed(2)} TON (${res.multiplier}x)`
              : `Rolled ${targetVal.toFixed(2)} — missed`,
            res.won ? 'success' : 'error'
          );
        }
      };
      animRef.current = requestAnimationFrame(tick);
    } catch (err: any) {
      setRolling(false);
      onToast(err.message, 'error');
    }
  };

  const trackBg =
    mode === 'higher'
      ? `linear-gradient(90deg, #ef4444 0% ${threshold}%, #22c55e ${threshold}% 100%)`
      : `linear-gradient(90deg, #22c55e 0% ${threshold}%, #ef4444 ${threshold}% 100%)`;

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* Roll History Pills */}
      <div className="live-drops-scroll" style={{ gap: 6 }}>
        {history.map((h, i) => (
          <span
            key={i}
            style={{
              padding: '5px 10px',
              borderRadius: 9,
              fontSize: 12,
              fontWeight: 800,
              background: h.won ? 'rgba(34,197,94,0.22)' : 'rgba(255,255,255,0.06)',
              border: h.won ? '1px solid rgba(74,222,128,0.4)' : '1px solid transparent',
              color: h.won ? '#4ade80' : '#94a3b8',
              flexShrink: 0,
            }}
          >
            {h.roll.toFixed(2)}
          </span>
        ))}
      </div>

      {/* Animated Dice Result Stage */}
      <div
        className={`dice-stage ${
          rolling ? 'rolling' : lastOutcome ? (lastOutcome.won ? 'won' : 'lost') : ''
        }`}
      >
        <div className={`dice-cube-badge ${rolling ? 'shaking' : ''}`}>
          <svg width="46" height="46" viewBox="0 0 64 64" fill="none">
            <defs>
              <linearGradient id="diceStageGrad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={lastOutcome ? (lastOutcome.won ? '#4ade80' : '#f87171') : '#8b5cf6'} />
                <stop offset="100%" stopColor={lastOutcome ? (lastOutcome.won ? '#15803d' : '#991b1b') : '#4338ca'} />
              </linearGradient>
            </defs>
            <rect x="8" y="8" width="48" height="48" rx="13" fill="url(#diceStageGrad)" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />
            <circle cx="22" cy="22" r="4" fill="#fff" />
            <circle cx="42" cy="22" r="4" fill="#fff" />
            <circle cx="32" cy="32" r="4" fill="#fde047" />
            <circle cx="22" cy="42" r="4" fill="#fff" />
            <circle cx="42" cy="42" r="4" fill="#fff" />
          </svg>
        </div>

        <div className="col" style={{ gap: 2, alignItems: 'center' }}>
          <div
            className="dice-big-number"
            style={{
              color: rolling
                ? '#e2e8f0'
                : lastOutcome
                  ? lastOutcome.won
                    ? '#4ade80'
                    : '#f87171'
                  : '#ffffff',
            }}
          >
            {displayRoll.toFixed(2)}
          </div>
          {lastOutcome && !rolling ? (
            <span
              className="pill-stat"
              style={{
                background: lastOutcome.won ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)',
                color: lastOutcome.won ? '#4ade80' : '#fca5a5',
              }}
            >
              {lastOutcome.won ? `WIN +${lastOutcome.payout.toFixed(2)} TON` : 'MISSED'}
            </span>
          ) : (
            <span className="small-label">{rolling ? 'Rolling...' : `Roll ${mode} than ${threshold}`}</span>
          )}
        </div>
      </div>

      {/* 0–100 Red/Green Slider Panel with Smooth Gliding Result Pin */}
      <div className="panel col" style={{ padding: '26px 16px 16px', gap: 14 }}>
        <div style={{ position: 'relative', paddingTop: 14 }}>
          {/* Animated Roll Pin sliding along track */}
          {hasRolled && (
            <div
              className={`dice-roll-pin ${
                rolling ? 'rolling' : lastOutcome?.won ? 'won' : 'lost'
              }`}
              style={{ left: `clamp(16px, ${displayRoll}%, calc(100% - 16px))` }}
            >
              <span>{displayRoll.toFixed(2)}</span>
              <i className="dice-pin-arrow" />
            </div>
          )}

          <input
            type="range"
            min={5}
            max={95}
            step={1}
            value={threshold}
            disabled={rolling}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="dice-range"
            style={{ background: trackBg }}
          />
          <div className="row-between" style={{ fontSize: 11, color: '#64748b', fontWeight: 700, marginTop: 6 }}>
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div className="panel" style={{ background: 'var(--bg-input)', padding: 10 }}>
            <div className="small-label">Multiplier</div>
            <div style={{ fontSize: 18, fontWeight: 900, marginTop: 2 }}>{multiplier.toFixed(2)}x</div>
          </div>
          <button
            className="panel"
            style={{ background: 'var(--bg-input)', padding: 10, textAlign: 'left' }}
            onClick={() => setMode((m) => (m === 'higher' ? 'lower' : 'higher'))}
          >
            <div className="row-between">
              <span className="small-label">Roll {mode === 'higher' ? 'Higher' : 'Lower'}</span>
              <ArrowLeftRight size={13} color="#a78bfa" />
            </div>
            <div style={{ fontSize: 18, fontWeight: 900, marginTop: 2 }}>{threshold.toFixed(2)}</div>
          </button>
        </div>

        <div className="panel row-between" style={{ background: 'var(--bg-input)', padding: 10 }}>
          <span className="small-label">Chance of winning</span>
          <span style={{ fontSize: 18, fontWeight: 900, color: '#4ade80' }}>{winChance.toFixed(2)}%</span>
        </div>
      </div>

      {/* Bet Controls */}
      <div className="panel col" style={{ gap: 8, background: '#14151e' }}>
        <div className="row" style={{ gap: 8 }}>
          <div className="amount-input-wrap" style={{ flex: 1 }}>
            <input
              type="number"
              step="0.1"
              className="amount-input-clean"
              value={bet}
              onChange={(e) => setBet(e.target.value)}
              placeholder="TON amount"
            />
            <TonIcon size={16} />
          </div>
          <button
            className="btn-secondary"
            style={{ padding: '10px 12px', borderRadius: 12, fontWeight: 800, fontSize: 12 }}
            onClick={() => setBet((b) => String(Math.max(0.1, Math.round((parseFloat(b) || 0.5) * 50) / 100)))}
          >
            1/2
          </button>
          <button
            className="btn-secondary"
            style={{ padding: '10px 12px', borderRadius: 12, fontWeight: 800, fontSize: 12 }}
            onClick={() => setBet((b) => String(Math.min(500, Math.round((parseFloat(b) || 0.5) * 200) / 100)))}
          >
            2x
          </button>
        </div>
        <button className="btn-primary" style={{ padding: '14px 16px' }} onClick={handleRoll} disabled={rolling}>
          <Dices size={18} />
          <span>{rolling ? 'Rolling...' : `Place Bet (${bet} TON)`}</span>
        </button>
      </div>
    </div>
  );
}
