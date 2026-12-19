import { useEffect, useState } from 'react';
import { Gift, Users } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { GiftSelectModal } from '../components/GiftSelectModal';
import { TonIcon } from '../components/TonIcon';
import type { AppConfig, InventoryItem, PvpState, Route } from '../types';

interface PvPGamePageProps {
  config: AppConfig | null;
  onBalanceUpdate: (bal: number) => void;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PvPGamePage({ config, onBalanceUpdate, onNavigate, onToast }: PvPGamePageProps) {
  const [state, setState] = useState<PvpState | null>(null);
  const [betMode, setBetMode] = useState<'ton' | 'gift'>('ton');
  const [amount, setAmount] = useState('1.0');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedGiftIds, setSelectedGiftIds] = useState<string[]>([]);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest<PvpState>('/games/pvp/state').then(setState).catch(() => {});
    apiRequest('/backpack').then((res) => setInventory(res.items || [])).catch(() => {});
    const socket = getSocket();
    const onUpdate = (next: PvpState) => setState(next);
    socket.on('pvp:state', onUpdate);
    return () => {
      socket.off('pvp:state', onUpdate);
    };
  }, []);

  const handleJoin = async () => {
    setBusy(true);
    try {
      const res = await apiRequest('/games/pvp/join', {
        method: 'POST',
        body: JSON.stringify({
          amount: betMode === 'ton' ? parseFloat(amount) || 0 : 0,
          inventoryIds: betMode === 'gift' ? selectedGiftIds : [],
        }),
      });
      onBalanceUpdate(res.balance);
      setSelectedGiftIds([]);
      triggerHaptic('medium');
      onToast('Joined PvP Battle!', 'success');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // Build 7 radial fan cards around the center hub (exact 1:1 Epic Gift radial wheel!)
  const participants = state?.participants || [];
  const fanSlots = Array.from({ length: 7 }, (_, i) => participants[i % Math.max(1, participants.length)] || null);
  const fanAngles = [-82, -55, -28, 0, 28, 55, 82];

  const isSpinning = state?.phase === 'spinning' || state?.phase === 'result';
  const tapeOffset = isSpinning && state ? -(state.winIndex * 88 - 150) : 0;

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* 1:1 Split Last Game / Top of the Day Header */}
      {state && (
        <div className="pvp-stats-bar">
          <div className="pvp-stat-col">
            <div className="row-between">
              <span style={{ fontWeight: 800, fontSize: 13 }}>{state.lastGame.username}</span>
              <span className="row" style={{ gap: 3, color: '#38bdf8', fontWeight: 800, fontSize: 13 }}>
                +{state.lastGame.payout.toFixed(1)} <TonIcon size={12} />
              </span>
            </div>
            <div className="row-between" style={{ marginTop: 2 }}>
              <span className="small-label">Last Game</span>
              <span className="small-label">{state.lastGame.chance}%</span>
            </div>
          </div>
          <div className="pvp-stat-divider" />
          <div className="pvp-stat-col">
            <div className="row-between">
              <span style={{ fontWeight: 800, fontSize: 13 }}>{state.topOfDay.username}</span>
              <span className="row" style={{ gap: 3, color: '#38bdf8', fontWeight: 800, fontSize: 13 }}>
                +{state.topOfDay.payout.toFixed(1)} <TonIcon size={12} />
              </span>
            </div>
            <div className="row-between" style={{ marginTop: 2 }}>
              <span className="small-label">Top of the Day</span>
              <span className="small-label">{state.topOfDay.chance}%</span>
            </div>
          </div>
        </div>
      )}

      {/* 1:1 Radial Fan Wheel of Curved Stake Cards matching Telegram Screenshot */}
      <div className="pvp-radial-stage">
        <div className={`pvp-radial-ring ${state?.phase === 'spinning' ? 'spinning' : ''}`}>
          {fanSlots.map((p, idx) => {
            const angle = fanAngles[idx];
            const accent = p?.avatarColor || '#334155';
            return (
              <div
                key={idx}
                className="pvp-fan-sector"
                style={{
                  transform: `translate(-50%, 0) rotate(${angle}deg)`,
                  borderTopColor: accent,
                  opacity: p ? 1 : 0.35,
                }}
              >
                <TonIcon size={28} />
                <span className="pvp-sector-amt">{p ? p.amount.toFixed(2) : '0.00'}</span>
              </div>
            );
          })}
        </div>

        {/* Center Countdown + Total Pool Overlay */}
        <div className="pvp-radial-center">
          <div className={`pvp-timer-pill ${state?.phase === 'spinning' ? 'live' : ''}`}>
            {state?.phase === 'countdown'
              ? `00:${String(state.countdown).padStart(2, '0')}`
              : state?.phase === 'spinning'
                ? 'LIVE'
                : 'WINNER'}
          </div>
          <span className="small-label" style={{ fontSize: 10, letterSpacing: '0.06em' }}>
            TOTAL POOL
          </span>
          <div className="row" style={{ fontSize: 22, fontWeight: 900, gap: 6 }}>
            <TonIcon size={18} />
            <span>{(state?.totalPot ?? 0).toFixed(2)}</span>
          </div>
          <span className="small-label" style={{ fontSize: 10 }}>
            Game #{state?.roundId}
          </span>
        </div>
      </div>

      {/* 1:1 Horizontal Colored-Top Player Chance Strip (turns into live roulette on spin) */}
      <div className="pvp-strip-viewport">
        {isSpinning && <div className="roulette-pointer" />}
        {isSpinning && state?.rouletteTape?.length ? (
          <div
            className="pvp-strip-track"
            style={{
              transform: `translateX(${tapeOffset}px)`,
              transition: state.phase === 'spinning' ? 'transform 4.4s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
            }}
          >
            {state.rouletteTape.map((slot, idx) => (
              <div
                key={idx}
                className="pvp-player-card"
                style={{ borderTopColor: slot.avatarColor }}
              >
                <div className="pvp-player-av" style={{ background: slot.avatarColor }}>
                  {slot.username[0]?.toUpperCase()}
                </div>
                <span className="pvp-player-name">{slot.username}</span>
                <span className="pvp-player-pct">{slot.chance}%</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="pvp-strip-scroll">
            {participants.map((p) => (
              <div
                key={p.id}
                className="pvp-player-card"
                style={{ borderTopColor: p.avatarColor }}
              >
                <div className="pvp-player-av" style={{ background: p.avatarColor }}>
                  {p.username[0]?.toUpperCase()}
                </div>
                <span className="pvp-player-name">{p.username}</span>
                <span className="pvp-player-pct">{p.chance}%</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Players Header + Count */}
      <div className="row-between" style={{ padding: '0 2px' }}>
        <span style={{ fontWeight: 800, fontSize: 14 }}>Players</span>
        <span className="row muted" style={{ gap: 4 }}>
          <Users size={14} /> {participants.length}
        </span>
      </div>

      {/* 1:1 Bottom Control Dock matching Telegram Screenshot */}
      <div className="panel col" style={{ gap: 10, background: '#14151e' }}>
        <div className="row" style={{ gap: 8 }}>
          <div className="mode-pill-switch">
            <button
              className={`mode-pill-btn ${betMode === 'gift' ? 'active-gold' : ''}`}
              onClick={() => {
                setBetMode('gift');
                setShowGiftModal(true);
              }}
              aria-label="Bet with Gifts"
            >
              <Gift size={16} />
            </button>
            <button
              className={`mode-pill-btn ${betMode === 'ton' ? 'active-gold' : ''}`}
              onClick={() => setBetMode('ton')}
              aria-label="Bet with TON"
            >
              <TonIcon size={16} />
            </button>
          </div>

          {betMode === 'ton' ? (
            <div className="amount-input-wrap" style={{ flex: 1 }}>
              <input
                type="number"
                step="0.1"
                className="amount-input-clean"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="TON amount"
              />
              <TonIcon size={16} />
            </div>
          ) : (
            <button
              className="amount-input-wrap"
              style={{ flex: 1, justifyContent: 'space-between' }}
              onClick={() => setShowGiftModal(true)}
            >
              <span style={{ fontWeight: 700, fontSize: 13 }}>
                {selectedGiftIds.length > 0 ? `${selectedGiftIds.length} Gift(s) selected` : 'Select Gifts'}
              </span>
              <Gift size={16} color="#fbbf24" />
            </button>
          )}
        </div>

        <button
          className="btn-primary btn-gold"
          style={{ color: '#1c1917', fontWeight: 900, padding: '14px 16px' }}
          onClick={handleJoin}
          disabled={busy || state?.phase === 'spinning'}
        >
          Join the Battle
        </button>
      </div>

      {/* Detailed Players List */}
      <div className="col" style={{ gap: 6 }}>
        {participants.map((p) => (
          <div key={p.id} className="panel row-between" style={{ padding: '9px 12px', borderLeft: `3px solid ${p.avatarColor}` }}>
            <div className="row">
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: p.avatarColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900,
                  fontSize: 13,
                }}
              >
                {p.username[0]?.toUpperCase()}
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13 }}>{p.username}</div>
                <div className="row" style={{ gap: 4, fontSize: 11, color: '#38bdf8' }}>
                  <TonIcon size={11} /> {p.amount.toFixed(2)}
                </div>
              </div>
            </div>
            <span style={{ fontWeight: 900, fontSize: 14 }}>{p.chance}%</span>
          </div>
        ))}
      </div>

      {/* Winner Modal */}
      {state?.phase === 'result' && state.winner && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ textAlign: 'center', alignItems: 'center' }}>
            <span className="small-label">Winner • Game #{state.winner.roundId}</span>
            <div
              style={{
                width: 66,
                height: 66,
                borderRadius: '50%',
                background: state.winner.avatarColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 26,
                fontWeight: 900,
              }}
            >
              {state.winner.username[0]?.toUpperCase()}
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 900 }}>{state.winner.username}</h2>
            <div className="row" style={{ fontSize: 20, fontWeight: 900, color: '#4ade80' }}>
              <TonIcon size={18} /> +{state.winner.payout.toFixed(2)} TON
            </div>
            <span className="muted">Won with {state.winner.chance}% chance!</span>
          </div>
        </div>
      )}

      {showGiftModal && (
        <GiftSelectModal
          title="Add Gifts to PvP"
          items={inventory}
          selectedIds={selectedGiftIds}
          relayerUsername={config?.giftRelayerUsername || 'giftbackpack'}
          onToggle={(id) =>
            setSelectedGiftIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
          }
          onClose={() => setShowGiftModal(false)}
          onOpenBoxes={() => onNavigate({ name: 'home' })}
        />
      )}
    </div>
  );
}
