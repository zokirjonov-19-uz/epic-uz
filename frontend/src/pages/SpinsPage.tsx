import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, RefreshCw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { GiftArtwork } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';

interface SpinsPageProps {
  onBalanceUpdate: (bal: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_KEYS = ['pepe', 'diamond_ring', 'heart_locket', 'scared_cat', 'astral_shard', 'cake', 'cupcake', 'ice_cream', 'scatter_star'];

function makeInitialGrid(): string[][] {
  return Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 6 }, (_, c) => DEFAULT_KEYS[(r * 6 + c) % DEFAULT_KEYS.length])
  );
}

export function SpinsPage({ onBalanceUpdate, onToast }: SpinsPageProps) {
  const [grid, setGrid] = useState<string[][]>(makeInitialGrid);
  const [winningKeys, setWinningKeys] = useState<string[]>([]);
  const [bet, setBet] = useState(0.2);
  const [doubleChance, setDoubleChance] = useState(false);
  const [autoSpin, setAutoSpin] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [lastWin, setLastWin] = useState<number>(0);
  const autoRef = useRef(false);
  autoRef.current = autoSpin;

  const doSpin = async (buyFeature = false) => {
    if (spinning) return;
    setSpinning(true);
    setWinningKeys([]);
    setLastWin(0);
    triggerHaptic('light');

    try {
      const res = await apiRequest('/games/spins/play', {
        method: 'POST',
        body: JSON.stringify({ bet, doubleChance, buyFeature }),
      });

      setTimeout(() => {
        setGrid(res.grid);
        setWinningKeys(res.winningKeys || []);
        setLastWin(res.payout);
        onBalanceUpdate(res.balance);
        setSpinning(false);
        if (res.payout > 0) {
          triggerHaptic('heavy');
          onToast(`WIN +${res.payout.toFixed(2)} TON (${res.multiplier}x)!`, 'success');
        }
      }, 650);
    } catch (err: any) {
      setSpinning(false);
      setAutoSpin(false);
      onToast(err.message, 'error');
    }
  };

  useEffect(() => {
    if (!autoSpin || spinning) return;
    const t = window.setTimeout(() => {
      if (autoRef.current) doSpin(false);
    }, 900);
    return () => window.clearTimeout(t);
  }, [autoSpin, spinning]);

  const adjustBet = (delta: number) => {
    setBet((b) => Math.max(0.1, Math.min(50, Math.round((b + delta) * 100) / 100)));
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* 6x5 Slot Machine Grid matching video */}
      <div className="slot-grid">
        {grid.map((row, rIdx) =>
          row.map((key, cIdx) => {
            const isWin = !spinning && winningKeys.includes(key);
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`slot-cell ${isWin ? 'win' : ''} ${spinning ? 'spinning' : ''}`}
              >
                <GiftArtwork iconKey={key} size={36} />
              </div>
            );
          })
        )}
      </div>

      {lastWin > 0 && (
        <div
          className="panel row-between"
          style={{
            padding: '8px 14px',
            background: 'rgba(34,197,94,0.16)',
            borderColor: '#4ade80',
          }}
        >
          <span style={{ fontWeight: 800, color: '#4ade80' }}>LAST WIN</span>
          <span className="row" style={{ fontWeight: 900, fontSize: 16, color: '#fde047' }}>
            <TonIcon size={15} /> +{lastWin.toFixed(2)}
          </span>
        </div>
      )}

      {/* Bet Adjuster & Controls */}
      <div className="panel col" style={{ gap: 12 }}>
        <div className="row-between">
          <button className="back-btn" onClick={() => adjustBet(-0.1)} disabled={spinning}>
            <Minus size={16} />
          </button>
          <div className="row" style={{ fontSize: 18, fontWeight: 900 }}>
            <span>{bet.toFixed(2)}</span>
            <TonIcon size={16} />
          </div>
          <button className="back-btn" onClick={() => adjustBet(0.1)} disabled={spinning}>
            <Plus size={16} />
          </button>
        </div>

        <div className="row-between" style={{ padding: '0 8px' }}>
          <button
            className="col"
            style={{ alignItems: 'center', gap: 4, color: soundOn ? '#e2e8f0' : '#64748b' }}
            onClick={() => setSoundOn((s) => !s)}
          >
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span className="small-label">Sound</span>
          </button>

          <button
            id="btn-spins-spin"
            onClick={() => doSpin(false)}
            disabled={spinning}
            style={{
              width: 68,
              height: 68,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #a855f7, #6d28d9)',
              boxShadow: '0 0 24px rgba(168, 85, 247, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid rgba(255,255,255,0.3)',
            }}
          >
            <RefreshCw size={28} color="#fff" style={{ animation: spinning ? 'spin 0.6s linear infinite' : undefined }} />
          </button>

          <button
            className="col"
            style={{ alignItems: 'center', gap: 4, color: autoSpin ? '#4ade80' : '#64748b' }}
            onClick={() => setAutoSpin((a) => !a)}
          >
            <div
              style={{
                width: 34,
                height: 18,
                borderRadius: 999,
                background: autoSpin ? '#22c55e' : '#334155',
                padding: 2,
                display: 'flex',
                justifyContent: autoSpin ? 'flex-end' : 'flex-start',
              }}
            >
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: '#fff' }} />
            </div>
            <span className="small-label">Auto Spin</span>
          </button>
        </div>
      </div>

      {/* Buy Features & Double Chance Buttons matching video */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button
          className="btn-primary"
          style={{ background: 'linear-gradient(135deg, #f97316, #ea580c)', flexDirection: 'column', gap: 2, padding: 12 }}
          onClick={() => doSpin(true)}
          disabled={spinning}
        >
          <span className="row" style={{ fontSize: 13 }}><Sparkles size={14} /> Buy Features</span>
          <span style={{ fontSize: 12, opacity: 0.9 }}>{(bet * 100).toFixed(2)} TON</span>
        </button>

        <button
          className="btn-primary"
          style={{
            background: doubleChance
              ? 'linear-gradient(135deg, #22c55e, #15803d)'
              : 'linear-gradient(135deg, #0d9488, #0f766e)',
            flexDirection: 'column',
            gap: 2,
            padding: 12,
            border: doubleChance ? '2px solid #86efac' : undefined,
          }}
          onClick={() => setDoubleChance((d) => !d)}
        >
          <span style={{ fontSize: 13 }}>Double Chance {doubleChance ? 'ON' : 'OFF'}</span>
          <span style={{ fontSize: 12, opacity: 0.9 }}>{(bet * 1.25).toFixed(2)} TON</span>
        </button>
      </div>
    </div>
  );
}
