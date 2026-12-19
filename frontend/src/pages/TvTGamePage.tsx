import { useEffect, useRef, useState } from 'react';
import { Bot, Flame, Gift, Snowflake, Swords } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { GiftArtwork } from '../components/GiftArtwork';
import { GiftSelectModal } from '../components/GiftSelectModal';
import { TonIcon } from '../components/TonIcon';
import type { AppConfig, InventoryItem, Route, TvtState } from '../types';

interface TvTGamePageProps {
  config: AppConfig | null;
  onBalanceUpdate: (bal: number) => void;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface StonePos {
  visible: boolean;
  xPct: number;
  yPct: number;
  rotDeg: number;
  scale: number;
  landed: boolean;
}

export function TvTGamePage({ config, onBalanceUpdate, onNavigate, onToast }: TvTGamePageProps) {
  const [state, setState] = useState<TvtState | null>(null);
  const [tab, setTab] = useState<'all' | 'ice' | 'fire'>('all');
  const [betMode, setBetMode] = useState<'ton' | 'gift'>('ton');
  const [amount, setAmount] = useState('1.0');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedGiftIds, setSelectedGiftIds] = useState<string[]>([]);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stone, setStone] = useState<StonePos>({
    visible: false,
    xPct: 50,
    yPct: 50,
    rotDeg: 0,
    scale: 1,
    landed: false,
  });
  const animRef = useRef<number | null>(null);
  const animRoundRef = useRef<number>(0);

  useEffect(() => {
    apiRequest<TvtState>('/games/tvt/state').then(setState).catch(() => {});
    apiRequest('/backpack').then((res) => setInventory(res.items || [])).catch(() => {});
    const socket = getSocket();
    const onUpdate = (next: TvtState) => setState(next);
    socket.on('tvt:state', onUpdate);
    return () => {
      socket.off('tvt:state', onUpdate);
    };
  }, []);

  // 60fps Stone Toss ("Toshcha otilishi") animation during battling phase
  useEffect(() => {
    if (!state) return;

    if (state.phase === 'countdown') {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      animRoundRef.current = 0;
      setStone({ visible: false, xPct: 50, yPct: 50, rotDeg: 0, scale: 1, landed: false });
      return;
    }

    const targetX =
      state.stoneLandingPct ?? (state.winningTeam === 'ice' ? 25 : 75);

    if (state.phase === 'result') {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      setStone({ visible: true, xPct: targetX, yPct: 58, rotDeg: 0, scale: 1.08, landed: true });
      return;
    }

    if (state.phase === 'battling' && animRoundRef.current !== state.roundId) {
      animRoundRef.current = state.roundId;
      if (animRef.current) cancelAnimationFrame(animRef.current);

      const durationMs = 3400;
      const startTime = performance.now();
      const startX = 50;

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Smooth ease-out toward the final landing coordinate
        const ease = 1 - Math.pow(1 - t, 3);
        // Dramatic sweeping oscillation across both Ice and Fire that dampens to 0 at landing
        const swayAmp = 34 * Math.pow(1 - t, 1.55);
        const sway = Math.sin(t * Math.PI * 5.5) * swayAmp;
        const xPct = Math.max(8, Math.min(92, startX + (targetX - startX) * ease + sway));

        // Parabolic 3-bounce stone arc (starts high, bounces twice, settles at y = 58%)
        const bounceEnvelope = Math.pow(1 - t, 1.35);
        const bounceWave = Math.abs(Math.sin(t * Math.PI * 3.5));
        const yPct = 58 - bounceWave * 44 * bounceEnvelope;

        const rotDeg = (1 - ease) * 900;
        const scale = 1 + bounceWave * 0.28 * bounceEnvelope;

        setStone({
          visible: true,
          xPct,
          yPct,
          rotDeg,
          scale,
          landed: t >= 1,
        });

        if (t < 1) {
          animRef.current = requestAnimationFrame(step);
        } else {
          triggerHaptic('heavy');
        }
      };

      animRef.current = requestAnimationFrame(step);
    }

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [state?.phase, state?.roundId, state?.stoneLandingPct, state?.winningTeam]);

  const handleJoinTeam = async (team: 'ice' | 'fire') => {
    setBusy(true);
    try {
      const res = await apiRequest('/games/tvt/join', {
        method: 'POST',
        body: JSON.stringify({
          team,
          amount: betMode === 'ton' ? parseFloat(amount) || 0 : 0,
          inventoryIds: betMode === 'gift' ? selectedGiftIds : [],
        }),
      });
      onBalanceUpdate(res.balance);
      setSelectedGiftIds([]);
      triggerHaptic('medium');
      onToast(`Joined Team ${team.toUpperCase()}!`, 'success');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const totalPot = (state?.iceTotal || 0) + (state?.fireTotal || 0);
  const iceMult = state && state.iceTotal > 0 ? ((totalPot * 0.95) / state.iceTotal).toFixed(2) : '1.95';
  const fireMult = state && state.fireTotal > 0 ? ((totalPot * 0.95) / state.fireTotal).toFixed(2) : '1.95';

  // Keep seam at exact weighted odds boundary so stone visually lands inside Ice or Fire territory
  const icePct = Math.max(14, Math.min(86, state?.iceChance ?? 50));

  const ringProgress = state?.phase === 'countdown' ? (state.countdown / 15) * 163 : 163;
  const filteredPlayers = (state?.players || []).filter((p) => (tab === 'all' ? true : p.team === tab));
  const icePlayers = (state?.players || []).filter((p) => p.team === 'ice');
  const firePlayers = (state?.players || []).filter((p) => p.team === 'fire');
  const iceGifts = icePlayers.filter((p) => p.giftIconKey).slice(0, 3);
  const fireGifts = firePlayers.filter((p) => p.giftIconKey).slice(0, 3);

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Two-Tier Ice vs Fire Arena with Stone Toss */}
      <div className="tvt-arena-card">
        {/* Top Dark Scoreboard Tier */}
        <div className="tvt-scoreboard-tier">
          <div className="col" style={{ gap: 4 }}>
            <div className="row" style={{ gap: 5, fontSize: 12, fontWeight: 700, color: '#7dd3fc' }}>
              <Snowflake size={14} /> <span>Ice</span>
            </div>
            <div className="row" style={{ fontSize: 21, fontWeight: 900 }}>
              <TonIcon size={16} /> <span>{(state?.iceTotal ?? 0).toFixed(2)}</span>
            </div>
            <div className="row" style={{ gap: 5 }}>
              <span className="tvt-mult-badge">x{iceMult}</span>
              {iceGifts.length > 0 && (
                <div className="tvt-mini-gifts">
                  {iceGifts.map((g) => (
                    <GiftArtwork key={g.id} iconKey={g.giftIconKey!} size={18} />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center Circular Progress Ring Timer */}
          <div className="tvt-ring-timer">
            <svg width="62" height="62" viewBox="0 0 62 62" style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="31" cy="31" r="26" fill="#0d0e15" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
              <circle
                cx="31"
                cy="31"
                r="26"
                fill="none"
                stroke={state?.phase === 'battling' ? '#f97316' : '#8b5cf6'}
                strokeWidth="4"
                strokeDasharray={`${ringProgress} 164`}
                strokeLinecap="round"
                style={{ transition: 'stroke-dasharray 0.85s linear' }}
              />
            </svg>
            <span className="tvt-ring-num">
              {state?.phase === 'countdown' ? state.countdown : state?.phase === 'battling' ? <Swords size={18} /> : 'WIN'}
            </span>
          </div>

          <div className="col" style={{ gap: 4, alignItems: 'flex-end' }}>
            <div className="row" style={{ gap: 5, fontSize: 12, fontWeight: 700, color: '#fdba74' }}>
              <span>Fire</span> <Flame size={14} />
            </div>
            <div className="row" style={{ fontSize: 21, fontWeight: 900 }}>
              <span>{(state?.fireTotal ?? 0).toFixed(2)}</span> <TonIcon size={16} />
            </div>
            <div className="row" style={{ gap: 5 }}>
              {fireGifts.length > 0 && (
                <div className="tvt-mini-gifts">
                  {fireGifts.map((g) => (
                    <GiftArtwork key={g.id} iconKey={g.giftIconKey!} size={18} />
                  ))}
                </div>
              )}
              <span className="tvt-mult-badge">x{fireMult}</span>
            </div>
          </div>
        </div>

        {/* Bottom Clash Tier with Jagged Seam & Stone Toss Physics */}
        <div
          className={`tvt-clash-tier ${state?.phase === 'battling' ? 'clashing' : ''} ${
            stone.landed && state?.winningTeam ? `winner-${state.winningTeam}` : ''
          }`}
        >
          <div className="tvt-bg-ice" style={{ width: `${icePct}%` }}>
            <svg className="tvt-ice-spikes" viewBox="0 0 180 90" preserveAspectRatio="none">
              <polygon points="0,90 22,20 44,90" fill="rgba(186,230,253,0.4)" />
              <polygon points="30,90 58,34 86,90" fill="rgba(125,211,252,0.45)" />
              <polygon points="78,90 104,48 134,90" fill="rgba(224,242,254,0.28)" />
              <circle cx="52" cy="24" r="2" fill="#fff" className="anim-twinkle" />
              <circle cx="96" cy="36" r="1.8" fill="#e0f2fe" className="anim-twinkle-delay" />
            </svg>
          </div>
          <div className="tvt-bg-fire" style={{ width: `${100 - icePct}%` }}>
            <svg className="tvt-fire-flames" viewBox="0 0 220 90" preserveAspectRatio="none">
              <path d="M10 90 Q28 32 46 90 M54 90 Q82 14 110 90 M112 90 Q144 8 176 90 M164 90 Q192 26 220 90" fill="rgba(251,146,60,0.34)" />
              <circle cx="88" cy="26" r="2" fill="#fde047" className="anim-twinkle" />
              <circle cx="152" cy="18" r="2.2" fill="#fed7aa" className="anim-twinkle-delay" />
            </svg>
          </div>

          <svg
            className="tvt-zigzag-seam"
            style={{ left: `calc(${icePct}% - 12px)` }}
            viewBox="0 0 24 120"
            preserveAspectRatio="none"
          >
            <polyline
              points="14,0 5,18 19,36 5,54 19,72 5,90 19,108 12,120"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
          </svg>

          {/* Animated Tossed Battle Stone ("Toshcha") */}
          {stone.visible && (
            <div
              className={`tvt-stone-wrap ${stone.landed ? 'landed' : ''}`}
              style={{
                left: `${stone.xPct}%`,
                top: `${stone.yPct}%`,
              }}
            >
              {stone.landed && (
                <div
                  className="tvt-stone-ripple"
                  style={{
                    borderColor: state?.winningTeam === 'ice' ? '#38bdf8' : '#fb923c',
                  }}
                />
              )}
              <div
                className="tvt-stone-orb"
                style={{
                  transform: `scale(${stone.scale}) rotate(${stone.rotDeg}deg)`,
                  boxShadow: stone.landed
                    ? state?.winningTeam === 'ice'
                      ? '0 0 22px #38bdf8, 0 0 8px #fff'
                      : '0 0 22px #fb923c, 0 0 8px #fff'
                    : '0 0 18px rgba(250, 204, 21, 0.9), 0 4px 12px rgba(0,0,0,0.55)',
                }}
              >
                <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
                  <polygon points="16,2 28,11 24,27 8,27 4,11" fill="url(#stoneGrad)" stroke="#ffffff" strokeWidth="1.8" />
                  <polygon points="16,2 22,12 16,20 10,12" fill="rgba(255,255,255,0.45)" />
                  <defs>
                    <linearGradient id="stoneGrad" x1="4" y1="2" x2="28" y2="28" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#fde047" />
                      <stop offset="0.5" stopColor="#a855f7" />
                      <stop offset="1" stopColor="#38bdf8" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>
          )}

          {/* Percentages + Team Avatar Clusters */}
          <div className="tvt-clash-overlay">
            <div className="row-between">
              <span style={{ fontWeight: 900, fontSize: 15, textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>
                {state?.iceChance ?? 50}%
              </span>
              {state?.phase === 'battling' && (
                <span className="pill-stat" style={{ background: 'rgba(15,23,42,0.82)' }}>
                  <Swords size={12} /> {stone.landed ? `${state.winningTeam?.toUpperCase()} WINS` : 'TOSSING...'}
                </span>
              )}
              <span style={{ fontWeight: 900, fontSize: 15, textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>
                {state?.fireChance ?? 50}%
              </span>
            </div>

            <div className="row-between">
              <div className="tvt-avatar-stack">
                {icePlayers.slice(0, 3).map((p) => (
                  <span key={p.id} className="tvt-mini-av ice">
                    {p.isBot ? <Bot size={13} /> : p.username[0]?.toUpperCase()}
                  </span>
                ))}
              </div>
              <div className="tvt-avatar-stack">
                {firePlayers.slice(0, 3).map((p) => (
                  <span key={p.id} className="tvt-mini-av fire">
                    {p.isBot ? <Bot size={13} /> : p.username[0]?.toUpperCase()}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Players Card with Filter Tabs */}
      <div className="panel col" style={{ gap: 8, background: '#14151e' }}>
        <div className="seg-tabs">
          <button className={`seg-tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
            All {state?.players.length || 0}
          </button>
          <button className={`seg-tab row ${tab === 'ice' ? 'active' : ''}`} style={{ justifyContent: 'center', gap: 4 }} onClick={() => setTab('ice')}>
            <Snowflake size={13} color="#7dd3fc" />
            <span>Ice {icePlayers.length}</span>
          </button>
          <button className={`seg-tab row ${tab === 'fire' ? 'active' : ''}`} style={{ justifyContent: 'center', gap: 4 }} onClick={() => setTab('fire')}>
            <Flame size={13} color="#fdba74" />
            <span>Fire {firePlayers.length}</span>
          </button>
        </div>

        <div className="col" style={{ gap: 6, maxHeight: 220, overflowY: 'auto' }}>
          {filteredPlayers.map((p) => (
            <div key={p.id} className="row-between" style={{ padding: '7px 4px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <div className="row" style={{ gap: 10 }}>
                <div className="tvt-row-avatar" style={{ background: p.team === 'ice' ? '#0284c7' : '#ea580c' }}>
                  <span>{p.isBot ? <Bot size={17} /> : p.username[0]?.toUpperCase()}</span>
                  <span className={`tvt-corner-dot ${p.team}`}>
                    {p.team === 'ice' ? <Snowflake size={9} /> : <Flame size={9} />}
                  </span>
                </div>
                <div>
                  <div className="row" style={{ gap: 6 }}>
                    <span style={{ fontWeight: 800, fontSize: 13 }}>{p.username}</span>
                    {p.giftName && (
                      <span className="pill-stat" style={{ fontSize: 10, padding: '1px 6px' }}>
                        {p.giftName}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: p.team === 'ice' ? '#38bdf8' : '#fb923c' }}>
                    {p.teamSharePct}% of {p.team === 'ice' ? 'Ice' : 'Fire'}
                  </div>
                </div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {p.giftIconKey && <GiftArtwork iconKey={p.giftIconKey} size={22} />}
                <span className="tvt-stake-pill">
                  <TonIcon size={12} /> {p.amount.toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>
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
            >
              <Gift size={16} />
            </button>
            <button
              className={`mode-pill-btn ${betMode === 'ton' ? 'active-gold' : ''}`}
              onClick={() => setBetMode('ton')}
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
                {selectedGiftIds.length > 0 ? `${selectedGiftIds.length} Gift(s)` : 'Select Gifts'}
              </span>
              <Gift size={16} color="#fbbf24" />
            </button>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            className="btn-primary btn-ice-grad"
            onClick={() => handleJoinTeam('ice')}
            disabled={busy || state?.phase !== 'countdown'}
          >
            <Snowflake size={16} /> Join Ice
          </button>
          <button
            className="btn-primary btn-fire-grad"
            onClick={() => handleJoinTeam('fire')}
            disabled={busy || state?.phase !== 'countdown'}
          >
            <Flame size={16} /> Join Fire
          </button>
        </div>
      </div>

      {/* Payouts Modal on Result */}
      {state?.phase === 'result' && state.winningTeam && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="row">
              {state.winningTeam === 'ice' ? <Snowflake size={24} color="#38bdf8" /> : <Flame size={24} color="#f97316" />}
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 900 }}>
                  {state.winningTeam === 'ice' ? 'Ice wins!' : 'Fire wins!'}
                </h2>
                <div className="muted">Round #{state.roundId}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="panel" style={{ padding: 10, background: 'rgba(14,165,233,0.14)' }}>
                <div className="small-label">Ice Pot</div>
                <div style={{ fontWeight: 900 }}>{state.iceTotal.toFixed(2)} TON</div>
              </div>
              <div className="panel" style={{ padding: 10, background: 'rgba(249,115,22,0.14)' }}>
                <div className="small-label">Fire Pot</div>
                <div style={{ fontWeight: 900 }}>{state.fireTotal.toFixed(2)} TON</div>
              </div>
            </div>
            <div className="small-label">Payouts ({state.payouts.length} winners)</div>
            <div className="col" style={{ gap: 6, maxHeight: 220, overflowY: 'auto' }}>
              {state.payouts.map((w) => (
                <div key={w.id} className="row-between" style={{ padding: '7px 10px', borderRadius: 10, background: 'var(--bg-input)' }}>
                  <span style={{ fontWeight: 700 }}>{w.username}</span>
                  <span style={{ color: '#4ade80', fontWeight: 800 }}>+{w.profit.toFixed(2)} TON</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showGiftModal && (
        <GiftSelectModal
          title="Add Gifts to TvT"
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
