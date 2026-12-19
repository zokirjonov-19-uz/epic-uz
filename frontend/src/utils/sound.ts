// Zero-dependency Web Audio API Sound Effects Engine for Epic Gift Mini App

let audioCtx: AudioContext | null = null;
let soundEnabled = localStorage.getItem('epic_sound') !== 'false';

function getCtx(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function toggleSoundEnabled(): boolean {
  soundEnabled = !soundEnabled;
  localStorage.setItem('epic_sound', String(soundEnabled));
  if (soundEnabled) playClick();
  return soundEnabled;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playClick() {
  playTone(580, 0.055, 'triangle', 0.06, 0, 320);
}

export function playTick() {
  playTone(920, 0.035, 'square', 0.035, 0, 500);
}

export function playPeg(row = 0) {
  const base = 520 + Math.min(16, row) * 32;
  playTone(base, 0.075, 'sine', 0.055, 0, base * 1.12);
}

export function playLaunch() {
  playTone(220, 0.28, 'sawtooth', 0.05, 0, 680);
}

export function playWin() {
  playTone(523.25, 0.14, 'triangle', 0.09, 0);
  playTone(659.25, 0.14, 'triangle', 0.09, 0.09);
  playTone(783.99, 0.18, 'triangle', 0.1, 0.18);
  playTone(1046.5, 0.3, 'sine', 0.1, 0.27);
}

export function playLose() {
  playTone(260, 0.18, 'sawtooth', 0.07, 0, 140);
  playTone(150, 0.25, 'triangle', 0.08, 0.14, 75);
}
