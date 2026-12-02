// KILN-9: HELIOS BREAKER — browser shell. Owns the canvas, the fixed-step
// loop, screen transitions and sound triggers. The simulation lives in
// world.js; this file only feeds it input and draws its state.
//
// URL hooks (all offline, all deterministic):
//   ?seed=N        fixed run seed (default 20261202)
//   ?shot=start|play|end&seed=N   frozen screenshot scene
//   ?demo=cover|chaos|upgrades|debrief   staged peak-action frame
//   F10            save the current frame as a PNG

import { BEST_KEY, STEP } from './config.js';
import { createInput, createSyntheticInput } from './input.js';
import { render } from './render.js';
import { stageDemo, stageShot } from './shots.js';
import { createWorld, gameOver, startRun, stepWorld, EVENT } from './world.js';
import { setMuted, sfx, unlockAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '20261202') | 0;
const shot = params.get('shot');
// ?stage= is a short alias for the demo scenes (?stage=cover|tree|sec13).
const stageAlias = { cover: 'cover', tree: 'upgrades', sec13: 'chaos' }[params.get('stage') || ''] || null;
const demo = params.get('demo') || stageAlias;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 1280;
canvas.height = 720;

const statusEl = document.getElementById('status');
const world = createWorld(seed);
try {
  world.best = Number(localStorage.getItem(BEST_KEY) || '0') || 0;
} catch {
  world.best = 0;
}

function saveBest() {
  if (world.score > world.best) {
    world.best = world.score;
    try { localStorage.setItem(BEST_KEY, String(world.best)); } catch { /* offline-safe */ }
  }
}

function playEvents(events) {
  for (const e of events) {
    if (e === EVENT.SHOOT) sfx.shoot();
    else if (e === EVENT.KILL) sfx.kill();
    else if (e === EVENT.PARRY) sfx.parry();
    else if (e === EVENT.DASH) sfx.dash();
    else if (e === EVENT.HURT) sfx.hurt();
    else if (e === EVENT.SHARD) sfx.shard();
    else if (e === EVENT.PICKUP) sfx.pickup();
    else if (e === EVENT.MELTDOWN) sfx.meltdown();
    else if (e === EVENT.GRIDLOCK) sfx.gridlock();
    else if (e === EVENT.SECTOR) sfx.sector();
    else if (e === EVENT.BOSS) sfx.boss();
    else if (e === EVENT.OVER) sfx.over();
    else if (e === EVENT.CLICK) sfx.click();
    else if (e === EVENT.BUY) sfx.buy();
    // EVENT.HIT is deliberately silent: tether damage would spam it.
  }
}

function announce() {
  if (!statusEl) return;
  statusEl.textContent = `Score ${world.score}. Sector ${world.sector}. Hull ${world.armor} of ${world.stats.maxArmor}. Multiplier x${world.mult.toFixed(1)}.`;
}

// ---- Frozen screenshot / demo mode: stage once, render once, stop. ----
if (shot || demo) {
  const staged = demo ? stageDemo(demo, world) : stageShot(shot, world);
  if (staged.best > world.best) world.best = staged.best;
  render(ctx, world, staged.screen);
  announce();
  window.__kiln9 = { world, screen: staged.screen, shot: shot || null, demo: demo || null, seed };
  window.__shotReady = true;
} else {
  // ---- Live game. ----
  const input = createInput(canvas);
  let screen = 'title';
  let paused = false;
  let muted = false;
  let acc = 0;
  let last = performance.now();

  function deploy() {
    unlockAudio();
    startRun(world);
    screen = 'play';
    announce();
  }

  function backToTitle() {
    saveBest();
    const seedNow = world.seed;
    const fresh = createWorld(seedNow);
    fresh.best = world.best;
    Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
    world.state = 'title';
    world.attract = true;
    screen = 'title';
  }

  canvas.addEventListener('mousedown', () => {
    unlockAudio();
    if (screen === 'title') deploy();
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const dtMs = Math.min(100, now - last);
    last = now;
    if (paused) {
      if (input.pressed.has('p')) { input.pressed.clear(); paused = false; }
      render(ctx, world, screen);
      return;
    }
    acc += dtMs / 1000;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      // Screen-level keys, read before the world consumes the press set.
      const pressed = input.pressed;
      if (screen === 'title' && (pressed.has('Enter') || pressed.has('enter'))) deploy();
      else if (screen === 'play' && pressed.has('p')) paused = true;
      else if (screen === 'over' && (pressed.has('r') || pressed.has('Enter') || pressed.has('enter'))) deploy();
      else if (screen === 'over' && pressed.has('t')) backToTitle();
      if (pressed.has('m')) { muted = !muted; setMuted(muted); }
      if (world.state === 'over' && screen !== 'over') {
        screen = 'over';
        saveBest();
        announce();
      }
      if (world.state === 'upgrade') screen = 'upgrade';
      if (world.state === 'play') screen = 'play';
      const events = stepWorld(world, input, STEP);
      playEvents(events);
      acc -= STEP;
      steps += 1;
    }
    if (steps === 5) acc = 0;
    render(ctx, world, screen);
  }

  // F10: clean PNG snapshot of the exact canvas frame.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F10') {
      e.preventDefault();
      canvas.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'kiln9-capture.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }, 'image/png');
    }
  });

  window.__kiln9 = { world, input, seed };
  requestAnimationFrame(frame);
}
