import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, History, Minus, Plus, ShieldCheck, Trophy, X } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { TonIcon } from '../components/TonIcon';
import { playClick, playLose, playPeg, playWin } from '../utils/sound';
import type { UserProfile } from '../types';

type EscapeMode = 'lite' | 'mid' | 'epic';

interface EscapeModeInfo {
  id: EscapeMode;
  label: string;
  bounceStep: number;
  winZonePct: number;
  accentColor: string;
}

interface LuckEntry {
  username: string;
  photoUrl: string;
  profit: number;
  payout: number;
  multiplier: number;
}

interface EscapeHistoryRow {
  id: string;
  bet: number;
  payout: number;
  multiplier: number;
  won: boolean;
  mode: EscapeMode;
  bounces: number;
  commitHash: string;
  serverSeed: string;
  nonce: number;
  createdAt: number;
}

interface EscapeStateResp {
  nextHash: string;
  nonce: number;
  modes: Record<EscapeMode, EscapeModeInfo>;
  luckOfDay: LuckEntry | null;
  luckOfWeek: LuckEntry | null;
  recentRounds: EscapeHistoryRow[];
}

interface EscapePlayResp {
  roundId: string;
  mode: EscapeMode;
  bet: number;
  won: boolean;
  bounces: number;
  bounceStep: number;
  winZonePct: number;
  multiplier: number;
  payout: number;
  landXNorm: number;
  balance: number;
  commitHash: string;
  serverSeed: string;
  nonce: number;
  nextHash: string;
}

const DEFAULT_MODES: Record<EscapeMode, EscapeModeInfo> = {
  lite: { id: 'lite', label: 'Lite', bounceStep: 0.1, winZonePct: 65, accentColor: '#4ade80' },
  mid: { id: 'mid', label: 'Mid', bounceStep: 0.15, winZonePct: 50, accentColor: '#f472b6' },
  epic: { id: 'epic', label: 'Epic', bounceStep: 0.2, winZonePct: 35, accentColor: '#c084fc' },
};

const CANVAS_W = 360;
const CANVAS_H = 316;
const RING_CX = 180;
const RING_CY = 148;
const RING_R = 96;
const GAP_RAD = (58 * Math.PI) / 180;
const FLOOR_Y = 294;
const BALL_R = 8.5;

function shortHash(h: string): string {
  if (!h) return '--------';
  if (h.length <= 12) return h;
  return `${h.slice(0, 4)}...${h.slice(-4)}`;
}

function normalizeAngle(a: number): number {
  const twoPi = Math.PI * 2;
  return ((a % twoPi) + twoPi) % twoPi;
}

function angleDiff(a: number, b: number): number {
  const d = normalizeAngle(a - b + Math.PI) - Math.PI;
  return d;
}

/** Custom SVG glowing green Money Bag icon (no raw Unicode emoji) */
function MoneyBagIcon({ size = 28, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      style={{
        filter: glow
          ? 'drop-shadow(0 0 12px rgba(74, 222, 128, 0.95))'
          : 'drop-shadow(0 3px 8px rgba(34, 197, 94, 0.5))',
        transition: 'filter 0.25s ease, transform 0.25s ease',
        transform: glow ? 'scale(1.18)' : 'scale(1)',
      }}
    >
      <defs>
        <linearGradient id="escBagGrad" x1="18" y1="6" x2="18" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#86efac" />
          <stop offset="45%" stopColor="#22c55e" />
          <stop offset="100%" stopColor="#15803d" />
        </linearGradient>
      </defs>
      <path d="M13 6L15.5 11H20.5L23 6C21 7.2 19.5 7 18 5.2C16.5 7 15 7.2 13 6Z" fill="#4ade80" />
      <rect x="13.5" y="10.2" width="9" height="2.6" rx="1.3" fill="#bbf7d0" />
      <path
        d="M14.5 12.6C9.2 15.2 7.2 20.5 7.8 25.4C8.4 30.1 12.2 32.5 18 32.5C23.8 32.5 27.6 30.1 28.2 25.4C28.8 20.5 26.8 15.2 21.5 12.6H14.5Z"
        fill="url(#escBagGrad)"
      />
      <path
        d="M18 17.5V28M15.4 20.4C15.4 19.1 16.5 18.4 18 18.4C19.5 18.4 20.5 19.1 20.5 20.2C20.5 21.4 19.4 21.9 18 22.3C16.5 22.7 15.3 23.3 15.3 24.7C15.3 26 16.5 26.8 18.1 26.8C19.7 26.8 20.7 26 20.7 24.8"
        stroke="#052e16"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Custom SVG glowing red Skull icon (no raw Unicode emoji) */
function SkullZoneIcon({ size = 28, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      style={{
        filter: glow
          ? 'drop-shadow(0 0 12px rgba(248, 113, 113, 0.95))'
          : 'drop-shadow(0 3px 8px rgba(239, 68, 68, 0.5))',
        transition: 'filter 0.25s ease, transform 0.25s ease',
        transform: glow ? 'scale(1.18)' : 'scale(1)',
      }}
    >
      <defs>
        <linearGradient id="escSkullGrad" x1="18" y1="5" x2="18" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fca5a5" />
          <stop offset="48%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
      </defs>
      <path
        d="M18 6C11.4 6 7 10.6 7 16.8C7 20.6 8.8 23.7 11.4 25.4V28.4C11.4 29.8 12.5 31 14 31H22C23.5 31 24.6 29.8 24.6 28.4V25.4C27.2 23.7 29 20.6 29 16.8C29 10.6 24.6 6 18 6Z"
        fill="url(#escSkullGrad)"
      />
      <ellipse cx="13.6" cy="18.2" rx="2.7" ry="3.1" fill="#2b070a" />
      <ellipse cx="22.4" cy="18.2" rx="2.7" ry="3.1" fill="#2b070a" />
      <path d="M18 21.4L16.7 23.8H19.3L18 21.4Z" fill="#2b070a" />
      <path d="M15 27.6V30.8M18 27.4V30.8M21 27.6V30.8" stroke="#450a0a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Small bounce-ball SVG icon for "Every bounce: +0.1x" pill */
function BounceMiniIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="8" cy="12" r="4.2" stroke="#94a3b8" strokeWidth="1.6" />
      <path d="M11.8 8.2L15.6 4.4M12.6 4.4L13.8 2.6M15.6 7.4L17.4 6.2" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface SimState {
  phase: 'idle' | 'bouncing' | 'seeking_exit' | 'escaping' | 'landed';
  ringAngle: number;
  ringFlash: number;
  ballX: number;
  ballY: number;
  vx: number;
  vy: number;
  trail: Array<{ x: number; y: number }>;
  sparks: Spark[];
  bouncesDone: number;
  targetBounces: number;
  bounceStep: number;
  accentColor: string;
  won: boolean;
  landX: number;
  payout: number;
  finalMultiplier: number;
  multPop: number;
  escapeTimer: number;
  escapeDuration: number;
  escStartX: number;
  escStartY: number;
  escVx: number;
  escVy: number;
  seekTimer: number;
  onFinish?: () => void;
}

interface EscapePageProps {
  user: UserProfile | null;
  onBalanceUpdate: (bal: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function EscapePage({ user, onBalanceUpdate, onToast }: EscapePageProps) {
  const [mode, setMode] = useState<EscapeMode>('lite');
  const [betInput, setBetInput] = useState('1.0');
  const [escapeState, setEscapeState] = useState<EscapeStateResp | null>(null);
  const [playing, setPlaying] = useState(false);
  const [liveMult, setLiveMult] = useState(1.0);
  const [liveBounces, setLiveBounces] = useState(0);
  const [outcome, setOutcome] = useState<{ won: boolean; multiplier: number; payout: number; bet: number } | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'win' | 'lose'>('all');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<EscapeMode>('lite');
  modeRef.current = mode;

  const simRef = useRef<SimState>({
    phase: 'idle',
    ringAngle: 0.4,
    ringFlash: 0,
    ballX: RING_CX,
    ballY: RING_CY,
    vx: 0,
    vy: 0,
    trail: [],
    sparks: [],
    bouncesDone: 0,
    targetBounces: 0,
    bounceStep: 0.1,
    accentColor: '#4ade80',
    won: false,
    landX: 120,
    payout: 0,
    finalMultiplier: 1,
    multPop: 0,
    escapeTimer: 0,
    escapeDuration: 0.48,
    escStartX: RING_CX,
    escStartY: RING_CY + RING_R,
    escVx: 0,
    escVy: 0,
    seekTimer: 0,
  });

  const loadState = useCallback(() => {
    apiRequest<EscapeStateResp>('/games/escape/state')
      .then((res) => setEscapeState(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Continuous 60fps HTML5 Canvas loop for the rotating neon blue ring & bouncing ball
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Subtle ambient background dust particles matching the screenshots
    const dust = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 73 + 29) % (CANVAS_W - 24)) + 12,
      y: ((i * 53 + 17) % (CANVAS_H - 40)) + 14,
      r: 1.2 + (i % 3) * 0.7,
      speedY: -5 - (i % 5) * 2.2,
      phase: i * 0.9,
    }));

    let rafId = 0;
    let lastTime: number | null = null;
    let accumulator = 0;
    const FIXED_DT = 1 / 120;

    const spawnSparks = (x: number, y: number, color: string, count: number, power = 130) => {
      const s = simRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const spd = power * (0.45 + Math.random() * 0.75);
        s.sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          color,
          size: 1.8 + Math.random() * 2.2,
        });
      }
    };

    const launchEscape = (s: SimState) => {
      // Position ball right at the open gap on the lower arc pointing toward s.landX
      const desiredExit = Math.max(
        Math.PI * 0.22,
        Math.min(Math.PI * 0.78, Math.atan2(FLOOR_Y - RING_CY, s.landX - RING_CX))
      );
      s.ringAngle = normalizeAngle(desiredExit);
      const exitX = RING_CX + Math.cos(desiredExit) * (RING_R + 2);
      const exitY = RING_CY + Math.sin(desiredExit) * (RING_R + 2);
      s.ballX = exitX;
      s.ballY = exitY;
      s.escStartX = exitX;
      s.escStartY = exitY;
      s.escapeTimer = 0;
      s.escapeDuration = 0.46;
      const gEsc = 680;
      const targetY = FLOOR_Y - BALL_R - 2;
      s.escVx = (s.landX - exitX) / s.escapeDuration;
      s.escVy = (targetY - exitY - 0.5 * gEsc * s.escapeDuration * s.escapeDuration) / s.escapeDuration;
      s.phase = 'escaping';
      spawnSparks(exitX, exitY, '#60a5fa', 10, 120);
    };

    const stepPhysics = (dt: number) => {
      const s = simRef.current;
      const curMode = modeRef.current;
      const baseSpin = curMode === 'epic' ? 2.15 : curMode === 'mid' ? 1.78 : 1.45;

      // Update sparks
      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const sp = s.sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 260 * dt;
        sp.life -= dt;
        if (sp.life <= 0) s.sparks.splice(i, 1);
      }

      s.ringFlash = Math.max(0, s.ringFlash - dt * 3.8);
      s.multPop = Math.max(0, s.multPop - dt * 4.5);

      if (s.phase === 'idle' || s.phase === 'landed') {
        s.ringAngle = normalizeAngle(s.ringAngle + baseSpin * dt);
        return;
      }

      if (s.phase === 'bouncing') {
        s.ringAngle = normalizeAngle(s.ringAngle + baseSpin * 1.15 * dt);

        // Gravity + velocity integration
        s.vy += 540 * dt;
        s.ballX += s.vx * dt;
        s.ballY += s.vy * dt;

        const dx = s.ballX - RING_CX;
        const dy = s.ballY - RING_CY;
        const dist = Math.hypot(dx, dy);
        const maxDist = RING_R - BALL_R - 2;

        if (dist >= maxDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const impactAngle = normalizeAngle(Math.atan2(ny, nx));

          // Keep the open gap away from the impact point while still counting bounces
          const gapDelta = Math.abs(angleDiff(impactAngle, s.ringAngle));
          if (gapDelta < GAP_RAD * 0.72) {
            const shiftDir = angleDiff(impactAngle, s.ringAngle) >= 0 ? -1 : 1;
            s.ringAngle = normalizeAngle(impactAngle + shiftDir * (GAP_RAD * 0.88));
          }

          // Place ball just inside inner rim
          s.ballX = RING_CX + nx * (maxDist - 0.6);
          s.ballY = RING_CY + ny * (maxDist - 0.6);

          // Reflect velocity inward with lively pinball-like energy + tangential variation
          const dot = s.vx * nx + s.vy * ny;
          if (dot > 0) {
            s.vx -= 2 * dot * nx;
            s.vy -= 2 * dot * ny;
          }

          // Add subtle tangential kick so bounces cover the whole ring dynamically
          const tangentKick = (Math.random() - 0.5) * 95 + (s.bouncesDone % 2 === 0 ? 34 : -34);
          s.vx += -ny * tangentKick;
          s.vy += nx * tangentKick;

          // Normalize energy into an exciting bouncy range (faster on high bounce counts)
          const targetSpeed = Math.min(410, 265 + s.bouncesDone * 9);
          const curSpeed = Math.hypot(s.vx, s.vy) || 1;
          s.vx = (s.vx / curSpeed) * targetSpeed;
          s.vy = (s.vy / curSpeed) * targetSpeed;

          s.bouncesDone += 1;
          s.ringFlash = 1;
          s.multPop = 1;
          const nextMult = Math.round((1 + s.bouncesDone * s.bounceStep) * 100) / 100;
          setLiveBounces(s.bouncesDone);
          setLiveMult(nextMult);
          playPeg(s.bouncesDone);
          triggerHaptic('light');
          spawnSparks(s.ballX + nx * BALL_R, s.ballY + ny * BALL_R, s.accentColor, 10, 145);

          if (s.bouncesDone >= s.targetBounces) {
            s.phase = 'seeking_exit';
            s.seekTimer = 0;
          }
        }

        s.trail.push({ x: s.ballX, y: s.ballY });
        if (s.trail.length > 14) s.trail.shift();
        return;
      }

      if (s.phase === 'seeking_exit') {
        s.seekTimer += dt;
        const desiredExit = Math.max(
          Math.PI * 0.22,
          Math.min(Math.PI * 0.78, Math.atan2(FLOOR_Y - RING_CY, s.landX - RING_CX))
        );

        // Smoothly steer the rotating gap to the exit point
        const diff = angleDiff(desiredExit, s.ringAngle);
        s.ringAngle = normalizeAngle(s.ringAngle + diff * Math.min(1, dt * 11));

        // Guide ball swiftly toward the opening
        const exitX = RING_CX + Math.cos(desiredExit) * (RING_R - BALL_R);
        const exitY = RING_CY + Math.sin(desiredExit) * (RING_R - BALL_R);
        const toX = exitX - s.ballX;
        const toY = exitY - s.ballY;
        const toDist = Math.hypot(toX, toY);

        if (toDist < 16 || s.seekTimer > 0.42) {
          launchEscape(s);
          return;
        }

        const pullSpeed = 340;
        s.vx += ((toX / toDist) * pullSpeed - s.vx) * Math.min(1, dt * 14);
        s.vy += ((toY / toDist) * pullSpeed - s.vy) * Math.min(1, dt * 14);
        s.ballX += s.vx * dt;
        s.ballY += s.vy * dt;

        s.trail.push({ x: s.ballX, y: s.ballY });
        if (s.trail.length > 16) s.trail.shift();
        return;
      }

      if (s.phase === 'escaping') {
        s.ringAngle = normalizeAngle(s.ringAngle + baseSpin * 0.65 * dt);
        s.escapeTimer += dt;
        const t = Math.min(s.escapeDuration, s.escapeTimer);
        const gEsc = 680;
        s.ballX = s.escStartX + s.escVx * t;
        s.ballY = s.escStartY + s.escVy * t + 0.5 * gEsc * t * t;

        s.trail.push({ x: s.ballX, y: s.ballY });
        if (s.trail.length > 18) s.trail.shift();

        if (s.escapeTimer >= s.escapeDuration) {
          s.ballX = s.landX;
          s.ballY = FLOOR_Y - BALL_R - 2;
          s.phase = 'landed';
          s.trail = [];
          spawnSparks(s.ballX, s.ballY, s.won ? '#4ade80' : '#f87171', 24, 195);
          if (s.onFinish) {
            const cb = s.onFinish;
            s.onFinish = undefined;
            cb();
          }
        }
      }
    };

    const draw = (nowSec: number) => {
      const s = simRef.current;
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // Ambient drifting bokeh dust specks
      for (const d of dust) {
        const py = ((d.y + nowSec * d.speedY) % (CANVAS_H - 36) + (CANVAS_H - 36)) % (CANVAS_H - 36) + 10;
        const alpha = 0.08 + 0.08 * Math.sin(nowSec * 1.4 + d.phase);
        ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, py, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Neon Blue Rotating Open Ring (302° closed arc, 58° open gap)
      const startArc = s.ringAngle + GAP_RAD / 2;
      const endArc = s.ringAngle + Math.PI * 2 - GAP_RAD / 2;

      ctx.save();
      ctx.lineCap = 'round';
      // Outer neon bloom
      ctx.beginPath();
      ctx.arc(RING_CX, RING_CY, RING_R, startArc, endArc);
      ctx.strokeStyle =
        s.ringFlash > 0.15
          ? `rgba(96, 165, 250, ${(0.55 + s.ringFlash * 0.45).toFixed(2)})`
          : 'rgba(29, 120, 255, 0.35)';
      ctx.lineWidth = 11 + s.ringFlash * 4;
      ctx.shadowColor = '#1d78ff';
      ctx.shadowBlur = 18 + s.ringFlash * 16;
      ctx.stroke();

      // Main vivid electric blue ring stroke
      ctx.beginPath();
      ctx.arc(RING_CX, RING_CY, RING_R, startArc, endArc);
      ctx.strokeStyle = s.ringFlash > 0.2 ? '#60a5fa' : '#1d78ff';
      ctx.lineWidth = 5.4;
      ctx.shadowColor = '#3b82f6';
      ctx.shadowBlur = 12;
      ctx.stroke();

      // Crisp bright inner core line
      ctx.beginPath();
      ctx.arc(RING_CX, RING_CY, RING_R, startArc, endArc);
      ctx.strokeStyle = 'rgba(191, 219, 254, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.restore();

      // Sparks on bounce / landing
      for (const sp of s.sparks) {
        const a = Math.max(0, Math.min(1, sp.life / sp.maxLife));
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Comet trail behind ball
      if (s.phase !== 'idle' && s.trail.length > 1) {
        for (let i = 0; i < s.trail.length; i++) {
          const pt = s.trail[i];
          const ratio = (i + 1) / s.trail.length;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, BALL_R * (0.28 + ratio * 0.62), 0, Math.PI * 2);
          ctx.fillStyle =
            s.phase === 'escaping'
              ? `rgba(147, 197, 253, ${(ratio * 0.45).toFixed(2)})`
              : `rgba(255, 255, 255, ${(ratio * 0.36).toFixed(2)})`;
          ctx.fill();
        }
      }

      // Luminous Bouncing Ball
      if (s.phase !== 'idle') {
        ctx.save();
        const ballGlow =
          s.phase === 'landed'
            ? s.won
              ? '#4ade80'
              : '#f87171'
            : s.accentColor;
        ctx.shadowColor = ballGlow;
        ctx.shadowBlur = 18;
        const grad = ctx.createRadialGradient(
          s.ballX - 2.5,
          s.ballY - 2.5,
          1,
          s.ballX,
          s.ballY,
          BALL_R
        );
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.65, '#f0f9ff');
        grad.addColorStop(1, ballGlow);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.ballX, s.ballY, BALL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const tick = (nowMs: number) => {
      if (lastTime === null) lastTime = nowMs;
      const frameDt = Math.min(0.05, Math.max(0, (nowMs - lastTime) / 1000));
      lastTime = nowMs;

      accumulator += frameDt;
      while (accumulator >= FIXED_DT) {
        stepPhysics(FIXED_DT);
        accumulator -= FIXED_DT;
      }

      draw(nowMs / 1000);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const modes = escapeState?.modes || DEFAULT_MODES;
  const activeMode = modes[mode] || DEFAULT_MODES.lite;
  const betVal = Math.max(0, parseFloat(betInput) || 0);
  const insufficient = user ? betVal > user.balance + 1e-6 : false;

  const adjustBet = (delta: number) => {
    if (playing) return;
    playClick();
    const next = Math.max(0.1, Math.min(500, Math.round((betVal + delta) * 100) / 100));
    setBetInput(String(next));
  };

  const handleModeSwitch = (next: EscapeMode) => {
    if (playing) return;
    playClick();
    setMode(next);
    setOutcome(null);
    setLiveMult(1.0);
    setLiveBounces(0);
    simRef.current.phase = 'idle';
  };

  const handleCopyHash = async () => {
    const fullHash = escapeState?.nextHash;
    if (!fullHash) return;
    try {
      await navigator.clipboard.writeText(fullHash);
      setCopiedHash(true);
      onToast('Provably Fair Hash nusxalandi!', 'success');
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      onToast(fullHash, 'info');
    }
  };

  const handleBet = async () => {
    if (playing) return;
    if (!Number.isFinite(betVal) || betVal < 0.05) {
      onToast('Minimal stavka 0.05 TON', 'error');
      return;
    }
    if (insufficient) {
      onToast('Balans yetarli emas', 'error');
      return;
    }

    playClick();
    setPlaying(true);
    setOutcome(null);
    setLiveMult(1.0);
    setLiveBounces(0);

    const idempotencyKey = `esc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    try {
      const res = await apiRequest<EscapePlayResp>('/games/escape/play', {
        method: 'POST',
        body: JSON.stringify({ bet: betVal, mode, idempotencyKey }),
      });

      // Visually deduct bet immediately while keeping payout hidden until ball lands
      if (user) {
        onBalanceUpdate(Math.max(0, Math.round((user.balance - res.bet) * 1000) / 1000));
      }

      const s = simRef.current;
      const launchDir = Math.random() < 0.5 ? -1 : 1;
      s.ballX = RING_CX + launchDir * (14 + Math.random() * 14);
      s.ballY = RING_CY - 22;
      s.vx = launchDir * (165 + Math.random() * 65);
      s.vy = -85 - Math.random() * 65;
      s.trail = [];
      s.sparks = [];
      s.bouncesDone = 0;
      s.targetBounces = res.bounces;
      s.bounceStep = res.bounceStep;
      s.accentColor = activeMode.accentColor;
      s.won = res.won;
      s.landX = Math.max(24, Math.min(CANVAS_W - 24, res.landXNorm * CANVAS_W));
      s.payout = res.payout;
      s.finalMultiplier = res.multiplier;
      s.phase = 'bouncing';
      s.onFinish = () => {
        setLiveMult(res.multiplier);
        setOutcome({
          won: res.won,
          multiplier: res.multiplier,
          payout: res.payout,
          bet: res.bet,
        });
        onBalanceUpdate(res.balance);
        setPlaying(false);
        if (res.won) {
          playWin();
          triggerHaptic('heavy');
          onToast(`Yutuq! x${res.multiplier.toFixed(2)} (+${res.payout.toFixed(2)} TON)`, 'success');
        } else {
          playLose();
          triggerHaptic('medium');
        }
        setEscapeState((prev) => (prev ? { ...prev, nextHash: res.nextHash } : prev));
        loadState();
      };
    } catch (err: any) {
      setPlaying(false);
      simRef.current.phase = 'idle';
      onToast(err.message || 'Xatolik yuz berdi', 'error');
    }
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      {/* Luck of the Week / Luck of the Day Header Cards (1:1 Portals Escape layout) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div className="escape-luck-card">
          <div className="escape-luck-title">Luck of the week</div>
          <div className="row-between" style={{ gap: 6 }}>
            <span className="escape-luck-user">
              <Trophy size={12} color="#fbbf24" />
              {escapeState?.luckOfWeek ? escapeState.luckOfWeek.username : '—'}
            </span>
            <span className="row" style={{ gap: 3, fontWeight: 900, fontSize: 12, color: '#fff' }}>
              {escapeState?.luckOfWeek ? `+${escapeState.luckOfWeek.profit.toFixed(2)}` : '0'}
              <TonIcon size={12} />
            </span>
          </div>
        </div>

        <div className="escape-luck-card">
          <div className="escape-luck-title">Luck of the day</div>
          <div className="row-between" style={{ gap: 6 }}>
            <span className="escape-luck-user">
              <Trophy size={12} color="#38bdf8" />
              {escapeState?.luckOfDay ? escapeState.luckOfDay.username : '—'}
            </span>
            <span className="row" style={{ gap: 3, fontWeight: 900, fontSize: 12, color: '#fff' }}>
              {escapeState?.luckOfDay ? `+${escapeState.luckOfDay.profit.toFixed(2)}` : '0'}
              <TonIcon size={12} />
            </span>
          </div>
        </div>
      </div>

      {/* Main Escape Arena Card */}
      <div className="escape-arena-card">
        {/* Top-left Every bounce pill */}
        <div className="escape-bounce-pill">
          <BounceMiniIcon />
          <span>Every bounce:</span>
          <strong style={{ color: activeMode.accentColor }}>+{activeMode.bounceStep}x</strong>
        </div>

        {/* History toggle button top-right */}
        <button
          className="escape-history-btn"
          onClick={() => {
            playClick();
            setShowHistory((v) => !v);
          }}
          title="History & Provably Fair"
          aria-label="History"
        >
          <History size={15} />
        </button>

        {/* Center Live Multiplier & Outcome HUD inside the rotating ring */}
        <div className="escape-center-hud">
          {(playing || outcome) && (
            <>
              <div
                className="escape-mult-readout"
                style={{
                  color: outcome
                    ? outcome.won
                      ? '#4ade80'
                      : '#f87171'
                    : activeMode.accentColor,
                }}
              >
                {liveMult.toFixed(2)}x
              </div>
              {playing && (
                <div className="escape-bounce-sub">{liveBounces} bounce{liveBounces === 1 ? '' : 's'}</div>
              )}
              {outcome && (
                <div
                  className={`escape-outcome-pill ${outcome.won ? 'win' : 'lose'}`}
                >
                  {outcome.won ? (
                    <>
                      +{outcome.payout.toFixed(2)} <TonIcon size={12} />
                    </>
                  ) : (
                    '0.00 TON'
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* 60fps Canvas */}
        <canvas ref={canvasRef} className="escape-canvas" />

        {/* Bottom Win Zone (Green Money Bag) vs Lose Zone (Red Skull) Floor Bar */}
        <div className="escape-floor-wrap">
          <div
            className="escape-zone-slot"
            style={{ width: `${activeMode.winZonePct}%` }}
          >
            <div className="escape-zone-icon">
              <MoneyBagIcon size={30} glow={Boolean(outcome?.won)} />
            </div>
            <div className={`escape-zone-bar win ${outcome?.won ? 'lit' : ''}`} />
          </div>

          <div
            className="escape-zone-slot"
            style={{ width: `${100 - activeMode.winZonePct}%` }}
          >
            <div className="escape-zone-icon">
              <SkullZoneIcon size={29} glow={Boolean(outcome && !outcome.won)} />
            </div>
            <div className={`escape-zone-bar lose ${outcome && !outcome.won ? 'lit' : ''}`} />
          </div>
        </div>
      </div>

      {/* Provably Fair Hash Strip */}
      <button className="escape-hash-row" onClick={handleCopyHash}>
        <span className="muted" style={{ fontWeight: 700 }}>Hash:</span>
        <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#cbd5e1' }}>
          {shortHash(escapeState?.nextHash || '')}
        </span>
        {copiedHash ? <Check size={14} color="#4ade80" /> : <Copy size={14} color="#94a3b8" />}
      </button>

      {/* Mode Switcher Row (Lite / Mid / Epic) + Win Chance Pill */}
      <div className="row-between" style={{ gap: 8 }}>
        <div className="escape-win-pct-chip">
          <span style={{ color: '#4ade80', fontWeight: 900 }}>{activeMode.winZonePct}%</span>
          <span className="muted" style={{ fontSize: 11 }}>Win zone</span>
        </div>

        <div className="escape-mode-pills">
          {(['lite', 'mid', 'epic'] as EscapeMode[]).map((m) => (
            <button
              key={m}
              disabled={playing}
              className={`escape-mode-btn ${mode === m ? `active-${m}` : ''}`}
              onClick={() => handleModeSwitch(m)}
            >
              {modes[m].label}
            </button>
          ))}
        </div>
      </div>

      {/* Bet Stepper + Primary CTA Button (1:1 bottom controls layout) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: 10 }}>
        <div className={`escape-bet-stepper ${insufficient ? 'error' : ''}`}>
          <button
            className="escape-step-btn"
            disabled={playing}
            onClick={() => adjustBet(betVal <= 1 ? -0.1 : -0.5)}
            aria-label="Decrease bet"
          >
            <Minus size={15} />
          </button>
          <div className="row" style={{ gap: 4, flex: 1, justifyContent: 'center' }}>
            <input
              type="number"
              step="0.1"
              min="0.05"
              max="500"
              disabled={playing}
              value={betInput}
              onChange={(e) => setBetInput(e.target.value)}
              className="escape-bet-input"
            />
            <TonIcon size={15} />
          </div>
          <button
            className="escape-step-btn"
            disabled={playing}
            onClick={() => adjustBet(betVal < 1 ? 0.1 : 0.5)}
            aria-label="Increase bet"
          >
            <Plus size={15} />
          </button>
        </div>

        <button
          id="btn-escape-bet"
          disabled={playing || insufficient || betVal < 0.05}
          className={`escape-cta-btn ${insufficient ? 'disabled' : ''}`}
          onClick={handleBet}
        >
          {playing ? (
            <span>Escaping...</span>
          ) : insufficient ? (
            <div className="col" style={{ alignItems: 'center', lineHeight: 1.15 }}>
              <span style={{ fontSize: 14, fontWeight: 900 }}>Bet {betVal.toFixed(2)} TON</span>
              <span style={{ fontSize: 10, opacity: 0.72, fontWeight: 700 }}>Insufficient balance</span>
            </div>
          ) : (
            <span className="row" style={{ gap: 5, justifyContent: 'center' }}>
              Bet {betVal.toFixed(2)} <TonIcon size={15} />
            </span>
          )}
        </button>
      </div>

      {/* Quick Bet Presets — Clean 6-pill responsive grid */}
      <div className="escape-quick-row">
        {[0.1, 0.5, 1, 5, 10].map((val) => (
          <button
            key={val}
            type="button"
            disabled={playing}
            className={`escape-quick-chip ${Math.abs(betVal - val) < 0.001 ? 'active' : ''}`}
            onClick={() => {
              playClick();
              setBetInput(String(val));
            }}
          >
            {val}
          </button>
        ))}
        <button
          type="button"
          disabled={playing}
          className="escape-quick-chip accent"
          onClick={() => {
            playClick();
            const doubled = Math.min(user?.balance || 500, Math.round(betVal * 2 * 100) / 100);
            setBetInput(String(Math.max(0.1, doubled)));
          }}
        >
          2×
        </button>
      </div>

      {/* Escape History & Provably Fair Modal Overlay (triggered by clock icon) */}
      {showHistory && (() => {
        const allRounds = escapeState?.recentRounds || [];
        const wins = allRounds.filter((r) => r.won);
        const losses = allRounds.filter((r) => !r.won);
        const totalBet = allRounds.reduce((s, r) => s + r.bet, 0);
        const totalWon = wins.reduce((s, r) => s + r.payout, 0);
        const visibleRounds =
          historyFilter === 'win' ? wins : historyFilter === 'lose' ? losses : allRounds;

        return (
          <div
            className="modal-backdrop"
            style={{ zIndex: 90, alignItems: 'flex-end' }}
            onClick={() => setShowHistory(false)}
          >
            <div className="escape-history-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="row-between">
                <div className="row" style={{ gap: 8 }}>
                  <ShieldCheck size={18} color="#4ade80" />
                  <div>
                    <div style={{ fontWeight: 900, fontSize: 15 }}>Escape Tarixi</div>
                    <div className="muted" style={{ fontSize: 11 }}>Tikish, yutuq va yutqazishlar</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="back-btn"
                  style={{ width: 32, height: 32 }}
                  onClick={() => setShowHistory(false)}
                  aria-label="Close history"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Summary Metrics */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <div className="escape-stat-box">
                  <span className="muted" style={{ fontSize: 10 }}>Tikilgan</span>
                  <span style={{ fontWeight: 900, fontSize: 13 }}>{totalBet.toFixed(2)} TON</span>
                </div>
                <div className="escape-stat-box win">
                  <span style={{ fontSize: 10, color: '#86efac' }}>Yutuq ({wins.length})</span>
                  <span style={{ fontWeight: 900, fontSize: 13, color: '#4ade80' }}>+{totalWon.toFixed(2)}</span>
                </div>
                <div className="escape-stat-box lose">
                  <span style={{ fontSize: 10, color: '#fca5a5' }}>Yutqazish ({losses.length})</span>
                  <span style={{ fontWeight: 900, fontSize: 13, color: '#f87171' }}>{losses.length} ta</span>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="seg-tabs">
                <button
                  type="button"
                  className={`seg-tab ${historyFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setHistoryFilter('all')}
                >
                  Barchasi ({allRounds.length})
                </button>
                <button
                  type="button"
                  className={`seg-tab ${historyFilter === 'win' ? 'active' : ''}`}
                  onClick={() => setHistoryFilter('win')}
                >
                  Yutuq ({wins.length})
                </button>
                <button
                  type="button"
                  className={`seg-tab ${historyFilter === 'lose' ? 'active' : ''}`}
                  onClick={() => setHistoryFilter('lose')}
                >
                  Yutqazish ({losses.length})
                </button>
              </div>

              {visibleRounds.length === 0 ? (
                <div className="muted" style={{ textAlign: 'center', padding: '24px 0', fontSize: 13 }}>
                  Hali yozuvlar yo‘q
                </div>
              ) : (
                <div className="col" style={{ gap: 6, maxHeight: '46vh', overflowY: 'auto' }}>
                  {visibleRounds.map((r) => {
                    const dt = new Date(r.createdAt);
                    const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
                    return (
                      <div
                        key={r.id}
                        className="row-between"
                        style={{
                          padding: '9px 11px',
                          borderRadius: 12,
                          background: 'rgba(255,255,255,0.04)',
                          border: `1px solid ${r.won ? 'rgba(74,222,128,0.24)' : 'rgba(248,113,113,0.2)'}`,
                        }}
                      >
                        <div className="col" style={{ gap: 3 }}>
                          <div className="row" style={{ gap: 6 }}>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 900,
                                textTransform: 'uppercase',
                                color: DEFAULT_MODES[r.mode]?.accentColor || '#4ade80',
                              }}
                            >
                              {r.mode}
                            </span>
                            <span style={{ fontSize: 12, fontWeight: 800 }}>
                              Tikish: {r.bet.toFixed(2)} TON
                            </span>
                            <span className="muted" style={{ fontSize: 10 }}>{timeStr}</span>
                          </div>
                          <div className="row" style={{ gap: 8 }}>
                            <span className="muted" style={{ fontSize: 10 }}>
                              {r.bounces} bounce
                            </span>
                            <span className="muted" style={{ fontSize: 10, fontFamily: 'monospace' }}>
                              Hash: {shortHash(r.commitHash)}
                            </span>
                          </div>
                        </div>
                        <div className="col" style={{ alignItems: 'flex-end', gap: 2 }}>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 900,
                              color: r.won ? '#4ade80' : '#f87171',
                            }}
                          >
                            {r.won ? `+${r.payout.toFixed(2)} TON` : `-${r.bet.toFixed(2)} TON`}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              color: r.won ? '#86efac' : '#fca5a5',
                            }}
                          >
                            {r.won ? `YUTUQ • x${r.multiplier.toFixed(2)}` : 'YUTQAZISH'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
