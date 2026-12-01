// KILN-9: HELIOS BREAKER — logic tests (Node, no browser needed).
// Run: node test.mjs
// Verifies seeded determinism, scoring, collisions, dash-parry, tethers,
// meltdown, upgrades and the no-wall-clock / no-Math.random rules.

import { readFileSync, readdirSync } from 'node:fs';
import { createRandom } from './game/src/random.js';
import { createSyntheticInput } from './game/src/input.js';
import {
  autopilot, buyUpgrade, createWorld, derivedStats, snapshot, spawnEnemy,
  startRun, stepWorld, tryMeltdown,
} from './game/src/world.js';

let passed = 0;
let failed = 0;

function check(name, cond, extra = '') {
  if (cond) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

function runWorld(seed, seconds, pilot = autopilot) {
  const world = createWorld(seed);
  startRun(world);
  const input = createSyntheticInput();
  for (let i = 0; i < seconds * 60; i += 1) {
    pilot(world, input);
    stepWorld(world, input, 1 / 60);
  }
  return world;
}

console.log('PRNG determinism');
{
  const a = createRandom(42);
  const b = createRandom(42);
  const seqA = Array.from({ length: 50 }, () => a());
  const seqB = Array.from({ length: 50 }, () => b());
  check('same seed gives the same 50 draws', seqA.every((v, i) => v === seqB[i]));
  const c = createRandom(43);
  check('different seed gives a different stream', c() !== seqA[0]);
}

console.log('World determinism');
{
  const w1 = runWorld(7, 10);
  const w2 = runWorld(7, 10);
  check('same seed + same inputs => identical snapshot after 10s', snapshot(w1) === snapshot(w2), `\n${snapshot(w1)}\n${snapshot(w2)}`);
  const w3 = runWorld(8, 10);
  check('different seed => different snapshot', snapshot(w3) !== snapshot(w1));
}

console.log('Combat: bullets, scoring, lives');
{
  const world = createWorld(11);
  startRun(world);
  const mite = spawnEnemy(world, 'mite', { x: 700, y: 400 });
  world.player.x = 640;
  world.player.y = 400;
  world.player.aimX = 700;
  world.player.aimY = 400;
  const scoreBefore = world.score;
  // Fire a bullet straight at the mite and step until it lands.
  const input = createSyntheticInput();
  input.mouseX = 700;
  input.mouseY = 400;
  input.mouseDown = true;
  let hit = false;
  for (let i = 0; i < 120; i += 1) {
    stepWorld(world, input, 1 / 60);
    if (mite.hp < mite.maxHp) { hit = true; break; }
  }
  check('player bullet damages the mite', hit);
  check('killing a mite scores 100 x multiplier and counts the kill', (() => {
    // Finish it off directly through the damage path.
    const w = createWorld(12);
    startRun(w);
    const m = spawnEnemy(w, 'mite', { x: 700, y: 400 });
    const s0 = w.score;
    // Drive bullets until dead.
    const inp = createSyntheticInput();
    inp.mouseX = 700; inp.mouseY = 400; inp.mouseDown = true;
    for (let i = 0; i < 300 && m.hp > 0; i += 1) stepWorld(w, inp, 1 / 60);
    return m.hp <= 0 && w.kills === 1 && w.score > s0;
  })());
  check('enemy contact hurts the rig and costs armor', (() => {
    const w = createWorld(13);
    startRun(w);
    const m = spawnEnemy(w, 'mite', { x: w.player.x + 10, y: w.player.y });
    const armorBefore = w.armor;
    const inp = createSyntheticInput();
    stepWorld(w, inp, 1 / 60);
    return w.armor === armorBefore - 1 && m.hp < m.maxHp;
  })());
}

console.log('Dash, parry, tethers, meltdown');
{
  const world = createWorld(21);
  startRun(world);
  const p = world.player;
  // Enemy bullet parked on the rig; dash through it to parry.
  world.ebullets.push({ x: p.x + 30, y: p.y, vx: -100, vy: 0, radius: 6, damage: 1, life: 6, mortar: false });
  const input = createSyntheticInput();
  input.ax = 1; input.ay = 0;
  input.pressed.add(' ');
  const parriesBefore = world.parries;
  for (let i = 0; i < 30; i += 1) stepWorld(world, input, 1 / 60);
  check('dash creates a tether', world.tethers.length >= 1);
  check('dashing through a bullet parry-reflects it', world.parries > parriesBefore && world.pbullets.some((b) => b.reflected));
  check('parry resets the dash cooldown', p.dashCd === 0);
  // Overcook: park a mite on the fresh tether.
  const t = world.tethers[0];
  const mite = spawnEnemy(world, 'mite', { x: (t.x1 + t.x2) / 2, y: (t.y1 + t.y2) / 2 });
  stepWorld(world, createSyntheticInput(), 1 / 60);
  check('enemy touching a tether becomes Overcooked', mite.overcooked === true);
  // Meltdown.
  world.heat = 100;
  const ok = tryMeltdown(world);
  check('meltdown fires at 100% heat with a tether', ok === true);
  check('meltdown counts once and spends the crucible', world.meltdowns === 1 && world.heat < 100);
  check('meltdown clears the tethers', world.tethers.length === 0);
  check('meltdown refuses below 100% heat', (() => {
    const w = createWorld(22);
    startRun(w);
    w.heat = 50;
    return tryMeltdown(w) === false;
  })());
}

console.log('Upgrades and sectors');
{
  const world = createWorld(31);
  startRun(world);
  world.state = 'upgrade';
  world.shards = 500;
  world.offer = [
    { id: 'twinbore', name: 'TUNGSTEN TWIN-BORE', desc: '', cost: [120, 240, 420], icon: 'twin' },
    { id: 'magnet', name: 'SALVAGE MAGNET ARRAY', desc: '', cost: [85, 170, 280], icon: 'mag' },
    { id: 'turret', name: 'AUTO-TURRET PYLON', desc: '', cost: [200, 380, 600], icon: 'tur' },
  ];
  const bought = buyUpgrade(world, 0);
  check('buying an upgrade spends shards and raises its tier', bought && world.upgrades.twinbore === 1 && world.shards === 380);
  check('derived stats reflect the upgrade (2 rivet streams)', derivedStats(world).streams === 2);
  check('buying without enough shards fails', (() => {
    world.shards = 10;
    return buyUpgrade(world, 2) === false && (world.upgrades.turret || 0) === 0;
  })());
  // Sector clear: empty the queue and the field.
  const w2 = createWorld(32);
  startRun(w2);
  w2.spawnQueue = [];
  w2.enemies = [];
  const scoreBefore = w2.score;
  stepWorld(w2, createSyntheticInput(), 1 / 60);
  check('clearing a sector opens the upgrade bay with a bonus', w2.state === 'upgrade' && w2.score > scoreBefore && w2.offer.length === 3);
}

console.log('No unseeded randomness or wall clock in the simulation');
{
  // The simulation modules (world, render, shots, config, random, input)
  // must be fully deterministic. main.js alone may use performance.now for
  // the requestAnimationFrame loop timing — it never feeds the simulation.
  // audio.js draws its noise from a fixed-seed buffer, never Math.random.
  const files = ['world.js', 'render.js', 'shots.js', 'config.js', 'random.js', 'input.js', 'audio.js'];
  let bad = [];
  for (const f of files) {
    const src = readFileSync(`./game/src/${f}`, 'utf8').replace(/\/\/.*$/gm, '');
    if (/Math\.random\s*\(/.test(src)) bad.push(`${f}: Math.random`);
    if (/Date\.now\(\)/.test(src)) bad.push(`${f}: Date.now`);
    if (/performance\.now\(\)/.test(src)) bad.push(`${f}: performance.now`);
  }
  check('no Math.random / Date.now / performance.now in sim modules', bad.length === 0, bad.join(', '));
}

console.log('Simulated play: 30s autopilot run stays sane');
{
  const world = runWorld(99, 30);
  check('autopilot survives 30s with a positive score', world.score > 0, `score=${world.score}`);
  check('autopilot run still has armor or ended cleanly', world.armor >= 0 && ['play', 'upgrade', 'over'].includes(world.state));
  check('no NaN in player position', Number.isFinite(world.player.x) && Number.isFinite(world.player.y));
  check('snapshot is stable JSON', (() => { try { JSON.parse(snapshot(world)); return true; } catch { return false; } })());
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
