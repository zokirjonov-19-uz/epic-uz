import { useEffect, useState } from 'react';
import { Flag, Trophy } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { GiftArtwork } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';
import type { RaceState } from '../types';

interface RacePageProps {
  onBalanceUpdate: (bal: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function RacePage({ onBalanceUpdate, onToast }: RacePageProps) {
  const [state, setState] = useState<RaceState | null>(null);
  const [selectedRacer, setSelectedRacer] = useState('jolly_chimp');
  const [amount, setAmount] = useState('0.5');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest<RaceState>('/games/race/state').then(setState).catch(() => {});
    const socket = getSocket();
    const onUpdate = (next: RaceState) => setState(next);
    socket.on('race:state', onUpdate);
    return () => {
      socket.off('race:state', onUpdate);
    };
  }, []);

  const handleBet = async () => {
    setBusy(true);
    try {
      const res = await apiRequest('/games/race/bet', {
        method: 'POST',
        body: JSON.stringify({ racerId: selectedRacer, amount: parseFloat(amount) }),
      });
      onBalanceUpdate(res.balance);
      triggerHaptic('medium');
      onToast(`Bet ${amount} TON on racer!`, 'success');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const winnerRacer = state?.racers.find((r) => r.id === state.winnerId);

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Retro Neon City Skyline Track matching Epic Gift video */}
      <div
        className="panel col"
        style={{
          padding: 12,
          background: 'linear-gradient(180deg, #1b1136 0%, #131320 42%, #0e0f18 100%)',
          position: 'relative',
          overflow: 'hidden',
          gap: 6,
        }}
      >
        <div className="row-between" style={{ marginBottom: 4 }}>
          <span className="pill-stat" style={{ background: 'rgba(124,58,237,0.3)', color: '#e9d5ff' }}>
            {state?.phase === 'betting' ? (
              <span>Starts in {state.countdown}s</span>
            ) : state?.phase === 'racing' ? (
              <>
                <Flag size={12} /> <span>Photo Finish!</span>
              </>
            ) : (
              <>
                <Trophy size={12} color="#fbbf24" /> <span>{winnerRacer?.name || 'Winner'} wins!</span>
              </>
            )}
          </span>
          <span className="row" style={{ fontSize: 12, fontWeight: 800 }}>
            <TonIcon size={13} /> {(state?.totalPot ?? 0).toFixed(2)}
          </span>
        </div>

        {/* 6 Racing Lanes */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 5 }}>
          {/* Finish line */}
          <div
            style={{
              position: 'absolute',
              right: 12,
              top: 0,
              bottom: 0,
              width: 8,
              backgroundImage: 'repeating-linear-gradient(0deg, #fff 0 6px, #0f172a 6px 12px)',
              opacity: 0.75,
              borderRadius: 2,
            }}
          />

          {state?.racers.map((r) => (
            <div
              key={r.id}
              style={{
                height: 28,
                borderRadius: 8,
                background: 'rgba(255,255,255,0.04)',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                padding: '0 8px',
                border: selectedRacer === r.id ? `1px solid ${r.color}` : '1px solid transparent',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${Math.min(94, r.progress)}%`,
                  background: `linear-gradient(90deg, transparent, ${r.color}44)`,
                  borderRadius: 8,
                  transition: 'width 0.16s linear',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: `calc(${Math.min(86, r.progress)}% + 4px)`,
                  transition: 'left 0.16s linear',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  zIndex: 2,
                }}
              >
                <GiftArtwork iconKey={r.iconKey} size={24} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 6 Racer Selection Cards (3x2 grid matching video) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7 }}>
        {state?.racers.map((r) => {
          const isSel = selectedRacer === r.id;
          return (
            <button
              key={r.id}
              className="panel col"
              style={{
                padding: 9,
                gap: 4,
                borderColor: isSel ? r.color : undefined,
                background: isSel ? `${r.color}22` : undefined,
                alignItems: 'flex-start',
              }}
              onClick={() => setSelectedRacer(r.id)}
            >
              <div className="row-between" style={{ width: '100%' }}>
                <span style={{ fontSize: 14, fontWeight: 900, color: r.color }}>{r.odds}x</span>
                <GiftArtwork iconKey={r.iconKey} size={26} />
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%', textAlign: 'left' }}>
                {r.name}
              </div>
              <div className="row" style={{ fontSize: 10, color: '#94a3b8' }}>
                <TonIcon size={10} /> {r.totalBet.toFixed(1)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Bet Controls */}
      <div className="panel col" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <input
            type="number"
            step="0.1"
            className="input-field"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="TON amount"
          />
          <button
            className="btn-primary btn-green"
            style={{ width: 'auto', padding: '11px 18px', flexShrink: 0 }}
            onClick={handleBet}
            disabled={busy || state?.phase !== 'betting'}
          >
            <Flag size={16} />
            <span>{state?.phase === 'betting' ? 'Bet' : 'Racing...'}</span>
          </button>
        </div>
      </div>

      {/* Winner Banner */}
      {state?.phase === 'finished' && winnerRacer && (
        <div className="panel col" style={{ borderColor: '#22c55e', background: 'rgba(34,197,94,0.12)', gap: 8 }}>
          <div className="row">
            <Trophy size={20} color="#4ade80" />
            <div>
              <div style={{ fontWeight: 900, fontSize: 15 }}>
                WINNER: {winnerRacer.name} ({winnerRacer.odds}x)
              </div>
              <div className="muted">Round #{state.roundId}</div>
            </div>
          </div>
          {state.winners.map((w) => (
            <div key={w.id} className="row-between" style={{ fontSize: 12 }}>
              <span style={{ fontWeight: 700 }}>{w.username}</span>
              <span style={{ color: '#4ade80', fontWeight: 800 }}>+{w.payout.toFixed(2)} TON</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
