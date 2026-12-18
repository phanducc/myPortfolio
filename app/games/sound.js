// Tổng hợp âm thanh Web Audio API và phản hồi rung cho mini game (không cần tải file ngoài).

const SOUND_KEY = 'pd_game_sound';
const HAPTIC_KEY = 'pd_game_haptic';

let audioCtx = null;
let soundEnabled = readBool(SOUND_KEY, true);
let hapticEnabled = readBool(HAPTIC_KEY, true);
let lastScoreAt = 0;

function readBool(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    if (val === '0') return false;
    if (val === '1') return true;
  } catch {
    /* bỏ qua khi trình duyệt chặn storage */
  }
  return fallback;
}

function writeBool(key, value) {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    /* bỏ qua */
  }
}

function prefersReducedMotion() {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

function ensureCtx() {
  if (!soundEnabled || typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function scheduleTone(ctx, freq, duration, delay, type, peak) {
  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.015);
  } catch {
    /* bỏ qua lỗi AudioContext nếu trình duyệt chặn autoplay */
  }
}

function tone(freq, duration, delay = 0, type = 'triangle', peak = 0.055) {
  const ctx = ensureCtx();
  if (!ctx) return;
  if (ctx.state === 'running') {
    scheduleTone(ctx, freq, duration, delay, type, peak);
    return;
  }
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    ctx
      .resume()
      .then(() => {
        if (ctx === audioCtx && soundEnabled && ctx.state === 'running') {
          scheduleTone(ctx, freq, duration, delay, type, peak);
        }
      })
      .catch(() => {});
  }
}

export function isSoundEnabled() {
  return soundEnabled;
}

function setSoundEnabled(next) {
  soundEnabled = Boolean(next);
  writeBool(SOUND_KEY, soundEnabled);
  if (soundEnabled) unlockAudio();
  return soundEnabled;
}

export function toggleSound() {
  return setSoundEnabled(!soundEnabled);
}

export function isHapticEnabled() {
  return hapticEnabled;
}

function setHapticEnabled(next) {
  hapticEnabled = Boolean(next);
  writeBool(HAPTIC_KEY, hapticEnabled);
  return hapticEnabled;
}

export function toggleHaptic() {
  const next = setHapticEnabled(!hapticEnabled);
  if (next) vibrate(12);
  return next;
}

export function unlockAudio() {
  return ensureCtx();
}

/** @param {number | number[]} [pattern] */
function vibrate(pattern = 12) {
  if (!hapticEnabled || prefersReducedMotion()) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    /* bỏ qua */
  }
}

export function playClick() {
  tone(480, 0.04, 0, 'sine', 0.035);
}

export function playPause() {
  tone(392, 0.06, 0, 'sine', 0.04);
}

export function playScore() {
  const now = performance.now();
  if (now - lastScoreAt < 55) return;
  lastScoreAt = now;
  tone(587.33, 0.06, 0, 'triangle', 0.05);
  tone(880, 0.08, 0.045, 'triangle', 0.055);
  vibrate(10);
}

export function playRecord() {
  tone(523.25, 0.075, 0, 'triangle', 0.06);
  tone(659.25, 0.075, 0.065, 'triangle', 0.06);
  tone(1046.5, 0.14, 0.13, 'triangle', 0.065);
  vibrate([15, 35, 20]);
}

export function playStage() {
  tone(523.25, 0.07, 0, 'triangle', 0.055);
  tone(659.25, 0.07, 0.06, 'triangle', 0.055);
  tone(783.99, 0.07, 0.12, 'triangle', 0.055);
  tone(1046.5, 0.15, 0.18, 'triangle', 0.06);
  vibrate([15, 30, 15]);
}

export function playOver() {
  tone(329.63, 0.11, 0, 'sawtooth', 0.035);
  tone(220, 0.19, 0.1, 'sawtooth', 0.035);
  vibrate([25, 45, 35]);
}
