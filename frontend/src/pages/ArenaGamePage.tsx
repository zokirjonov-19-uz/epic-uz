import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Gift, Pencil, Repeat, ShieldCheck, X } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { getSocket } from '../api/socket';
import { GiftArtwork } from '../components/GiftArtwork';
import { GiftSelectModal } from '../components/GiftSelectModal';
import { TonIcon } from '../components/TonIcon';
import { formatTon } from '../utils/formatNumber';
import { playClick, playTick, playWin } from '../utils/sound';
import type {
  AppConfig,
  ArenaMultiState,
  ArenaPlayer,
  InventoryItem,
  Route,
  UserProfile,
} from '../types';

interface ArenaGamePageProps {
  user: UserProfile | null;
  config: AppConfig | null;
  onBalanceUpdate: (bal: number) => void;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface TerritoryRect {
  player: ArenaPlayer;
  x: number; // 0..100%
  y: number; // 0..100%
  w: number; // 0..100%
  h: number; // 0..100%
  cx: number;
  cy: number;
}

/**
 * Recursive binary proportional territory splitter:
 * Divides the 100x100 square Arena into exact area-proportional regions matching each player's stake %.
 */
function buildTerritories(players: ArenaPlayer[]): TerritoryRect[] {
  if (players.length === 0) return [];
  const sorted = [...players].sort((a, b) => b.amount - a.amount);

  const split = (
    list: ArenaPlayer[],
    x: number,
    y: number,
    w: number,
    h: number
  ): TerritoryRect[] => {
    if (list.length === 1) {
      return [{ player: list[0], x, y, w, h, cx: x + w / 2, cy: y + h / 2 }];
    }
    const total = list.reduce((s, p) => s + p.amount, 0) || 1;
    let acc = 0;
    let splitIdx = 1;
    for (let i = 0; i < list.length - 1; i++) {
      acc += list[i].amount;
      if (acc >= total * 0.45) {
        splitIdx = i + 1;
        break;
      }
      splitIdx = i + 1;
    }

    const leftList = list.slice(0, splitIdx);
    const rightList = list.slice(splitIdx);
    const leftSum = leftList.reduce((s, p) => s + p.amount, 0);
    const ratio = Math.max(0.12, Math.min(0.88, leftSum / total));

    if (w >= h) {
      const lw = w * ratio;
      return [
        ...split(leftList, x, y, lw, h),
        ...split(rightList, x + lw, y, w - lw, h),
      ];
    }
    const lh = h * ratio;
    return [
      ...split(leftList, x, y, w, lh),
      ...split(rightList, x, y + lh, w, h - lh),
    ];
  };

  return split(sorted, 0, 0, 100, 100);
}

function initialsOf(name: string): string {
  const clean = name.replace(/^@/, '').trim();
  if (!clean) return 'P';
  const parts = clean.split(/[\s_]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function ArenaGamePage({
  user,
  config,
  onBalanceUpdate,
  onNavigate,
  onToast,
}: ArenaGamePageProps) {
  const [multi, setMulti] = useState<ArenaMultiState | null>(null);
  const [roomId, setRoomId] = useState<'1' | '2'>('1');
  const [betMode, setBetMode] = useState<'ton' | 'gift'>('ton');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedGiftIds, setSelectedGiftIds] = useState<string[]>([]);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [showCustomBet, setShowCustomBet] = useState(false);
  const [customAmount, setCustomAmount] = useState('0.5');
  const [showStatsBar, setShowStatsBar] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [lastBetAmount, setLastBetAmount] = useState<number>(0.2);
  const [busy, setBusy] = useState(false);
  const [dismissedRound, setDismissedRound] = useState<string>('');

  // Visibility/locked flag only — 60fps position is driven directly via GPU translate3d DOM ref (zero React jank!)
  const [reticleVisible, setReticleVisible] = useState(false);
  const [reticleLocked, setReticleLocked] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const reticleElRef = useRef<HTMLDivElement | null>(null);
  const reticleLabelRef = useRef<HTMLSpanElement | null>(null);
  const animRef = useRef<number | null>(null);
  const animRoundRef = useRef<string>('');
  const autoBetRoundRef = useRef<string>('');

  useEffect(() => {
    apiRequest<ArenaMultiState>('/games/arena/state').then(setMulti).catch(() => {});
    apiRequest('/backpack').then((res) => setInventory(res.items || [])).catch(() => {});

    const socket = getSocket();
    const onState = (next: ArenaMultiState) => setMulti(next);
    socket.on('arena:state', onState);
    return () => {
      socket.off('arena:state', onState);
    };
  }, []);

  const room = multi?.rooms?.[roomId] || null;
  const territories = useMemo(() => buildTerritories(room?.players || []), [room?.players]);

  // Zero-jank 60fps GPU wall-bounce target physics during 'live' phase
  useEffect(() => {
    if (!room) return;
    const roundKey = `${room.roomId}:${room.roundId}`;

    const setDomPos = (xPct: number, yPct: number, label?: string) => {
      const el = reticleElRef.current;
      const board = boardRef.current;
      if (el && board) {
        const w = board.clientWidth || 320;
        const h = board.clientHeight || 320;
        const xPx = (xPct / 100) * w;
        const yPx = (yPct / 100) * h;
        el.style.transform = `translate3d(${xPx.toFixed(2)}px, ${yPx.toFixed(2)}px, 0) translate(-50%, -50%)`;
      }
      if (label !== undefined && reticleLabelRef.current) {
        reticleLabelRef.current.textContent = label;
      }
    };

    if (room.phase === 'waiting' || room.phase === 'countdown') {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      animRef.current = null;
      animRoundRef.current = '';
      setReticleVisible(false);
      setReticleLocked(false);
      return;
    }

    const winRect =
      territories.find((t) => t.player.id === room.winnerId) || territories[0];
    const targetX = winRect ? winRect.cx : 50;
    const targetY = winRect ? winRect.cy : 50;

    if (room.phase === 'result') {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      animRef.current = null;
      setReticleVisible(true);
      setReticleLocked(true);
      requestAnimationFrame(() => setDomPos(targetX, targetY, room.winner?.username || ''));
      if (room.winner && user && room.winner.id === `u_${user.id}`) {
        playWin();
      }
      return;
    }

    if (room.phase === 'live' && animRoundRef.current !== roundKey) {
      animRoundRef.current = roundKey;
      if (animRef.current) cancelAnimationFrame(animRef.current);

      const boardPx = boardRef.current?.clientWidth || 320;
      const radiusPct = (14 / boardPx) * 100; // Exact physical radius of 28px reticle dot
      const MIN = Math.max(3.6, radiusPct);
      const MAX = 100 - MIN;
      const durationMs = 3900;
      const FPS = 60;
      const totalFrames = Math.round((durationMs / 1000) * FPS);
      const friction = 0.9855;
      const restitution = 0.96;

      const simulate = (vx0: number, vy0: number) => {
        let x = 50;
        let y = 50;
        let vx = vx0;
        let vy = vy0;
        let bounces = 0;
        let lastBounceFrame = 0;
        const pts: Array<{ x: number; y: number; wallHit: boolean }> = [];
        for (let i = 0; i <= totalFrames; i++) {
          let wallHit = false;
          x += vx;
          y += vy;
          if (x < MIN) {
            x = MIN + (MIN - x);
            vx = Math.abs(vx) * restitution;
            wallHit = true;
            bounces++;
            lastBounceFrame = i;
          } else if (x > MAX) {
            x = MAX - (x - MAX);
            vx = -Math.abs(vx) * restitution;
            wallHit = true;
            bounces++;
            lastBounceFrame = i;
          }
          if (y < MIN) {
            y = MIN + (MIN - y);
            vy = Math.abs(vy) * restitution;
            wallHit = true;
            bounces++;
            lastBounceFrame = i;
          } else if (y > MAX) {
            y = MAX - (y - MAX);
            vy = -Math.abs(vy) * restitution;
            wallHit = true;
            bounces++;
            lastBounceFrame = i;
          }
          vx *= friction;
          vy *= friction;
          pts.push({ x, y, wallHit });
        }
        return { pts, endX: x, endY: y, bounces, lastBounceFrame };
      };

      // Search 72 deterministic launch vectors so the puck naturally bounces off exact walls and stops near target
      let best = simulate(3.6, 2.7);
      let bestScore = Infinity;
      const seedBase = (room.roundId * 2654435761) >>> 0;

      for (let i = 0; i < 72; i++) {
        const h1 = ((seedBase + i * 2246822519) >>> 0) / 0xffffffff;
        const h2 = ((seedBase + i * 3266489917 + 131) >>> 0) / 0xffffffff;
        const dirX = i % 2 === 0 ? 1 : -1;
        const dirY = i % 4 < 2 ? 1 : -1;
        const vx0 = dirX * (2.6 + h1 * 2.5);
        const vy0 = dirY * (2.2 + h2 * 2.5);
        const simRes = simulate(vx0, vy0);
        const dist = Math.hypot(simRes.endX - targetX, simRes.endY - targetY);
        const penalty = simRes.bounces < 5 ? 60 : 0;
        if (dist + penalty < bestScore) {
          bestScore = dist + penalty;
          best = simRes;
        }
      }

      // Apply the tiny residual drift ONLY after the last wall bounce so every wall contact is 100% pure!
      const dx = targetX - best.endX;
      const dy = targetY - best.endY;
      const driftStart = Math.min(0.84, Math.max(0.55, best.lastBounceFrame / totalFrames));
      const driftSpan = Math.max(0.14, 1 - driftStart);

      const frames = best.pts.map((p, idx) => {
        const t = idx / totalFrames;
        const u = Math.max(0, Math.min(1, (t - driftStart) / driftSpan));
        const smooth = u * u * (3 - 2 * u);
        return {
          x: Math.max(MIN, Math.min(MAX, p.x + dx * smooth)),
          y: Math.max(MIN, Math.min(MAX, p.y + dy * smooth)),
          wallHit: p.wallHit,
        };
      });

      const lastIdx = frames.length - 1;
      let startTime: number | null = null;
      let prevHovered = '';
      let lastWallHaptic = 0;

      setReticleVisible(true);
      setReticleLocked(false);

      const step = (now: number) => {
        if (startTime === null) startTime = now;
        const elapsed = Math.max(0, now - startTime);
        const t = Math.max(0, Math.min(1, elapsed / durationMs));
        const exact = t * lastIdx;
        const i0 = Math.max(0, Math.min(lastIdx, Math.floor(exact)));
        const i1 = Math.max(0, Math.min(lastIdx, i0 + 1));
        const frac = exact - i0;
        const x = frames[i0].x + (frames[i1].x - frames[i0].x) * frac;
        const y = frames[i0].y + (frames[i1].y - frames[i0].y) * frac;

        const hovered =
          territories.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) ||
          winRect;
        const hName = hovered?.player.username || '';
        if (hName && hName !== prevHovered) {
          prevHovered = hName;
          playTick();
        }
        if (frames[i0].wallHit && now - lastWallHaptic > 160) {
          lastWallHaptic = now;
          triggerHaptic('light');
        }

        setDomPos(x, y, hName);

        if (t < 1) {
          animRef.current = requestAnimationFrame(step);
        } else {
          animRef.current = null;
          setReticleLocked(true);
          triggerHaptic('heavy');
        }
      };

      animRef.current = requestAnimationFrame(step);
    }

    return () => {
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
        animRef.current = null;
        animRoundRef.current = '';
      }
    };
  }, [room?.phase, room?.roundId, room?.roomId, room?.winnerId, territories, user]);

  // Autoplay: automatically re-place lastBetAmount when a new round opens
  useEffect(() => {
    if (!autoplay || !room || !user) return;
    const key = `${room.roomId}:${room.roundId}`;
    if (
      (room.phase === 'waiting' || (room.phase === 'countdown' && room.countdown > 3)) &&
      autoBetRoundRef.current !== key
    ) {
      const alreadyIn = room.players.some((p) => p.userId === user.id);
      if (!alreadyIn && user.balance >= lastBetAmount && lastBetAmount >= room.minBet) {
        autoBetRoundRef.current = key;
        placeTonBet(lastBetAmount);
      }
    }
  }, [autoplay, room?.phase, room?.roundId, room?.roomId]);

  const placeTonBet = async (amt: number) => {
    if (busy || !room) return;
    const clean = Math.round(amt * 100) / 100;
    if (clean < room.minBet) {
      onToast(`Minimal stavka Room ${room.label} uchun ${room.minBet} TON`, 'error');
      return;
    }
    if (user && clean > user.balance + 1e-6) {
      onToast('Balans yetarli emas', 'error');
      return;
    }
    playClick();
    setBusy(true);
    try {
      const res = await apiRequest('/games/arena/join', {
        method: 'POST',
        body: JSON.stringify({ roomId, amount: clean, inventoryIds: [] }),
      });
      setLastBetAmount(clean);
      onBalanceUpdate(res.balance);
      triggerHaptic('medium');
      onToast(`Arena ${room.label}: +${clean} TON tikildi!`, 'success');
    } catch (err: any) {
      onToast(err.message || 'Stavka qo‘yishda xato', 'error');
    } finally {
      setBusy(false);
    }
  };

  const placeGiftBet = async (ids: string[]) => {
    if (busy || !room || ids.length === 0) return;
    playClick();
    setBusy(true);
    try {
      const res = await apiRequest('/games/arena/join', {
        method: 'POST',
        body: JSON.stringify({ roomId, amount: 0, inventoryIds: ids }),
      });
      setSelectedGiftIds([]);
      onBalanceUpdate(res.balance);
      apiRequest('/backpack').then((r) => setInventory(r.items || [])).catch(() => {});
      triggerHaptic('medium');
      onToast(`Arena ${room.label} ga gift tikildi!`, 'success');
    } catch (err: any) {
      onToast(err.message || 'Gift tikishda xato', 'error');
    } finally {
      setBusy(false);
    }
  };

  const quickPresets = roomId === '2' ? [1, 2, 5] : [0.1, 0.2, 1];
  const roundDismissKey = room ? `${room.roomId}:${room.roundId}` : '';
  const showWinnerSheet =
    room?.phase === 'result' && Boolean(room.winner) && dismissedRound !== roundDismissKey;
  const betsLocked =
    !room ||
    room.phase === 'live' ||
    room.phase === 'result' ||
    (room.phase === 'countdown' && room.countdown <= 1);

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Main Square Arena Board Card (1:1 Portals Arena) */}
      <div className="arena-board-shell">
        <div className="arena-board-header">
          <div className="row" style={{ gap: 6 }}>
            <span className="muted" style={{ fontSize: 13, fontWeight: 700 }}>Total</span>
            <span style={{ fontSize: 16, fontWeight: 900, color: '#38bdf8' }}>
              {formatTon(room?.totalPot ?? 0)}
            </span>
            <TonIcon size={15} />
          </div>

          {room?.phase === 'live' ? (
            <div className="row" style={{ gap: 6 }}>
              <span className="arena-live-dot" />
              <span style={{ fontWeight: 900, fontSize: 14, color: '#4ade80' }}>Live</span>
            </div>
          ) : room?.phase === 'countdown' ? (
            <span style={{ fontWeight: 800, fontSize: 13, color: room.countdown <= 3 ? '#fbbf24' : '#94a3b8' }}>
              Starting in {formatTimer(room.countdown)}
            </span>
          ) : room?.phase === 'result' ? (
            <span style={{ fontWeight: 800, fontSize: 13, color: '#4ade80' }}>Winner selected</span>
          ) : (
            <span className="muted" style={{ fontWeight: 700, fontSize: 13 }}>
              Waiting for players...
            </span>
          )}
        </div>

        {/* Square Proportional Color-Territory Board */}
        <div className="arena-square" ref={boardRef}>
          {territories.length === 0 ? (
            <div className="arena-empty">
              <span className="muted" style={{ fontWeight: 700 }}>Place first bet to start</span>
            </div>
          ) : (
            territories.map((rect) => {
              const p = rect.player;
              const minDim = Math.min(rect.w, rect.h);
              const avSize = Math.max(26, Math.min(72, Math.round(minDim * 1.45)));
              const isWinner = room?.phase === 'result' && room.winnerId === p.id;
              return (
                <div
                  key={p.id}
                  className={`arena-territory ${isWinner ? 'winner' : ''}`}
                  style={{
                    left: `${rect.x}%`,
                    top: `${rect.y}%`,
                    width: `${rect.w}%`,
                    height: `${rect.h}%`,
                    background: `linear-gradient(150deg, ${p.color} 0%, ${p.color}cc 100%)`,
                  }}
                >
                  <div
                    className="arena-ter-avatar"
                    style={{
                      width: avSize,
                      height: avSize,
                      fontSize: Math.max(11, Math.round(avSize * 0.36)),
                    }}
                  >
                    {p.photoUrl ? (
                      <img src={p.photoUrl} alt={p.username} />
                    ) : (
                      <span>{initialsOf(p.username)}</span>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Bouncing Live Crosshair Target Reticle (GPU translate3d, dot centered strictly on x/y) */}
          {reticleVisible && (
            <div
              ref={reticleElRef}
              className={`arena-reticle-wrap ${reticleLocked ? 'locked' : ''}`}
            >
              <span ref={reticleLabelRef} className="arena-reticle-label" />
              <div className="arena-reticle-dot">
                <span className="arena-reticle-cross-h" />
                <span className="arena-reticle-cross-v" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Top/Last Game & Provably Fair Drawer (optional toggle via Flame pill) */}
      {showStatsBar && room && (
        <div className="panel col" style={{ gap: 6, padding: '10px 12px', fontSize: 12 }}>
          <div className="row-between">
            <span className="muted">Top game:</span>
            <strong style={{ color: '#fbbf24' }}>
              {room.topGame ? `${room.topGame.username} • ${room.topGame.payout.toFixed(2)} TON (${room.topGame.multiplier}x)` : '—'}
            </strong>
          </div>
          <div className="row-between">
            <span className="muted">Last game:</span>
            <strong style={{ color: '#4ade80' }}>
              {room.lastGame ? `${room.lastGame.username} • ${room.lastGame.payout.toFixed(2)} TON (${room.lastGame.multiplier}x)` : '—'}
            </strong>
          </div>
          <div className="row-between">
            <span className="row muted" style={{ gap: 4 }}>
              <ShieldCheck size={13} color="#4ade80" /> Hash:
            </span>
            <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#cbd5e1' }}>
              {room.commitHash.slice(0, 8)}...{room.commitHash.slice(-6)}
            </span>
          </div>
        </div>
      )}

      {/* 1:1 Control Toolbar: [Gift | TON] • [Flame Stats] • [Room #1 | #2] */}
      <div className="row-between" style={{ gap: 8 }}>
        <div className="arena-pill-group">
          <button
            type="button"
            className={`arena-icon-toggle ${betMode === 'gift' ? 'active' : ''}`}
            onClick={() => {
              playClick();
              setBetMode('gift');
              setShowGiftModal(true);
            }}
            aria-label="Bet Gift"
          >
            <Gift size={16} />
          </button>
          <button
            type="button"
            className={`arena-icon-toggle ${betMode === 'ton' ? 'active' : ''}`}
            onClick={() => {
              playClick();
              setBetMode('ton');
            }}
            aria-label="Bet TON"
          >
            <TonIcon size={16} />
          </button>
        </div>

        <button
          type="button"
          className={`arena-flame-pill ${showStatsBar ? 'active' : ''}`}
          onClick={() => {
            playClick();
            setShowStatsBar((v) => !v);
          }}
        >
          <Flame size={15} color="#fb923c" />
          <span style={{ fontWeight: 800, fontSize: 12 }}>{room?.players.length || 0}</span>
        </button>

        <div className="arena-pill-group">
          {(['1', '2'] as const).map((rid) => (
            <button
              key={rid}
              type="button"
              className={`arena-room-btn ${roomId === rid ? 'active' : ''}`}
              onClick={() => {
                playClick();
                setRoomId(rid);
              }}
            >
              #{rid}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Bet Input Drawer (when Pencil tapped) */}
      {showCustomBet && (
        <div className="panel row" style={{ gap: 8, padding: '8px 10px' }}>
          <input
            type="number"
            step="0.1"
            min={room?.minBet || 0.1}
            max={room?.maxBet || 50}
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value)}
            className="input-field"
            placeholder={`Min ${room?.minBet || 0.1} TON`}
          />
          <button
            type="button"
            disabled={busy || betsLocked}
            className="btn-primary"
            style={{ width: 'auto', padding: '10px 18px', whiteSpace: 'nowrap' }}
            onClick={() => {
              placeTonBet(parseFloat(customAmount) || 0);
              setShowCustomBet(false);
            }}
          >
            Tikish
          </button>
        </div>
      )}

      {/* 1:1 Circular Quick-Bet Row: [Pencil] [0.1] [0.2] [1] [All-in] [Autoplay] */}
      <div className="arena-quick-circles">
        <button
          type="button"
          className={`arena-circle-btn ${showCustomBet ? 'active' : ''}`}
          onClick={() => {
            playClick();
            setShowCustomBet((v) => !v);
          }}
          aria-label="Custom bet"
        >
          <Pencil size={16} />
        </button>

        {quickPresets.map((val) => (
          <button
            key={val}
            type="button"
            disabled={busy || betsLocked}
            className="arena-circle-btn amount"
            onClick={() => placeTonBet(val)}
          >
            <span>{val}</span>
            <TonIcon size={12} />
          </button>
        ))}

        <button
          type="button"
          disabled={busy || betsLocked || !user || user.balance < (room?.minBet || 0.1)}
          className="arena-circle-btn allin"
          onClick={() => {
            if (!user || !room) return;
            const maxAllowed = Math.min(user.balance, room.maxBet);
            placeTonBet(Math.floor(maxAllowed * 100) / 100);
          }}
        >
          All-in
        </button>

        <button
          type="button"
          className={`arena-circle-btn ${autoplay ? 'autoplay-on' : ''}`}
          onClick={() => {
            playClick();
            setAutoplay((v) => {
              const next = !v;
              onToast(next ? `Autoplay yoqildi (${lastBetAmount} TON)` : 'Autoplay o‘chirildi', 'info');
              return next;
            });
          }}
          aria-label="Toggle autoplay"
          title="Autoplay"
        >
          <Repeat size={16} />
        </button>
      </div>

      {/* Players List Header & Cards (1:1 Screenshot 8) */}
      <div className="col" style={{ gap: 8, marginTop: 4 }}>
        <div className="row-between" style={{ padding: '0 2px' }}>
          <div className="row" style={{ gap: 6 }}>
            <span style={{ fontSize: 18, fontWeight: 900 }}>Players</span>
            <span className="muted" style={{ fontSize: 15, fontWeight: 800 }}>
              • {room?.players.length || 0}
            </span>
          </div>
          <span className="muted" style={{ fontSize: 13, fontWeight: 800 }}>
            Game #{room?.roundId || '—'}
          </span>
        </div>

        {(room?.players || []).map((p) => (
          <div key={p.id} className="arena-player-card">
            <div className="row-between">
              <div className="row" style={{ gap: 10 }}>
                <div className="arena-list-av" style={{ background: p.color }}>
                  {p.photoUrl ? (
                    <img src={p.photoUrl} alt={p.username} />
                  ) : (
                    <span>{initialsOf(p.username)}</span>
                  )}
                </div>
                <div className="col" style={{ gap: 2 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <span style={{ fontWeight: 800, fontSize: 14 }}>{p.username}</span>
                    {p.isBot && <span className="tvt-bot-tag">BOT</span>}
                  </div>
                  <div className="row" style={{ gap: 5, fontSize: 12, color: '#94a3b8', fontWeight: 700 }}>
                    <span className="arena-color-dot" style={{ background: p.color }} />
                    <span>{p.chance.toFixed(2)}%</span>
                  </div>
                </div>
              </div>
              <div style={{ fontWeight: 900, fontSize: 14 }}>
                {formatTon(p.amount)} TON
              </div>
            </div>

            {/* Glossy Blue TON / Gift Bet Chips Row */}
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {p.chips.map((c) => (
                <div key={c.id} className="arena-bet-chip">
                  {c.giftIconKey ? (
                    <GiftArtwork iconKey={c.giftIconKey} size={24} />
                  ) : (
                    <TonIcon size={20} />
                  )}
                  <span className="arena-chip-amt">{formatTon(c.amount, c.amount < 1 ? 2 : 1)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 1:1 Emerald Winner Confetti Bottom Sheet (Screenshot 9) */}
      {showWinnerSheet && room?.winner && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 90, alignItems: 'flex-end' }}
          onClick={() => setDismissedRound(roundDismissKey)}
        >
          <div className="arena-winner-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="arena-winner-close"
              onClick={() => setDismissedRound(roundDismissKey)}
              aria-label="Close"
            >
              <X size={16} />
            </button>

            <div className="arena-winner-title">{room.winner.username} won</div>

            <div className="arena-winner-mascot">
              <GiftArtwork
                iconKey={room.winner.giftIconKey || 'pepe'}
                size={112}
                animated
              />
            </div>

            <div className="arena-winner-box">
              <div className="row" style={{ gap: 10, justifyContent: 'center' }}>
                <span style={{ fontSize: 22, fontWeight: 900 }}>
                  {formatTon(room.winner.payout)} TON
                </span>
                <span className="arena-mult-pill">
                  {room.winner.multiplier.toFixed(1)}x
                </span>
              </div>

              <div className="arena-prize-tile">
                <TonIcon size={44} />
                <span className="arena-prize-badge">
                  {formatTon(room.winner.payout)} <TonIcon size={11} />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {showGiftModal && (
        <GiftSelectModal
          title={`Select Gifts for Arena #${roomId}`}
          items={inventory}
          selectedIds={selectedGiftIds}
          onToggle={(id) =>
            setSelectedGiftIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onClose={() => {
            setShowGiftModal(false);
            if (selectedGiftIds.length > 0) {
              placeGiftBet(selectedGiftIds);
            }
          }}
          onOpenBoxes={() => {
            setShowGiftModal(false);
            onNavigate({ name: 'home' });
          }}
          relayerUsername={config?.giftRelayerUsername || 'EpickV2'}
        />
      )}
    </div>
  );
}
