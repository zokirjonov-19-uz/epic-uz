import { useEffect, useState } from 'react';
import { Rocket } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { TonIcon } from '../components/TonIcon';
import { formatTon } from '../utils/formatNumber';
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

  const activeModel = state?.rocketModel || {
    id: 'classic',
    name: 'Stellar Rocket',
    imageUrl: '/gifts/rocket.webp',
    glow: '#38bdf8',
  };
  const rocketGlow = activeModel.glow || '#38bdf8';
  const progressRatio = state?.phase === 'flying' ? Math.min(1, Math.log(Math.max(1, state.multiplier)) / 2.2) : 0;
  const rocketX = state?.phase === 'flying' ? -42 + progressRatio * 84 : 0;
  const rocketY = state?.phase === 'flying' ? 24 - progressRatio * 56 : 0;

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Starfield Rocket Arena with Flying Real Stellar Rocket Models */}
      <div
        className={`panel rocket-arena-stage ${state?.phase === 'flying' ? 'is-flying' : ''} ${state?.phase === 'crashed' ? 'is-crashed' : ''}`}
      >
        {/* Animated high-speed star warp streaks during flight */}
        <div className="rocket-starfield" />
        {state?.phase === 'flying' && (
          <div className="rocket-warp-lines">
            <span style={{ top: '18%', left: '78%', animationDelay: '0s' }} />
            <span style={{ top: '34%', left: '90%', animationDelay: '0.22s' }} />
            <span style={{ top: '52%', left: '84%', animationDelay: '0.45s' }} />
            <span style={{ top: '68%', left: '72%', animationDelay: '0.15s' }} />
            <span style={{ top: '26%', left: '54%', animationDelay: '0.35s' }} />
            <span style={{ top: '76%', left: '88%', animationDelay: '0.58s' }} />
          </div>
        )}

        {/* Active Stellar Rocket Collectible Model Badge */}
        <div className="rocket-model-badge">
          <img src={activeModel.imageUrl} alt={activeModel.name} width={16} height={16} />
          <span>Stellar Rocket • {activeModel.name}</span>
        </div>

        {state?.phase === 'countdown' && (
          <div style={{ textAlign: 'center', zIndex: 2 }}>
            <div className="rocket-countdown-wrap">
              <img
                src={activeModel.imageUrl}
                alt={activeModel.name}
                width={64}
                height={64}
                className="rocket-idle-hover"
                style={{ filter: `drop-shadow(0 0 18px ${rocketGlow})` }}
              />
              <div className="rocket-countdown-num">{state.countdown}</div>
            </div>
            <span className="small-label">Launching next flight...</span>
          </div>
        )}

        {state?.phase === 'flying' && (
          <div style={{ textAlign: 'center', zIndex: 2, position: 'relative', width: '100%' }}>
            <div
              className="rocket-flight-vessel"
              style={{
                transform: `translate(${rocketX}px, ${rocketY}px)`,
              }}
            >
              <div className="rocket-thruster-wrap">
                <div
                  className="rocket-exhaust-flame"
                  style={{
                    background: `radial-gradient(ellipse at top, #ffffff 0%, #fde047 35%, ${rocketGlow} 75%, transparent 100%)`,
                  }}
                />
                <img
                  src={activeModel.imageUrl}
                  alt={activeModel.name}
                  width={88}
                  height={88}
                  className="rocket-flying-img"
                  style={{ filter: `drop-shadow(0 0 22px ${rocketGlow})` }}
                />
              </div>
            </div>
            <div style={{ fontSize: 40, fontWeight: 900, color: '#fff', textShadow: `0 0 24px ${rocketGlow}`, marginTop: 4 }}>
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
          <span>Cash Out {formatTon(myBet.amount * state.multiplier)} TON ({state.multiplier.toFixed(2)}x)</span>
        </button>
      ) : myBet && state?.phase === 'countdown' ? (
        <button className="btn-primary btn-secondary" disabled>
          Bet Placed: {formatTon(myBet.amount)} TON (Waiting for launch...)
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
            Confirm Bet ({formatTon(parseFloat(betAmount) || 0)} TON)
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
                    <TonIcon size={11} /> {formatTon(p.amount)}
                    {won && <span style={{ color: '#4ade80', fontWeight: 800 }}>x{p.cashedOutAt?.toFixed(2)}</span>}
                  </div>
                </div>
              </div>
              <div className="row" style={{ fontWeight: 800, color: won ? '#4ade80' : '#38bdf8' }}>
                <TonIcon size={13} />
                <span>
                  {won
                    ? formatTon(p.payout)
                    : state.phase === 'flying'
                      ? formatTon(p.amount * state.multiplier)
                      : formatTon(p.amount)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
