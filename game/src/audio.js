// Procedural sound effects, synthesized with WebAudio at run time.
// No audio files, no network: every zap, boom and chime is an oscillator
// envelope built here. Silent until the first user gesture (browser rule),
// and fully inert when AudioContext is unavailable (Node tests, headless).

import { createRandom } from './random.js';

let ctx = null;
let muted = false;
let master = null;

// Pre-computed white-noise buffer from a fixed seed: the audio path never
// draws from Math.random, so even the sound layer is deterministic.
const noiseRng = createRandom(0x9e3779b9);
const NOISE_LEN = 48000;
const NOISE_DATA = new Float32Array(NOISE_LEN);
for (let i = 0; i < NOISE_LEN; i += 1) NOISE_DATA[i] = noiseRng() * 2 - 1;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(m) {
  muted = !!m;
  if (master) master.gain.value = muted ? 0 : 0.16;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const c = ensure();
  if (!c || !master) return;
  try {
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    // Audio is decoration; never let it break the game.
  }
}

function noise(dur, vol, filterFreq) {
  if (muted) return;
  const c = ensure();
  if (!c || !master) return;
  try {
    const t0 = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = NOISE_DATA[i % NOISE_LEN] * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  } catch {
    // Audio is decoration; never let it break the game.
  }
}

export const sfx = {
  shoot() { tone(880, 0.06, 'square', 0.12, 520); },
  hit() { tone(220, 0.05, 'square', 0.1, 160); },
  kill() { tone(520, 0.14, 'sawtooth', 0.14, 90); noise(0.12, 0.12, 2400); },
  parry() { tone(1240, 0.12, 'triangle', 0.2, 2480); },
  dash() { noise(0.14, 0.14, 3200); tone(340, 0.12, 'sine', 0.12, 900); },
  hurt() { tone(140, 0.25, 'sawtooth', 0.22, 60); noise(0.2, 0.16, 900); },
  shard() { tone(1560, 0.07, 'sine', 0.1, 2090); },
  pickup() { tone(660, 0.1, 'triangle', 0.14, 990); tone(990, 0.12, 'triangle', 0.12, 1320); },
  meltdown() { tone(98, 0.6, 'sawtooth', 0.24, 1560); noise(0.5, 0.2, 5200); },
  gridlock() { tone(784, 0.16, 'triangle', 0.18, 1568); tone(1175, 0.2, 'triangle', 0.14, 1760); },
  sector() { tone(523, 0.14, 'triangle', 0.16); tone(784, 0.2, 'triangle', 0.16); },
  boss() { tone(82, 0.5, 'sawtooth', 0.2, 55); noise(0.4, 0.14, 700); },
  over() { tone(392, 0.3, 'triangle', 0.16, 196); tone(262, 0.5, 'triangle', 0.16, 131); },
  click() { tone(700, 0.05, 'square', 0.1); },
  buy() { tone(880, 0.1, 'triangle', 0.16, 1320); tone(1320, 0.14, 'triangle', 0.12, 1760); },
};
