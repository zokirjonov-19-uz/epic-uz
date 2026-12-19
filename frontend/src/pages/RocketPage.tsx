import { useEffect, useState } from 'react';
import { Rocket } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { GiftArtwork } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';
import type { RocketState, UserProfile } from '../types';

interface RocketPageProps {
  user: UserProfile | null;
  onBalanceUpdate: (bal: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function RocketPage({ user, onBalanceUpdate, onToast }: RocketPageProps) {
  const [state, setState] = useState<RocketState | null>(null);
  const [betAmount, setBetAmount] = useState('0.5');
  const [autoCashout, setAutoCashout] = useState('2.0');
  const [showBetSheet, setShowBetSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest<RocketState>('/games/rocket/state').then(setState).catch(() => {});
    const socket = getSocket();
    const onUpdate = (next: RocketState) => setState(next);
    socket.on('rocket:state', onUpdate);
    return () => {
      socket.off('rocket:state', onUpdate);
    };
  }, []);

  const myBet = state?.players.find((p) => p.userId === user?.id);

  const handlePlaceBet = async () => {
    setBusy(true);
    try {
      const res = await apiRequest('/games/rocket/bet', {
        method: 'POST',
        body: JSON.stringify({
          amount: parseFloat(betAmount),
          autoCashout: parseFloat(autoCashout) || undefined,
        }),
      });
      onBalanceUpdate(res.balance);
      setShowBetSheet(false);
      triggerHaptic('medium');
      onToast(`Bet ${betAmount} TON placed for Rocket #${state?.roundId}`, 'success');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    setBusy(true);
    try {
      const res = await apiRequest('/games/rocket/cashout', { method: 'POST' });
      onBalanceUpdate(res.balance);
      triggerHaptic('heavy');
      onToast(`Cashed out at ${res.multiplier}x (+${res.payout} TON)!`, 'success');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const rocketTilt = state?.phase === 'flying' ? Math.min(42, (state.multiplier - 1) * 14) : 0;
  const rocketY = state?.phase === 'flying' ? Math.min(45, (state.multiplier - 1) * 12) : 0;
  const rocketGlow =
    state?.rocketSkin === 'red' ? '#ef4444' : state?.rocketSkin === 'gold' ? '#f59e0b' : '#22c55e';

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Starfield Rocket Arena matching video */}
      <div
        className="panel"
        style={{
          height: 215,
          position: 'relative',
          overflow: 'hidden',
          background:
            'radial-gradient(circle at 50% 60%, rgba(56,189,248,0.16), #0a0b12 72%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Decorative star dots */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'radial-gradient(1.5px 1.5px at 20% 25%, #fff, transparent), radial-gradient(1.5px 1.5px at 78% 30%, #93c5fd, transparent), radial-gradient(1.5px 1.5px at 45% 75%, #fff, transparent), radial-gradient(2px 2px at 84% 72%, #c4b5fd, transparent), radial-gradient(1.5px 1.5px at 14% 68%, #fff, transparent)',
            opacity: 0.7,
            pointerEvents: 'none',
          }}
        />

        {state?.phase === 'countdown' && (
          <div style={{ textAlign: 'center', zIndex: 2 }}>
            <div
              style={{
                width: 86,
                height: 86,
                borderRadius: '50%',
                border: '4px solid #38bdf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 38,
                fontWeight: 900,
                boxShadow: '0 0 28px rgba(56,189,248,0.4)',
                margin: '0 auto 8px',
              }}
            >
              {state.countdown}
            </div>
            <span className="small-label">Launching next flight...</span>
          </div>
        )}

        {state?.phase === 'flying' && (
          <div style={{ textAlign: 'center', zIndex: 2 }}>
            <div
              style={{
                transform: `translateY(${-rocketY * 0.4}px) rotate(${-rocketTilt}deg)`,
                transition: 'transform 0.1s linear',
                filter: `drop-shadow(0 0 22px ${rocketGlow})`,
                marginBottom: 6,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <GiftArtwork
                iconKey={state.rocketSkin === 'red' ? 'flame' : state.rocketSkin === 'gold' ? 'pepe' : 'rocket'}
                size={84}
              />
            </div>
            <div style={{ fontSize: 40, fontWeight: 900, color: '#fff', textShadow: `0 0 24px ${rocketGlow}` }}>
              {state.multiplier.toFixed(2)}x
            </div>
          </div>
        )}

        {state?.phase === 'crashed' && (
          <div style={{ textAlign: 'center', zIndex: 2 }}>
            <div style={{ fontSize: 44, fontWeight: 900, color: '#ef4444', textShadow: '0 0 24px rgba(239,68,68,0.55)' }}>
              {state.multiplier.toFixed(2)}x
            </div>
            <span style={{ color: '#fca5a5', fontWeight: 800, fontSize: 13 }}>CRASHED!</span>
          </div>
        )}
      </div>

      {/* History Multiplier Pills */}
      <div className="live-drops-scroll" style={{ gap: 6 }}>
        {state?.history.map((m, idx) => {
          const bg =
            m >= 10
              ? 'rgba(245, 158, 11, 0.25)'
              : m >= 2
                ? 'rgba(139, 92, 246, 0.28)'
                : m >= 1.3
                  ? 'rgba(14, 165, 233, 0.25)'
                  : 'rgba(239, 68, 68, 0.22)';
          const col = m >= 10 ? '#fbbf24' : m >= 2 ? '#c4b5fd' : m >= 1.3 ? '#38bdf8' : '#f87171';
          return (
            <span
              key={idx}
              style={{
                padding: '5px 10px',
                borderRadius: 9,
                fontSize: 11,
                fontWeight: 800,
                background: bg,
                color: col,
                flexShrink: 0,
              }}
            >
              {m.toFixed(2)}x
            </span>
          );
        })}
      </div>

      {/* Primary Action Button */}
      {myBet && state?.phase === 'flying' && myBet.cashedOutAt === null ? (
        <button className="btn-primary btn-green" onClick={handleCashout} disabled={busy}>
          <Rocket size={18} />
          <span>Cash Out {(myBet.amount * state.multiplier).toFixed(2)} TON ({state.multiplier.toFixed(2)}x)</span>
        </button>
      ) : myBet && state?.phase === 'countdown' ? (
        <button className="btn-primary btn-secondary" disabled>
          Bet Placed: {myBet.amount} TON (Waiting for launch...)
        </button>
      ) : (
        <button
          className="btn-primary btn-blue"
          onClick={() => setShowBetSheet((s) => !s)}
          disabled={state?.phase !== 'countdown'}
        >
          <span>{state?.phase === 'countdown' ? 'Place bet' : 'Wait for next flight'}</span>
        </button>
      )}

      {/* Quick Bet Sheet */}
      {showBetSheet && state?.phase === 'countdown' && (
        <div className="panel col" style={{ gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="small-label">Bet (TON)</label>
              <input
                type="number"
                step="0.1"
                className="input-field"
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="small-label">Auto Cashout (x)</label>
              <input
                type="number"
                step="0.1"
                className="input-field"
                value={autoCashout}
                onChange={(e) => setAutoCashout(e.target.value)}
              />
            </div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {[0.1, 0.5, 1, 2, 5].map((v) => (
              <button
                key={v}
                className="btn-secondary"
                style={{ flex: 1, padding: '7px 4px', borderRadius: 9, fontSize: 12, fontWeight: 700 }}
                onClick={() => setBetAmount(String(v))}
              >
                {v}
              </button>
            ))}
          </div>
          <button className="btn-primary btn-blue" onClick={handlePlaceBet} disabled={busy}>
            Confirm Bet ({betAmount} TON)
          </button>
        </div>
      )}

      {/* Live Players List */}
      <div className="col" style={{ gap: 6 }}>
        {state?.players.map((p) => {
          const won = p.cashedOutAt !== null;
          return (
            <div
              key={p.id}
              className="panel row-between"
              style={{
                padding: '9px 12px',
                borderColor: won ? 'rgba(34, 197, 94, 0.45)' : undefined,
                background: won ? 'rgba(34, 197, 94, 0.1)' : undefined,
              }}
            >
              <div className="row" style={{ gap: 10 }}>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    background: p.avatarColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: 13,
                  }}
                >
                  {p.username[0]?.toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{p.username}</div>
                  <div className="row" style={{ gap: 4, fontSize: 11, color: '#94a3b8' }}>
                    <TonIcon size={11} /> {p.amount.toFixed(2)}
                    {won && <span style={{ color: '#4ade80', fontWeight: 800 }}>x{p.cashedOutAt?.toFixed(2)}</span>}
                  </div>
                </div>
              </div>
              <div className="row" style={{ fontWeight: 800, color: won ? '#4ade80' : '#38bdf8' }}>
                <TonIcon size={13} />
                <span>
                  {won
                    ? p.payout.toFixed(2)
                    : state.phase === 'flying'
                      ? (p.amount * state.multiplier).toFixed(2)
                      : p.amount.toFixed(2)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
