import { useEffect, useRef, useState } from 'react';
import { Flame, Gift, Snowflake, X } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { GiftArtwork } from '../components/GiftArtwork';
import { GiftSelectModal } from '../components/GiftSelectModal';
import { TonIcon } from '../components/TonIcon';
import { formatTon } from '../utils/formatNumber';
import type { AppConfig, InventoryItem, Route, TvtState } from '../types';

interface TvTGamePageProps {
  config: AppConfig | null;
  onBalanceUpdate: (bal: number) => void;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface TrailDot {
  xPct: number;
  yPct: number;
  opacity: number;
  size: number;
}

interface OrbPos {
  visible: boolean;
  xPct: number;
  yPct: number;
  scaleX: number;
  scaleY: number;
  angleDeg: number;
  landed: boolean;
  wallFlash: boolean;
  trail: TrailDot[];
}

interface SimFrame {
  x: number;
  y: number;
  vx: number;
  vy: number;
  wallHit: boolean;
}

/**
 * Deterministic 2D rigid-body arena simulation:
 * Launches the luminous ball fast from center, bounces realistically off all 4 walls
 * with friction deceleration, and lands smoothly at the exact server-decided (targetX, targetY).
 */
function buildArenaBallFrames(roundId: number, targetX: number, targetY: number, durationMs: number): SimFrame[] {
  const MIN_X = 7;
  const MAX_X = 93;
  const MIN_Y = 16;
  const MAX_Y = 82;
  const FPS = 60;
  const totalFrames = Math.max(60, Math.round((durationMs / 1000) * FPS));
  const friction = 0.9825;
  const restitution = 0.92;

  const simulate = (vx0: number, vy0: number) => {
    let x = 50;
    let y = 48;
    let vx = vx0;
    let vy = vy0;
    let bounces = 0;
    const frames: SimFrame[] = [];

    for (let i = 0; i <= totalFrames; i++) {
      let wallHit = false;
      x += vx;
      y += vy;

      if (x < MIN_X) {
        x = MIN_X + (MIN_X - x);
        vx = Math.abs(vx) * restitution;
        wallHit = true;
        bounces++;
      } else if (x > MAX_X) {
        x = MAX_X - (x - MAX_X);
        vx = -Math.abs(vx) * restitution;
        wallHit = true;
        bounces++;
      }

      if (y < MIN_Y) {
        y = MIN_Y + (MIN_Y - y);
        vy = Math.abs(vy) * restitution;
        wallHit = true;
        bounces++;
      } else if (y > MAX_Y) {
        y = MAX_Y - (y - MAX_Y);
        vy = -Math.abs(vy) * restitution;
        wallHit = true;
        bounces++;
      }

      vx *= friction;
      vy *= friction;
      frames.push({ x, y, vx, vy, wallHit });
    }
    return { frames, endX: x, endY: y, bounces };
  };

  // Search 48 deterministic launch vectors to find one that naturally stops closest to (targetX, targetY)
  let best = simulate(3.2, 2.2);
  let bestScore = Infinity;
  const seedBase = (roundId * 2654435761) >>> 0;

  for (let i = 0; i < 48; i++) {
    const h = ((seedBase + i * 2246822519) >>> 0) / 0xffffffff;
    const h2 = ((seedBase + i * 3266489917 + 97) >>> 0) / 0xffffffff;
    const dirX = i % 2 === 0 ? 1 : -1;
    const dirY = i % 4 < 2 ? 1 : -1;
    const vx0 = dirX * (2.5 + h * 1.9);
    const vy0 = dirY * (1.7 + h2 * 1.8);
    const sim = simulate(vx0, vy0);
    const dist = Math.hypot(sim.endX - targetX, sim.endY - targetY);
    const bouncePenalty = sim.bounces < 4 ? 40 : 0;
    const score = dist + bouncePenalty;
    if (score < bestScore) {
      bestScore = score;
      best = sim;
    }
  }

  // Apply a tiny smoothstep drift over the second half so it lands strictly on (targetX, targetY)
  const dx = targetX - best.endX;
  const dy = targetY - best.endY;

  return best.frames.map((f, idx) => {
    const t = idx / totalFrames;
    const u = Math.max(0, Math.min(1, (t - 0.42) / 0.58));
    const smooth = u * u * (3 - 2 * u);
    const x = Math.max(MIN_X, Math.min(MAX_X, f.x + dx * smooth));
    const y = Math.max(MIN_Y, Math.min(MAX_Y, f.y + dy * smooth));
    return { x, y, vx: f.vx, vy: f.vy, wallHit: f.wallHit };
  });
}

/** 1:1 Cute Ice / Fire Robot Avatar matching @epic_gift_bot Screenshots */
function TeamBotAvatar({ team, size = 34 }: { team: 'ice' | 'fire'; size?: number }) {
  const isIce = team === 'ice';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <circle cx="20" cy="20" r="19" fill={isIce ? '#0f172a' : '#2a1205'} stroke={isIce ? '#38bdf8' : '#f97316'} strokeWidth="2" />
      {/* Crown / Antenna */}
      {isIce ? (
        <path d="M20 5v6M17 7l3 2 3-2" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M16 11c0-3 4-6 4-6s4 3 4 6c0 2-1.8 3-4 3s-4-1-4-3z" fill="#fb923c" />
      )}
      {/* Robot head */}
      <rect x="10" y="12" width="20" height="17" rx="6" fill={isIce ? '#38bdf8' : '#ea580c'} />
      <rect x="13" y="15" width="14" height="9" rx="3.5" fill={isIce ? '#0c4a6e' : '#431407'} />
      {/* Glowing eyes */}
      <circle cx="17" cy="19.5" r="2.1" fill={isIce ? '#e0f2fe' : '#fde047'} />
      <circle cx="23" cy="19.5" r="2.1" fill={isIce ? '#e0f2fe' : '#fde047'} />
      {/* Smile */}
      <path d="M17.5 26.2c1.2 1 3.8 1 5 0" stroke={isIce ? '#e0f2fe' : '#fed7aa'} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function TvTGamePage({ config, onBalanceUpdate, onNavigate, onToast }: TvTGamePageProps) {
  const [state, setState] = useState<TvtState | null>(null);
  const [tab, setTab] = useState<'all' | 'ice' | 'fire'>('all');
  const [betMode, setBetMode] = useState<'ton' | 'gift'>('ton');
  const [amount, setAmount] = useState('1.0');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedGiftIds, setSelectedGiftIds] = useState<string[]>([]);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [dismissedRound, setDismissedRound] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [orb, setOrb] = useState<OrbPos>({
    visible: false,
    xPct: 50,
    yPct: 48,
    scaleX: 1,
    scaleY: 1,
    angleDeg: 0,
    landed: false,
    wallFlash: false,
    trail: [],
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

  // 60fps 2D Wall-Bouncing Luminous White Ball Physics matching @epic_gift_bot
  useEffect(() => {
    if (!state) return;

    if (state.phase === 'countdown') {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      animRoundRef.current = 0;
      setOrb({
        visible: false,
        xPct: 50,
        yPct: 48,
        scaleX: 1,
        scaleY: 1,
        angleDeg: 0,
        landed: false,
        wallFlash: false,
        trail: [],
      });
      return;
    }

    const targetX = state.stoneLandingPct ?? (state.winningTeam === 'ice' ? 24 : 76);
    const targetY = 48;

    if (state.phase === 'result') {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      setOrb({
        visible: true,
        xPct: targetX,
        yPct: targetY,
        scaleX: 1,
        scaleY: 1,
        angleDeg: 0,
        landed: true,
        wallFlash: false,
        trail: [],
      });
      return;
    }

    if (state.phase === 'battling' && animRoundRef.current !== state.roundId) {
      animRoundRef.current = state.roundId;
      if (animRef.current) cancelAnimationFrame(animRef.current);

      const durationMs = 3500;
      const frames = buildArenaBallFrames(state.roundId || 1, targetX, targetY, durationMs);
      const lastIdx = frames.length - 1;
      let startTime: number | null = null;
      let lastHapticAt = 0;

      // Immediately make ball visible at launch point before first rAF tick
      setOrb({
        visible: true,
        xPct: 50,
        yPct: 48,
        scaleX: 1,
        scaleY: 1,
        angleDeg: 0,
        landed: false,
        wallFlash: false,
        trail: [],
      });

      const step = (now: number) => {
        if (startTime === null) startTime = now;
        const elapsed = Math.max(0, now - startTime);
        const t = Math.max(0, Math.min(1, elapsed / durationMs));
        const exactIdx = t * lastIdx;
        const i0 = Math.max(0, Math.min(lastIdx, Math.floor(exactIdx)));
        const i1 = Math.max(0, Math.min(lastIdx, i0 + 1));
        const frac = exactIdx - i0;

        const f0 = frames[i0];
        const f1 = frames[i1];
        const xPct = f0.x + (f1.x - f0.x) * frac;
        const yPct = f0.y + (f1.y - f0.y) * frac;
        const vx = f0.vx + (f1.vx - f0.vx) * frac;
        const vy = f0.vy + (f1.vy - f0.vy) * frac;
        const speed = Math.hypot(vx, vy);

        // Subtle aerodynamic stretch when moving fast, crisp sphere as it stops
        const stretch = Math.min(0.22, speed * 0.055);
        const scaleX = 1 + stretch;
        const scaleY = 1 - stretch * 0.45;
        const angleDeg = speed > 0.08 ? (Math.atan2(vy, vx) * 180) / Math.PI : 0;

        // Build fading comet motion trail from recent frames
        const trail: TrailDot[] = [];
        const speedAlpha = Math.min(1, speed / 1.4);
        if (speedAlpha > 0.08 && t < 0.98) {
          for (let k = 1; k <= 6; k++) {
            const ti = Math.max(0, Math.min(lastIdx, i0 - k * 2));
            const tf = frames[ti];
            trail.push({
              xPct: tf.x,
              yPct: tf.y,
              opacity: ((7 - k) / 7) * 0.52 * speedAlpha,
              size: Math.max(7, 20 - k * 2.2),
            });
          }
        }

        const wallFlash = Boolean(f0.wallHit || f1.wallHit);
        if (wallFlash && now - lastHapticAt > 160) {
          lastHapticAt = now;
          triggerHaptic('light');
        }

        setOrb({
          visible: true,
          xPct,
          yPct,
          scaleX,
          scaleY,
          angleDeg,
          landed: t >= 1,
          wallFlash,
          trail,
        });

        if (t < 1) {
          animRef.current = requestAnimationFrame(step);
        } else {
          animRef.current = null;
          triggerHaptic('heavy');
        }
      };

      animRef.current = requestAnimationFrame(step);
    }

    return () => {
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
        animRef.current = null;
        animRoundRef.current = 0;
      }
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

  const commPct = state?.commissionPct ?? 5;
  const keepRatio = (100 - commPct) / 100;
  const iceTotal = state?.iceTotal || 0;
  const fireTotal = state?.fireTotal || 0;
  const iceMult = iceTotal > 0 ? ((iceTotal + fireTotal * keepRatio) / iceTotal).toFixed(2) : '1.95';
  const fireMult = fireTotal > 0 ? ((fireTotal + iceTotal * keepRatio) / fireTotal).toFixed(2) : '1.95';

  const isBattling = state?.phase === 'battling';
  const isResult = state?.phase === 'result';
  const icePct =
    isResult && state?.winningTeam
      ? state.winningTeam === 'ice'
        ? 100
        : 0
      : Math.max(14, Math.min(86, state?.iceChance ?? 50));

  const ringProgress = state?.phase === 'countdown' ? (state.countdown / 15) * 163 : 163;
  const ringColor = state?.phase === 'countdown' && state.countdown <= 5 ? '#f59e0b' : '#8b5cf6';

  const filteredPlayers = (state?.players || []).filter((p) => (tab === 'all' ? true : p.team === tab));
  const icePlayers = (state?.players || []).filter((p) => p.team === 'ice');
  const firePlayers = (state?.players || []).filter((p) => p.team === 'fire');
  const iceGiftIcons = icePlayers.flatMap((p) => (p.giftIcons?.length ? p.giftIcons : p.giftIconKey ? [p.giftIconKey] : []));
  const fireGiftIcons = firePlayers.flatMap((p) => (p.giftIcons?.length ? p.giftIcons : p.giftIconKey ? [p.giftIconKey] : []));

  const showPayoutSheet = isResult && state?.winningTeam && dismissedRound !== state.roundId;

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* 1:1 Two-Tier Ice vs Fire Arena matching @epic_gift_bot Screenshots */}
      <div className="tvt-arena-card">
        {/* Top Dark Scoreboard Tier (shown during countdown, collapses during battle/result like Screenshot 6 & 8) */}
        {state?.phase === 'countdown' && (
          <div className="tvt-scoreboard-tier">
            <div className="col" style={{ gap: 4 }}>
              <div className="row" style={{ gap: 5, fontSize: 12, fontWeight: 700, color: '#7dd3fc' }}>
                <Snowflake size={14} /> <span>Ice</span>
              </div>
              <div className="row" style={{ fontSize: 21, fontWeight: 900 }}>
                <TonIcon size={16} /> <span>{formatTon(iceTotal)}</span>
              </div>
              <div className="row" style={{ gap: 5 }}>
                <span className="tvt-mult-badge">x{iceMult}</span>
                {iceGiftIcons.length > 0 && (
                  <div className="tvt-mini-gifts">
                    {iceGiftIcons.slice(0, 3).map((ic, i) => (
                      <span key={i} className="tvt-mini-gift-chip">
                        <GiftArtwork iconKey={ic} size={17} />
                      </span>
                    ))}
                    {iceGiftIcons.length > 3 && <span className="tvt-more-txt">+{iceGiftIcons.length - 3}</span>}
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
                  stroke={ringColor}
                  strokeWidth="4"
                  strokeDasharray={`${ringProgress} 164`}
                  strokeLinecap="round"
                  style={{ transition: 'stroke-dasharray 0.85s linear, stroke 0.25s ease' }}
                />
              </svg>
              <span className="tvt-ring-num" style={{ color: state.countdown <= 5 ? '#fbbf24' : '#fff' }}>
                {state.countdown}
              </span>
            </div>

            <div className="col" style={{ gap: 4, alignItems: 'flex-end' }}>
              <div className="row" style={{ gap: 5, fontSize: 12, fontWeight: 700, color: '#fdba74' }}>
                <span>Fire</span> <Flame size={14} />
              </div>
              <div className="row" style={{ fontSize: 21, fontWeight: 900 }}>
                <span>{formatTon(fireTotal)}</span> <TonIcon size={16} />
              </div>
              <div className="row" style={{ gap: 5 }}>
                {fireGiftIcons.length > 0 && (
                  <div className="tvt-mini-gifts">
                    {fireGiftIcons.length > 3 && <span className="tvt-more-txt">+{fireGiftIcons.length - 3}</span>}
                    {fireGiftIcons.slice(0, 3).map((ic, i) => (
                      <span key={i} className="tvt-mini-gift-chip">
                        <GiftArtwork iconKey={ic} size={17} />
                      </span>
                    ))}
                  </div>
                )}
                <span className="tvt-mult-badge">x{fireMult}</span>
              </div>
            </div>
          </div>
        )}

        {/* Clash Tier with Ice Mountains, Fire Flames, Zigzag Seam & Luminous White Ball */}
        <div
          className={`tvt-clash-tier ${isBattling || isResult ? 'expanded' : ''} ${isBattling ? 'clashing' : ''}`}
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

          {!isResult && (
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
          )}

          {/* 1:1 Luminous White Ball ("Top") with 2D wall-bounce motion trail */}
          {orb.visible &&
            orb.trail.map((dot, idx) => (
              <div
                key={idx}
                className="tvt-ball-trail-dot"
                style={{
                  left: `${dot.xPct}%`,
                  top: `${dot.yPct}%`,
                  width: dot.size,
                  height: dot.size,
                  opacity: dot.opacity,
                }}
              />
            ))}
          {orb.visible && (
            <div
              className={`tvt-white-ball-wrap ${orb.landed ? 'landed' : ''}`}
              style={{ left: `${orb.xPct}%`, top: `${orb.yPct}%` }}
            >
              {orb.landed && (
                <div
                  className="tvt-stone-ripple"
                  style={{ borderColor: state?.winningTeam === 'ice' ? '#bae6fd' : '#fed7aa' }}
                />
              )}
              <div
                className={`tvt-white-ball ${orb.wallFlash ? 'wall-hit' : ''}`}
                style={{
                  transform: `rotate(${orb.angleDeg}deg) scale(${orb.scaleX}, ${orb.scaleY})`,
                }}
              />
            </div>
          )}

          {/* Percentages, Center Winner Banner / Floating Join Toast, & Team Avatar Clusters */}
          <div className="tvt-clash-overlay">
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <span style={{ fontWeight: 900, fontSize: 15, textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>
                {state?.iceChance ?? 50}%
              </span>

              {isResult && state?.winningTeam && (
                <div className="col" style={{ alignItems: 'center', gap: 4 }}>
                  <span className="tvt-result-pill">
                    {state.winningTeam === 'ice' ? 'Ice wins' : 'Fire wins'}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.78)' }}>
                    Next round in {state.nextRoundIn ?? 3}s
                  </span>
                </div>
              )}

              <span style={{ fontWeight: 900, fontSize: 15, textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>
                {state?.fireChance ?? 50}%
              </span>
            </div>

            <div className="row-between" style={{ alignItems: 'flex-end' }}>
              <div className="tvt-avatar-stack">
                {icePlayers.slice(0, 3).map((p) => (
                  <span key={p.id} className={`tvt-mini-av ${p.isBot ? 'bot' : 'ice'}`}>
                    {p.isBot ? <TeamBotAvatar team="ice" size={26} /> : p.username[0]?.toUpperCase()}
                  </span>
                ))}
                {icePlayers.length > 3 && <span className="tvt-more-txt" style={{ marginLeft: 8 }}>+{icePlayers.length - 3}</span>}
              </div>

              {/* Floating Live Stake Banner matching Screenshot 5 */}
              {state?.phase === 'countdown' && state.lastJoinBanner && (
                <div className="tvt-join-toast">
                  {state.lastJoinBanner.isBot ? (
                    <TeamBotAvatar team={state.lastJoinBanner.team} size={18} />
                  ) : null}
                  <span style={{ fontWeight: 800, fontSize: 11 }}>{state.lastJoinBanner.username}</span>
                  {state.lastJoinBanner.isBot && <span className="tvt-bot-tag">BOT</span>}
                  <span className="row" style={{ gap: 3, fontWeight: 800, fontSize: 11, color: '#7dd3fc' }}>
                    <TonIcon size={11} /> +{state.lastJoinBanner.amount.toFixed(2)}
                  </span>
                  {state.lastJoinBanner.isGift && <Gift size={11} color="#e2e8f0" />}
                </div>
              )}

              <div className="tvt-avatar-stack">
                {firePlayers.length > 3 && <span className="tvt-more-txt" style={{ marginRight: 8 }}>+{firePlayers.length - 3}</span>}
                {firePlayers.slice(0, 3).map((p) => (
                  <span key={p.id} className={`tvt-mini-av ${p.isBot ? 'bot' : 'fire'}`}>
                    {p.isBot ? <TeamBotAvatar team="fire" size={26} /> : p.username[0]?.toUpperCase()}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Players Card with Filter Tabs matching Screenshots 5, 6, 7 */}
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
          {filteredPlayers.map((p) => {
            const pIcons = p.giftIcons?.length ? p.giftIcons : p.giftIconKey ? [p.giftIconKey] : [];
            return (
              <div key={p.id} className="row-between" style={{ padding: '7px 4px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <div className="row" style={{ gap: 10 }}>
                  <div className="tvt-row-avatar" style={{ background: p.isBot ? 'transparent' : p.team === 'ice' ? '#0284c7' : '#ea580c' }}>
                    {p.isBot ? <TeamBotAvatar team={p.team} size={36} /> : <span>{p.username[0]?.toUpperCase()}</span>}
                    <span className={`tvt-corner-dot ${p.team}`}>
                      {p.team === 'ice' ? <Snowflake size={9} /> : <Flame size={9} />}
                    </span>
                  </div>
                  <div>
                    <div className="row" style={{ gap: 6 }}>
                      <span style={{ fontWeight: 800, fontSize: 13 }}>{p.username}</span>
                      {p.isBot && <span className="tvt-bot-tag">BOT</span>}
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: p.team === 'ice' ? '#38bdf8' : '#fb923c' }}>
                      {p.teamSharePct}% of {p.team === 'ice' ? 'Ice' : 'Fire'}
                    </div>
                  </div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  {pIcons.length > 0 ? (
                    <div className="row" style={{ gap: 4 }}>
                      {pIcons.slice(0, 3).map((ic, idx) => (
                        <span key={idx} className="tvt-row-gift-box">
                          <GiftArtwork iconKey={ic} size={22} />
                        </span>
                      ))}
                      {pIcons.length > 3 && <span className="tvt-row-gift-box">+{pIcons.length - 3}</span>}
                    </div>
                  ) : (
                    <span className="tvt-stake-pill">
                      <TonIcon size={12} /> {p.amount.toFixed(2)}
                    </span>
                  )}
                  <span className="row" style={{ gap: 4, fontWeight: 900, fontSize: 13, minWidth: 58, justifyContent: 'flex-end' }}>
                    <TonIcon size={12} /> {p.amount.toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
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

      {/* 1:1 Bottom-Sheet Payouts Modal matching Screenshot 8 */}
      {showPayoutSheet && state?.winningTeam && (
        <div className="modal-backdrop" style={{ alignItems: 'flex-end', padding: 0 }} onClick={() => setDismissedRound(state.roundId)}>
          <div className="tvt-payout-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <div className="row" style={{ gap: 12 }}>
                <div className={`tvt-win-circle ${state.winningTeam}`}>
                  {state.winningTeam === 'ice' ? <Snowflake size={24} color="#fff" /> : <Flame size={24} color="#fff" />}
                </div>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 900, color: state.winningTeam === 'ice' ? '#38bdf8' : '#fb923c' }}>
                    {state.winningTeam === 'ice' ? 'Ice wins!' : 'Fire wins!'}
                  </h2>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Round #{state.roundId} • {state.winningTeam === 'ice' ? state.iceChance : state.fireChance}%
                  </div>
                </div>
              </div>
              <button className="back-btn" onClick={() => setDismissedRound(state.roundId)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className={`tvt-summary-box ${state.winningTeam === 'ice' ? 'won-ice' : ''}`}>
                <div className="row" style={{ gap: 6 }}>
                  <Snowflake size={15} color="#38bdf8" />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#7dd3fc' }}>Ice</div>
                    <div style={{ fontSize: 10, fontWeight: 800, color: state.winningTeam === 'ice' ? '#4ade80' : '#f87171' }}>
                      {state.winningTeam === 'ice' ? 'WON' : 'LOST'}
                    </div>
                  </div>
                </div>
                <span className="row" style={{ gap: 4, fontWeight: 900, fontSize: 14 }}>
                  <TonIcon size={13} /> {state.iceTotal.toFixed(2)}
                </span>
              </div>
              <div className={`tvt-summary-box ${state.winningTeam === 'fire' ? 'won-fire' : ''}`}>
                <div className="row" style={{ gap: 6 }}>
                  <Flame size={15} color="#fb923c" />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#fdba74' }}>Fire</div>
                    <div style={{ fontSize: 10, fontWeight: 800, color: state.winningTeam === 'fire' ? '#4ade80' : '#f87171' }}>
                      {state.winningTeam === 'fire' ? 'WON' : 'LOST'}
                    </div>
                  </div>
                </div>
                <span className="row" style={{ gap: 4, fontWeight: 900, fontSize: 14 }}>
                  <TonIcon size={13} /> {state.fireTotal.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="row-between" style={{ marginTop: 2 }}>
              <span style={{ fontWeight: 800, fontSize: 14 }}>Payouts</span>
              <span className="muted" style={{ fontSize: 12 }}>{state.payouts.length} winners</span>
            </div>

            <div className="col" style={{ gap: 6, maxHeight: 240, overflowY: 'auto' }}>
              {state.payouts.map((w) => (
                <div key={w.id} className="row-between" style={{ padding: '8px 6px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <div className="row" style={{ gap: 10 }}>
                    <div className="tvt-row-avatar" style={{ background: w.isBot ? 'transparent' : w.team === 'ice' ? '#0284c7' : '#ea580c' }}>
                      {w.isBot ? <TeamBotAvatar team={w.team} size={34} /> : <span>{w.username[0]?.toUpperCase()}</span>}
                    </div>
                    <div>
                      <div className="row" style={{ gap: 6 }}>
                        <span style={{ fontWeight: 800, fontSize: 13 }}>{w.username}</span>
                        {w.isBot && <span className="tvt-bot-tag">BOT</span>}
                      </div>
                      <div className="muted" style={{ fontSize: 11 }}>{w.teamSharePct}%</div>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    {w.giftIconKey && (
                      <span className="tvt-row-gift-box">
                        <GiftArtwork iconKey={w.giftIconKey} size={20} />
                      </span>
                    )}
                    <span className="tvt-stake-pill" style={{ fontSize: 12 }}>
                      <TonIcon size={11} /> {w.profit.toFixed(2)}
                    </span>
                    <span className="row" style={{ gap: 3, color: '#38bdf8', fontWeight: 900, fontSize: 13 }}>
                      <TonIcon size={11} /> +{w.profit.toFixed(2)}
                    </span>
                  </div>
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
