import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Gift, Users } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { GiftArtwork } from '../components/GiftArtwork';
import { GiftSelectModal } from '../components/GiftSelectModal';
import { TonIcon } from '../components/TonIcon';
import { formatTon } from '../utils/formatNumber';
import type { AppConfig, InventoryItem, PvpState, Route } from '../types';

interface PvPGamePageProps {
  config: AppConfig | null;
  onBalanceUpdate: (bal: number) => void;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const WHEEL_SLOTS = 12;
const SLOT_ANGLE = 360 / WHEEL_SLOTS;

export function PvPGamePage({ config, onBalanceUpdate, onNavigate, onToast }: PvPGamePageProps) {
  const [state, setState] = useState<PvpState | null>(null);
  const [betMode, setBetMode] = useState<'ton' | 'gift'>('ton');
  const [amount, setAmount] = useState('1.0');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedGiftIds, setSelectedGiftIds] = useState<string[]>([]);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [wheelAnimated, setWheelAnimated] = useState(false);
  const stripViewportRef = useRef<HTMLDivElement | null>(null);
  const lastSpunRoundRef = useRef<number>(0);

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

  const participants = state?.participants || [];

  // Build 12 evenly distributed cards around a full 360-degree circle
  const wheelCards = useMemo(() => {
    if (participants.length === 0) {
      return Array.from({ length: WHEEL_SLOTS }, () => null);
    }
    const total = participants.reduce((s, p) => s + Math.max(0.01, p.amount), 0);
    // Proportional slot assignment ensuring every participant gets at least 1 card
    const counts = participants.map((p) => Math.max(1, Math.round((p.amount / total) * WHEEL_SLOTS)));
    let sum = counts.reduce((a, b) => a + b, 0);
    while (sum > WHEEL_SLOTS) {
      let maxIdx = 0;
      for (let i = 1; i < counts.length; i++) {
        if (counts[i] > counts[maxIdx]) maxIdx = i;
      }
      if (counts[maxIdx] > 1) {
        counts[maxIdx]--;
        sum--;
      } else {
        break;
      }
    }
    while (sum < WHEEL_SLOTS) {
      let maxIdx = 0;
      for (let i = 1; i < participants.length; i++) {
        if (participants[i].amount > participants[maxIdx].amount) maxIdx = i;
      }
      counts[maxIdx]++;
      sum++;
    }

    // Interleave cards around the 12 slots so colors look evenly spread
    const remaining = [...counts];
    const arranged: Array<(typeof participants)[number] | null> = [];
    let guard = 0;
    while (arranged.length < WHEEL_SLOTS && guard < 100) {
      guard++;
      for (let i = 0; i < participants.length && arranged.length < WHEEL_SLOTS; i++) {
        if (remaining[i] > 0) {
          arranged.push(participants[i]);
          remaining[i]--;
        }
      }
    }
    while (arranged.length < WHEEL_SLOTS) arranged.push(participants[0] || null);
    return arranged;
  }, [participants]);

  // Trigger smooth in-place rotation landing directly on the winning card under the 12 o'clock pointer
  useEffect(() => {
    if (!state) return;
    if (state.phase === 'countdown' || state.phase === 'waiting') {
      if (lastSpunRoundRef.current !== 0) {
        lastSpunRoundRef.current = 0;
        setWheelAnimated(false);
        setWheelDeg(0);
      }
      return;
    }

    if (state.phase === 'spinning' && lastSpunRoundRef.current !== state.roundId) {
      lastSpunRoundRef.current = state.roundId;
      let targetSlot = 0;
      if (state.winnerParticipantId) {
        const idx = wheelCards.findIndex((c) => c?.id === state.winnerParticipantId);
        if (idx >= 0) targetSlot = idx;
      }
      // Card i sits at i * SLOT_ANGLE clockwise; rotating wheel by (360 - i * SLOT_ANGLE) brings it to 0 deg (12 o'clock)
      const landingMod = (360 - targetSlot * SLOT_ANGLE) % 360;
      const targetAngle = 5 * 360 + landingMod;
      setWheelAnimated(false);
      setWheelDeg(0);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setWheelAnimated(true);
          setWheelDeg(targetAngle);
        });
      });
    }
  }, [state?.phase, state?.roundId, state?.winnerParticipantId, wheelCards]);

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

  const isSpinning = state?.phase === 'spinning' || state?.phase === 'result';
  const viewportWidth = stripViewportRef.current?.clientWidth || 340;
  const tapeOffset = isSpinning && state ? Math.round(viewportWidth / 2 - (state.winIndex * 88 + 40)) : 0;

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Split Last Game / Top of the Day Header */}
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

      {/* Centered In-Place 12-Card Radial Roulette Wheel */}
      <div className="pvp-radial-stage">
        <div className="pvp-wheel-pointer" />
        <div
          className="pvp-radial-ring"
          style={{
            transform: `rotate(${wheelDeg}deg)`,
            transition: wheelAnimated ? 'transform 4.6s cubic-bezier(0.1, 0.86, 0.16, 1)' : 'none',
          }}
        >
          {wheelCards.map((p, idx) => {
            const angle = idx * SLOT_ANGLE;
            const accent = p?.avatarColor || '#334155';
            return (
              <div
                key={idx}
                className="pvp-fan-sector"
                style={{
                  transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-128px)`,
                  borderTopColor: accent,
                  opacity: p ? 1 : 0.35,
                }}
              >
                {p?.giftIconKey ? (
                  <GiftArtwork iconKey={p.giftIconKey} size={30} />
                ) : (
                  <TonIcon size={24} />
                )}
                <span className="pvp-sector-amt">{p ? formatTon(p.amount) : '0.00'}</span>
              </div>
            );
          })}
        </div>

        {/* Center Hub Mask + Countdown + Total Pool Overlay */}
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
            <span>{formatTon(state?.totalPot ?? 0)}</span>
          </div>
          <span className="small-label" style={{ fontSize: 10 }}>
            Game #{state?.roundId} {participants.length < 2 ? '• 1 more to spin' : ''}
          </span>
        </div>
      </div>

      {/* Horizontal Colored-Top Player Chance Strip (turns into live roulette on spin) */}
      <div className="pvp-strip-viewport" ref={stripViewportRef}>
        {isSpinning && <div className="roulette-pointer" />}
        {isSpinning && state?.rouletteTape?.length ? (
          <div
            className="pvp-strip-track"
            style={{
              transform: `translateX(${tapeOffset}px)`,
              transition: state.phase === 'spinning' ? 'transform 4.5s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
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
                  {p.isBot ? <Bot size={18} color="#fff" /> : p.username[0]?.toUpperCase()}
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

      {/* Bottom Control Dock */}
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
                {p.isBot ? <Bot size={16} color="#fff" /> : p.username[0]?.toUpperCase()}
              </div>
              <div>
                <div className="row" style={{ gap: 6 }}>
                  <span style={{ fontWeight: 800, fontSize: 13 }}>{p.username}</span>
                  {p.giftNames?.[0] && (
                    <span className="pill-stat" style={{ fontSize: 10, padding: '1px 6px' }}>
                      {p.giftNames[0]}
                    </span>
                  )}
                </div>
                <div className="row" style={{ gap: 4, fontSize: 11, color: '#38bdf8' }}>
                  <TonIcon size={11} /> {p.amount.toFixed(2)}
                </div>
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {p.giftIconKey && <GiftArtwork iconKey={p.giftIconKey} size={24} />}
              <span style={{ fontWeight: 900, fontSize: 14 }}>{p.chance}%</span>
            </div>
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
          relayerUsername={config?.giftRelayerUsername || 'EpickV2'}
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
