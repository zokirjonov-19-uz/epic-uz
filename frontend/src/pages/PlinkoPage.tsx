import { useEffect, useRef, useState } from 'react';
import { apiRequest, triggerHaptic } from '../api/client';
import { TonIcon } from '../components/TonIcon';
import { playPeg, playWin } from '../utils/sound';

interface PlinkoPageProps {
  onBalanceUpdate: (bal: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const TABLES = {
  easy: { rows: 8, mults: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6] },
  medium: { rows: 12, mults: [18, 11, 4, 2, 1.1, 0.4, 0.2, 0.4, 1.1, 2, 4, 11, 18] },
  hard: { rows: 16, mults: [100, 35, 14, 5, 2, 0.8, 0.3, 0.2, 0.2, 0.2, 0.3, 0.8, 2, 5, 14, 35, 100] },
} as const;

type Diff = keyof typeof TABLES;

interface ActiveBall {
  id: number;
  waypoints: Array<{ x: number; y: number; pegRow?: number; pegCol?: number }>;
  segmentIndex: number;
  segmentStart: number;
  hopMs: number;
  bucketIndex: number;
  multiplier: number;
  payout: number;
  finalBalance: number;
  trail: Array<{ x: number; y: number }>;
}

interface PegFlash {
  row: number;
  col: number;
  startedAt: number;
}

interface FloatingWin {
  id: number;
  x: number;
  y: number;
  text: string;
  positive: boolean;
  startedAt: number;
}

const CANVAS_W = 380;
const CANVAS_H = 300;

function getBoardGeometry(rows: number) {
  const topPad = 24;
  const bottomPad = 26;
  const sidePad = 20;
  const usableW = CANVAS_W - sidePad * 2;
  const usableH = CANVAS_H - topPad - bottomPad;
  const spacingX = usableW / (rows + 2);
  const spacingY = usableH / rows;
  const centerX = CANVAS_W / 2;

  const pegPos = (row: number, col: number) => {
    const pegsInRow = row + 3;
    const rowW = (pegsInRow - 1) * spacingX;
    return {
      x: centerX - rowW / 2 + col * spacingX,
      y: topPad + row * spacingY,
    };
  };

  // Bucket i (0..rows) sits cleanly centered below the final row's gaps
  const bucketX = (bucketIdx: number) => {
    const totalBuckets = rows + 1;
    const spanW = (totalBuckets - 1) * spacingX;
    return centerX - spanW / 2 + bucketIdx * spacingX;
  };

  return { topPad, bottomPad, spacingX, spacingY, centerX, pegPos, bucketX };
}

export function PlinkoPage({ onBalanceUpdate, onToast }: PlinkoPageProps) {
  const [diff, setDiff] = useState<Diff>('medium');
  const [bet, setBet] = useState('0.5');
  const [activeBallsCount, setActiveBallsCount] = useState(0);
  const [hitBucket, setHitBucket] = useState<{ idx: number; ts: number } | null>(null);
  const [recentHits, setRecentHits] = useState<Array<{ id: number; mult: number; payout: number }>>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<ActiveBall[]>([]);
  const flashesRef = useRef<PegFlash[]>([]);
  const floatsRef = useRef<FloatingWin[]>([]);
  const diffRef = useRef<Diff>(diff);
  diffRef.current = diff;

  // Reset balls if difficulty changes
  useEffect(() => {
    ballsRef.current = [];
    flashesRef.current = [];
    floatsRef.current = [];
    setActiveBallsCount(0);
  }, [diff]);

  // 60fps Physics + Glow Render Loop
  useEffect(() => {
    let rafId = 0;

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          if (canvas.width !== CANVAS_W * dpr || canvas.height !== CANVAS_H * dpr) {
            canvas.width = CANVAS_W * dpr;
            canvas.height = CANVAS_H * dpr;
          }
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

          const rows = TABLES[diffRef.current].rows;
          const geom = getBoardGeometry(rows);
          const pegRadius = diffRef.current === 'hard' ? 3.1 : diffRef.current === 'medium' ? 3.8 : 4.6;
          const ballRadius = diffRef.current === 'hard' ? 5.2 : diffRef.current === 'medium' ? 6.4 : 7.5;

          // 1. Draw pegs + active collision ripple flashes
          flashesRef.current = flashesRef.current.filter((f) => now - f.startedAt < 420);
          for (let r = 0; r < rows; r++) {
            const count = r + 3;
            for (let c = 0; c < count; c++) {
              const { x, y } = geom.pegPos(r, c);
              const flash = flashesRef.current.find((f) => f.row === r && f.col === c);
              if (flash) {
                const progress = (now - flash.startedAt) / 420;
                ctx.beginPath();
                ctx.arc(x, y, pegRadius + progress * 11, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(192, 132, 252, ${0.85 * (1 - progress)})`;
                ctx.lineWidth = 2;
                ctx.stroke();
              }

              ctx.beginPath();
              ctx.arc(x, y, pegRadius, 0, Math.PI * 2);
              ctx.fillStyle = flash ? '#fde047' : 'rgba(226, 232, 240, 0.9)';
              ctx.fill();
            }
          }

          // 2. Step and draw all dropping balls with true gravity + bounce arc
          const remaining: ActiveBall[] = [];
          for (const ball of ballsRef.current) {
            let elapsed = now - ball.segmentStart;
            while (elapsed >= ball.hopMs && ball.segmentIndex < ball.waypoints.length - 2) {
              ball.segmentIndex++;
              ball.segmentStart += ball.hopMs;
              elapsed = now - ball.segmentStart;
              const wp = ball.waypoints[ball.segmentIndex];
              if (wp.pegRow !== undefined && wp.pegCol !== undefined) {
                flashesRef.current.push({ row: wp.pegRow, col: wp.pegCol, startedAt: now });
                playPeg(wp.pegRow);
              }
            }

            const t = Math.min(1, Math.max(0, elapsed / ball.hopMs));
            const from = ball.waypoints[ball.segmentIndex];
            const to = ball.waypoints[ball.segmentIndex + 1];

            // Parabolic gravity fall with realistic upward bounce kick off each peg!
            const easeX = 1 - Math.pow(1 - t, 1.8);
            const x = from.x + (to.x - from.x) * easeX;
            const hopLift = ball.segmentIndex === 0 ? 0 : Math.min(10, geom.spacingY * 0.42);
            const y = from.y + (to.y - from.y) * (t * t) - hopLift * Math.sin(Math.PI * t);

            ball.trail.push({ x, y });
            if (ball.trail.length > 9) ball.trail.shift();

            // Draw golden comet trail
            for (let i = 0; i < ball.trail.length; i++) {
              const pt = ball.trail[i];
              const alpha = ((i + 1) / ball.trail.length) * 0.35;
              const rad = ballRadius * ((i + 1) / ball.trail.length) * 0.85;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(250, 204, 21, ${alpha})`;
              ctx.fill();
            }

            // Draw glowing golden Plinko ball
            ctx.save();
            ctx.shadowColor = '#facc15';
            ctx.shadowBlur = 14;
            const grad = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, ballRadius);
            grad.addColorStop(0, '#fef9c3');
            grad.addColorStop(0.55, '#fbbf24');
            grad.addColorStop(1, '#d97706');
            ctx.beginPath();
            ctx.arc(x, y, ballRadius, 0, Math.PI * 2);
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.restore();

            if (t >= 1 && ball.segmentIndex >= ball.waypoints.length - 2) {
              // Ball landed in target bucket!
              setHitBucket({ idx: ball.bucketIndex, ts: now });
              setRecentHits((prev) =>
                [{ id: ball.id, mult: ball.multiplier, payout: ball.payout }, ...prev].slice(0, 7)
              );
              onBalanceUpdate(ball.finalBalance);
              floatsRef.current.push({
                id: ball.id,
                x: to.x,
                y: CANVAS_H - 18,
                text: `${ball.multiplier}x`,
                positive: ball.multiplier >= 1,
                startedAt: now,
              });
              if (ball.multiplier >= 2) {
                playWin();
                triggerHaptic('heavy');
                onToast(`Plinko ${ball.multiplier}x! Won +${ball.payout.toFixed(2)} TON!`, 'success');
              } else {
                triggerHaptic('light');
              }
            } else {
              remaining.push(ball);
            }
          }

          if (remaining.length !== ballsRef.current.length) {
            ballsRef.current = remaining;
            setActiveBallsCount(remaining.length);
          }

          // 3. Draw floating multiplier pops at landing bucket
          floatsRef.current = floatsRef.current.filter((f) => now - f.startedAt < 900);
          for (const fl of floatsRef.current) {
            const p = (now - fl.startedAt) / 900;
            ctx.save();
            ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = fl.positive
              ? `rgba(74, 222, 128, ${1 - p})`
              : `rgba(148, 163, 184, ${1 - p})`;
            ctx.fillText(fl.text, fl.x, fl.y - p * 26);
            ctx.restore();
          }

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [onBalanceUpdate, onToast]);

  const handleDrop = async () => {
    const numBet = parseFloat(bet);
    if (!numBet || numBet < 0.05) {
      onToast('Enter a valid TON bet (min 0.05)', 'error');
      return;
    }
    triggerHaptic('light');

    try {
      const res = await apiRequest('/games/plinko/drop', {
        method: 'POST',
        body: JSON.stringify({ bet: numBet, difficulty: diff }),
      });

      const rows = TABLES[diff].rows;
      const geom = getBoardGeometry(rows);
      const path: number[] = res.path;

      // Exact geometric peg-by-peg waypoints matching the binomial tree
      const waypoints: ActiveBall['waypoints'] = [];
      const dropJitter = (Math.random() - 0.5) * 3;
      waypoints.push({ x: geom.centerX + dropJitter, y: 4 });

      let col = 1; // Center peg of row 0 (pegs 0, 1, 2)
      for (let r = 0; r < rows; r++) {
        const p = geom.pegPos(r, col);
        waypoints.push({ x: p.x, y: p.y - 5, pegRow: r, pegCol: col });
        col += path[r]; // 0 -> stay left child (col), 1 -> right child (col + 1)
      }

      // Final drop into exact bucket center
      const finalX = geom.bucketX(res.bucketIndex);
      waypoints.push({ x: finalX, y: CANVAS_H - 6 });

      const hopMs = diff === 'easy' ? 210 : diff === 'medium' ? 195 : 175;
      const ball: ActiveBall = {
        id: Date.now() + Math.random(),
        waypoints,
        segmentIndex: 0,
        segmentStart: performance.now(),
        hopMs,
        bucketIndex: res.bucketIndex,
        multiplier: res.multiplier,
        payout: res.payout,
        finalBalance: res.balance,
        trail: [],
      };

      ballsRef.current = [...ballsRef.current, ball];
      setActiveBallsCount(ballsRef.current.length);
    } catch (err: any) {
      onToast(err.message, 'error');
    }
  };

  const table = TABLES[diff];

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Recent Plinko Drops Strip */}
      {recentHits.length > 0 && (
        <div className="live-drops-scroll" style={{ gap: 6 }}>
          {recentHits.map((h) => (
            <span
              key={h.id}
              style={{
                padding: '4px 10px',
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 800,
                background: h.mult >= 2 ? 'rgba(34,197,94,0.22)' : h.mult >= 1 ? 'rgba(139,92,246,0.22)' : 'rgba(255,255,255,0.06)',
                color: h.mult >= 2 ? '#4ade80' : h.mult >= 1 ? '#c4b5fd' : '#94a3b8',
                flexShrink: 0,
              }}
            >
              {h.mult}x
            </span>
          ))}
        </div>
      )}

      {/* 60fps Canvas Plinko Board */}
      <div
        className="panel col"
        style={{
          padding: '10px 8px 12px',
          background: 'radial-gradient(circle at 50% 35%, rgba(124,58,237,0.34), #10111a 76%)',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: '100%', maxWidth: CANVAS_W, height: 'auto', aspectRatio: `${CANVAS_W}/${CANVAS_H}`, display: 'block' }}
        />

        {/* Exact-aligned Multiplier Buckets */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${table.mults.length}, 1fr)`,
            gap: diff === 'hard' ? 2 : 3,
            width: '100%',
            padding: '0 8px',
          }}
        >
          {table.mults.map((m, idx) => {
            const edgeDist = Math.min(idx, table.mults.length - 1 - idx);
            const bg =
              edgeDist === 0
                ? 'linear-gradient(180deg, #a855f7, #7c3aed)'
                : edgeDist === 1
                  ? 'linear-gradient(180deg, #9333ea, #6d28d9)'
                  : m >= 1
                    ? 'linear-gradient(180deg, #4f46e5, #3730a3)'
                    : '#1c1d33';
            const isHit = hitBucket?.idx === idx && performance.now() - hitBucket.ts < 550;
            return (
              <div
                key={idx}
                className={`plinko-bucket ${isHit ? 'hit' : ''}`}
                style={{
                  background: isHit ? '#22c55e' : bg,
                  fontSize: diff === 'hard' ? 8 : 10,
                }}
              >
                {m}
              </div>
            );
          })}
        </div>
      </div>

      {/* Easy / Medium / Hard Switcher */}
      <div className="seg-tabs">
        {(['easy', 'medium', 'hard'] as Diff[]).map((d) => (
          <button
            key={d}
            className={`seg-tab ${diff === d ? 'active' : ''}`}
            disabled={activeBallsCount > 0}
            onClick={() => setDiff(d)}
            style={{ textTransform: 'capitalize' }}
          >
            {d}
          </button>
        ))}
      </div>

      {/* Bet Controls (supports rapid multi-ball drops!) */}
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
          {[0.2, 0.5, 1, 2].map((v) => (
            <button
              key={v}
              className="btn-secondary"
              style={{ padding: '10px 9px', borderRadius: 10, fontSize: 12, fontWeight: 800 }}
              onClick={() => setBet(String(v))}
            >
              {v}
            </button>
          ))}
        </div>
        <button className="btn-primary" style={{ padding: '14px 16px' }} onClick={handleDrop}>
          {activeBallsCount > 0 ? `Drop Another Ball (${activeBallsCount} falling)` : `Place Bet (${bet} TON)`}
        </button>
      </div>
    </div>
  );
}
