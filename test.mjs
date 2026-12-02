// KILN-9: HELIOS BREAKER — logic tests (Node, no browser needed).
// Run: node test.mjs
// Verifies seeded determinism, scoring, collisions, dash-parry, tethers,
// meltdown, upgrades and the no-wall-clock / no-Math.random rules.

import { readFileSync, readdirSync } from 'node:fs';
import { ENEMIES, FORGE_NODES, SECTORS } from './game/src/config.js';
import { coilPhase, detonateMine, hitIngot, updateCrucible, ventPhase } from './game/src/crucible.js';
import { createRandom, distToSegment } from './game/src/random.js';
import { createSyntheticInput } from './game/src/input.js';
import {
  autopilot, buyUpgrade, createWorld, derivedStats, halveTierMult, nextTierMult,
  prevTierMult, rankFor, snapshot, spawnEnemy, startRun, startSector, stepWorld, streakLabel,
  tryMeltdown,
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
  // The simulation modules (world, render, shots, config, random, input,
  // crucible) must be fully deterministic. main.js alone may use
  // performance.now for the requestAnimationFrame loop timing — it never
  // feeds the simulation. audio.js draws its noise from a fixed-seed
  // buffer, never Math.random.
  const files = ['world.js', 'render.js', 'shots.js', 'config.js', 'random.js', 'input.js', 'audio.js', 'crucible.js'];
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

console.log('v2: Forge Matrix tree (15 nodes, 3 branches, prereqs)');
{
  check('15 nodes across 3 branches', FORGE_NODES.length === 15
    && FORGE_NODES.filter((n) => n.branch === 'kinetic').length === 5
    && FORGE_NODES.filter((n) => n.branch === 'thermal').length === 5
    && FORGE_NODES.filter((n) => n.branch === 'salvage').length === 5);
  check('every parent id resolves to a node', FORGE_NODES.filter((n) => n.parent)
    .every((n) => FORGE_NODES.some((m) => m.id === n.parent)));
  check('3 capstones, one per branch', FORGE_NODES.filter((n) => n.tier === 3).length === 3);
  check('fresh run offers only the 3 roots', (() => {
    const w = createWorld(41);
    startRun(w);
    w.spawnQueue = [];
    w.enemies = [];
    stepWorld(w, createSyntheticInput(), 1 / 60);
    return w.state === 'upgrade' && w.offer.length === 3
      && w.offer.every((u) => u.tier === 0);
  })());
  check('buying a root unlocks its mid-tier nodes', (() => {
    const w = createWorld(42);
    startRun(w);
    w.state = 'upgrade';
    w.shards = 2000;
    w.offer = FORGE_NODES.filter((n) => n.tier === 0);
    buyUpgrade(w, 0); // twinbore
    w.offer = [];
    // Re-roll the offer the way the game does.
    w.state = 'upgrade';
    const w2 = createWorld(43);
    startRun(w2);
    w2.upgrades = { twinbore: 1 };
    w2.state = 'upgrade';
    w2.shards = 2000;
    // Simulate a sector clear to roll a fresh offer.
    w2.spawnQueue = [];
    w2.enemies = [];
    w2.state = 'play';
    stepWorld(w2, createSyntheticInput(), 1 / 60);
    return w2.state === 'upgrade' && w2.offer.some((u) => u.parent === 'twinbore');
  })());
  check('capstone stats land: railbarrage every 5th volley is a lance', (() => {
    const w = createWorld(44);
    startRun(w);
    w.upgrades = { twinbore: 3, piercing: 2, heavybore: 2, railbarrage: 1 };
    w.stats = derivedStats(w);
    const inp = createSyntheticInput();
    inp.mouseX = 900; inp.mouseY = 400; inp.mouseDown = true;
    for (let i = 0; i < 5; i += 1) {
      w.player.fireCd = 0;
      stepWorld(w, inp, 1 / 60);
    }
    return w.pbullets.some((b) => b.lance === true && b.pierce === 99);
  })());
  check('corona ring damages enemies in its radius', (() => {
    const w = createWorld(45);
    startRun(w);
    w.upgrades = { thrusters: 1, overheat: 2, coronaring: 1 };
    w.stats = derivedStats(w);
    const m = spawnEnemy(w, 'mite', { x: w.player.x + 50, y: w.player.y });
    const hpBefore = m.hp;
    stepWorld(w, createSyntheticInput(), 1 / 60);
    return m.hp < hpBefore && w.haloR > 0;
  })());
}

console.log('v2: Heat Multiplier ladder + graze + streaks');
{
  check('ladder climbs x1 -> x2 -> x3 -> x4 -> x6 -> x8', (() => {
    let m = 1;
    const seq = [];
    for (let i = 0; i < 6; i += 1) { m = nextTierMult(m); seq.push(m); }
    return seq.join(',') === '2,3,4,6,8,8';
  })());
  check('ladder steps down one rung at a time', prevTierMult(8) === 6 && prevTierMult(6) === 4 && prevTierMult(2) === 1);
  check('hull damage halves the multiplier (x8 -> x4)', halveTierMult(8) === 4 && halveTierMult(6) === 3 && halveTierMult(2) === 1);
  check('streak labels at 5 / 10 / 20 / 35', streakLabel(5) === 'IGNITED' && streakLabel(10) === 'WHITE HOT'
    && streakLabel(20) === 'SOLAR FLARE' && streakLabel(35) === 'SUPERNOVA' && streakLabel(4) === null);
  check('graze pays +50 and marks the bullet once', (() => {
    const w = createWorld(51);
    startRun(w);
    const p = w.player;
    w.ebullets.push({ x: p.x + 40, y: p.y, vx: -20, vy: 0, radius: 6, damage: 1, life: 6, mortar: false, grazed: false });
    const scoreBefore = w.score;
    stepWorld(w, createSyntheticInput(), 1 / 60);
    const first = w.score - scoreBefore;
    stepWorld(w, createSyntheticInput(), 1 / 60);
    return first === 50 && w.grazes === 1 && w.ebullets[0]?.grazed === true;
  })());
  check('a kill climbs the ladder and refreshes the decay window', (() => {
    const w = createWorld(52);
    startRun(w);
    const m = spawnEnemy(w, 'mite', { x: 700, y: 400 });
    const inp = createSyntheticInput();
    inp.mouseX = 700; inp.mouseY = 400; inp.mouseDown = true;
    for (let i = 0; i < 300 && m.hp > 0; i += 1) stepWorld(w, inp, 1 / 60);
    return m.hp <= 0 && w.mult === 2 && w.multTimer > 0;
  })());
}

console.log('v2: Inner Crucible sectors 11-14 and hazards');
{
  check('14 sectors defined, 11-14 named for the Inner Crucible', SECTORS.length === 14
    && SECTORS[10].name.includes('SLAG CONVEYOR')
    && SECTORS[13].name.includes('HELIOS CRUCIBLE'));
  check('sector 11 stages 6 slag ingots on two rails', (() => {
    const w = createWorld(61);
    startRun(w);
    startSector(w, 11);
    return w.ingots.length === 6 && w.ingots.every((i) => i.hp === 60);
  })());
  check('sector 12 stages 2 induction coils', (() => {
    const w = createWorld(62);
    startRun(w);
    startSector(w, 12);
    return w.coils.length === 2 && coilPhase(0) === 'idle' && coilPhase(6.5) === 'telegraph' && coilPhase(8) === 'active';
  })());
  check('sector 13 stages 4 flare vents in alternating pairs', (() => {
    const w = createWorld(63);
    startRun(w);
    startSector(w, 13);
    w.time = 0;
    return w.vents.length === 4 && ventPhase(w, w.vents[0]) === 'telegraph' && ventPhase(w, w.vents[1]) === 'blast';
  })());
  check('sector 14 spawns HELIOS-PRIME as the boss', (() => {
    const w = createWorld(64);
    startRun(w);
    startSector(w, 14);
    const boss = spawnEnemy(w, 'helios');
    return boss.type === 'helios' && w.boss === boss && boss.turrets.length === 2 && boss.phase === 1;
  })());
  check('clearing sector 14 wins the run', (() => {
    const w = createWorld(65);
    startRun(w);
    startSector(w, 14);
    w.spawnQueue = [];
    w.enemies = [];
    stepWorld(w, createSyntheticInput(), 1 / 60);
    return w.state === 'over' && w.victory === true;
  })());
  check('player bullets shatter an ingot and enemy bullets stop at it', (() => {
    const w = createWorld(66);
    startRun(w);
    startSector(w, 11);
    const ing = w.ingots[0];
    const hooks = { burst: () => {}, floater: () => {}, damageEnemy: () => {}, hurtPlayer: () => {}, dropShards: () => {} };
    const hit = hitIngot(w, ing.x, ing.y, 60, hooks);
    w.ebullets.push({ x: w.ingots[1].x, y: w.ingots[1].y, vx: 0, vy: 100, radius: 6, damage: 1, life: 6, mortar: false });
    stepWorld(w, createSyntheticInput(), 1 / 60);
    return hit === true && w.ingots.length === 5 && w.ebullets.length === 0;
  })());
}

console.log('v2: new enemies');
{
  check('lancer anchors, aims, locks, then fires a rail bolt', (() => {
    const w = createWorld(71);
    startRun(w);
    const l = spawnEnemy(w, 'lancer', { x: 700, y: 300 });
    l.anchorX = 700; l.anchorY = 300; // already anchored
    const inp = createSyntheticInput();
    let fired = false;
    for (let i = 0; i < 600; i += 1) {
      stepWorld(w, inp, 1 / 60);
      if (w.ebullets.some((b) => b.rail === true)) { fired = true; break; }
      if (l.hp <= 0) break;
    }
    return fired && l.state === 'reload';
  })());
  check('aegis frontal shots ricochet, rear shots deal double', (() => {
    const w = createWorld(72);
    startRun(w);
    const a = spawnEnemy(w, 'aegis', { x: 700, y: 400 });
    a.angle = Math.atan2(w.player.y - a.y, w.player.x - a.x); // facing the player
    w.player.x = 640; w.player.y = 400;
    w.player.aimX = 700; w.player.aimY = 400;
    const hpBefore = a.hp;
    // Frontal bullet: from the player straight at the shield (stops short
    // of the barge's center so it still counts as a frontal hit).
    w.pbullets.push({ x: 660, y: 400, vx: 900, vy: 0, damage: 25, radius: 4, pierce: 0, bounces: 0, reflected: false, life: 1.6 });
    stepWorld(w, createSyntheticInput(), 1 / 60);
    const blocked = a.hp === hpBefore;
    // Rear bullet: teleport the rig behind the barge and fire at its core.
    w.player.x = 780; w.player.y = 400;
    w.pbullets.push({ x: 740, y: 400, vx: -900, vy: 0, damage: 25, radius: 4, pierce: 0, bounces: 0, reflected: false, life: 1.6 });
    stepWorld(w, createSyntheticInput(), 1 / 60);
    return blocked && a.hp <= hpBefore - 50; // 25 x rearMult 2
  })());
  check('saw-drones spawn as a linked pair and snap-chain on death', (() => {
    const w = createWorld(73);
    startRun(w);
    w.spawnQueue = []; // keep sector-1 spawns from swarming the pilot
    const s1 = spawnEnemy(w, 'sawdrone', { x: 500, y: 300 });
    const s2 = spawnEnemy(w, 'sawdrone', { x: 560, y: 300 });
    const linked = s1.pairId === s2.id && s2.pairId === s1.id && s1.center === s2.center;
    const victim = spawnEnemy(w, 'mite', { x: s1.x + 40, y: s1.y });
    const victimHp = victim.hp;
    // Kill the first saw-drone through the damage path (re-aim every step:
    // the pair orbits its shared center).
    const inp = createSyntheticInput();
    w.player.x = 440; w.player.y = 300;
    inp.mouseDown = true;
    for (let i = 0; i < 600 && s1.hp > 0; i += 1) {
      inp.mouseX = s1.x; inp.mouseY = s1.y;
      stepWorld(w, inp, 1 / 60);
    }
    return linked && s1.hp <= 0 && victim.hp < victimHp && s2.pairId === null;
  })());
  check('sower drops mines and a shot mine detonates on nearby enemies', (() => {
    const w = createWorld(74);
    startRun(w);
    const s = spawnEnemy(w, 'sower', { x: 700, y: 200 });
    s.mineT = 0;
    const inp = createSyntheticInput();
    stepWorld(w, inp, 1 / 60);
    if (w.mines.length !== 1) return false;
    const mine = w.mines[0];
    const victim = spawnEnemy(w, 'mite', { x: mine.x + 50, y: mine.y });
    const victimHp = victim.hp;
    const hooks = { burst: () => {}, floater: () => {}, damageEnemy: (ww, e, d, o) => { e.hp -= d; }, hurtPlayer: () => {}, dropShards: () => {} };
    detonateMine(w, mine, hooks);
    return victim.hp < victimHp;
  })());
}

console.log('v2: HELIOS-PRIME three phases');
{
  check('phase 2 at 66% hp slides the shutters in and clears bullets', (() => {
    const w = createWorld(81);
    startRun(w);
    startSector(w, 14);
    const boss = spawnEnemy(w, 'helios');
    w.ebullets.push({ x: 500, y: 300, vx: 0, vy: 0, radius: 6, damage: 1, life: 6, mortar: false });
    boss.hp = Math.round(boss.maxHp * 0.67);
    const inp = createSyntheticInput();
    stepWorld(w, inp, 1 / 60);
    if (boss.phase !== 1) return false;
    boss.hp = Math.round(boss.maxHp * 0.65);
    stepWorld(w, inp, 1 / 60);
    return boss.phase === 2 && w.shutters.target === 80 && w.ebullets.length === 0;
  })());
  check('phase 3 at 33% hp retracts the shutters and arms the spiral', (() => {
    const w = createWorld(82);
    startRun(w);
    startSector(w, 14);
    const boss = spawnEnemy(w, 'helios');
    boss.phase = 2;
    boss.hp = Math.round(boss.maxHp * 0.32);
    const inp = createSyntheticInput();
    stepWorld(w, inp, 1 / 60);
    return boss.phase === 3 && w.shutters.target === 0;
  })());
  check('breaking a shoulder turret exposes the core for 1.5x damage', (() => {
    const w = createWorld(83);
    startRun(w);
    startSector(w, 14);
    const boss = spawnEnemy(w, 'helios');
    const tur = boss.turrets[0];
    const tx = boss.x + Math.cos(tur.angle + boss.angle * 0.4) * 95;
    const ty = boss.y + Math.sin(tur.angle + boss.angle * 0.4) * 95;
    w.pbullets.push({ x: tx, y: ty, vx: 0, vy: 0, damage: 400, radius: 5, pierce: 0, bounces: 0, reflected: false, life: 1.6 });
    stepWorld(w, createSyntheticInput(), 1 / 60);
    return tur.broken === true && boss.exposedT > 0;
  })());
  check('killing HELIOS-PRIME converts live bullets into score sparks', (() => {
    const w = createWorld(84);
    startRun(w);
    startSector(w, 14);
    const boss = spawnEnemy(w, 'helios');
    boss.hp = 50; // near-dead: the kill path is what this test exercises
    w.ebullets.push({ x: 500, y: 300, vx: 0, vy: 0, radius: 6, damage: 1, life: 6, mortar: false });
    w.ebullets.push({ x: 520, y: 320, vx: 0, vy: 0, radius: 6, damage: 1, life: 6, mortar: false });
    const scoreBefore = w.score;
    const inp = createSyntheticInput();
    w.player.x = 640; w.player.y = 500;
    inp.mouseX = boss.x; inp.mouseY = boss.y; inp.mouseDown = true;
    for (let i = 0; i < 180 && boss.hp > 0; i += 1) stepWorld(w, inp, 1 / 60);
    return boss.hp <= 0 && w.ebullets.length === 0 && w.score > scoreBefore + 25000;
  })());
}

console.log('v2: determinism holds in the Inner Crucible');
{
  const runAt = (seed, sector, seconds) => {
    const w = createWorld(seed);
    startRun(w);
    startSector(w, sector);
    const input = createSyntheticInput();
    for (let i = 0; i < seconds * 60; i += 1) {
      autopilot(w, input);
      if (w.state !== 'play') break;
      stepWorld(w, input, 1 / 60);
    }
    return w;
  };
  const a = runAt(7, 11, 10);
  const b = runAt(7, 11, 10);
  check('sector 11 autopilot: same seed => identical snapshot', snapshot(a) === snapshot(b));
  const c = runAt(7, 13, 10);
  const d = runAt(7, 13, 10);
  check('sector 13 autopilot: same seed => identical snapshot', snapshot(c) === snapshot(d));
  check('sector 11 run actually fought (score > 0, kills > 0)', a.score > 0 && a.kills > 0, `score=${a.score} kills=${a.kills}`);
}

console.log('v2 fix: entity ids live in world state, not a module counter');
{
  const w1 = createWorld(101);
  startRun(w1);
  const a = spawnEnemy(w1, 'mite');
  const b = spawnEnemy(w1, 'riveter');
  const w2 = createWorld(101);
  startRun(w2);
  const c = spawnEnemy(w2, 'mite');
  const d = spawnEnemy(w2, 'riveter');
  check('two fresh worlds with the same seed assign identical entity ids', a.id === c.id && b.id === d.id, `a=${a.id} c=${c.id} b=${b.id} d=${d.id}`);
  check('snapshots carry entity ids', (() => {
    const s = JSON.parse(snapshot(w1));
    return Array.isArray(s.enemies) && s.enemies.length === 2 && s.enemies[0].length === 5 && s.enemies[0][0] === a.id;
  })());
}

console.log('v2 fix: determinism holds in sectors 12 and 14');
{
  const runAt = (seed, sector, seconds) => {
    const w = createWorld(seed);
    startRun(w);
    startSector(w, sector);
    const input = createSyntheticInput();
    for (let i = 0; i < seconds * 60; i += 1) {
      autopilot(w, input);
      if (w.state !== 'play') break;
      stepWorld(w, input, 1 / 60);
    }
    return w;
  };
  const a = runAt(7, 12, 10);
  const b = runAt(7, 12, 10);
  check('sector 12 autopilot: same seed => identical snapshot', snapshot(a) === snapshot(b));
  check('sector 12 run actually fought (coils live, score > 0)', a.coils.length === 2 && a.score > 0, `score=${a.score}`);
  // Sector 14: spawn the boss by hand (one copy, filtered from the queue)
  // so the determinism run always covers all three boss phases.
  const run14 = () => {
    const w = createWorld(7);
    startRun(w);
    startSector(w, 14);
    w.spawnQueue = w.spawnQueue.filter((t) => t !== 'helios');
    spawnEnemy(w, 'helios');
    const input = createSyntheticInput();
    for (let i = 0; i < 600; i += 1) {
      autopilot(w, input);
      if (w.state !== 'play') break;
      stepWorld(w, input, 1 / 60);
    }
    return w;
  };
  const c = run14();
  const d = run14();
  check('sector 14 autopilot: same seed => identical snapshot', snapshot(c) === snapshot(d));
  check('sector 14 run met the boss', c.boss !== null && c.boss.type === 'helios', `boss=${c.boss?.type}`);
}

console.log('v2 fix: saw-drone pair shares one orbit center at single speed');
{
  const w = createWorld(111);
  startRun(w);
  w.spawnQueue = [];
  const s1 = spawnEnemy(w, 'sawdrone', { x: 500, y: 300 });
  const s2 = spawnEnemy(w, 'sawdrone', { x: 560, y: 300 });
  const linked = s1.pairId === s2.id && s2.pairId === s1.id && s1.center === s2.center;
  const cx0 = s1.center.x;
  const cy0 = s1.center.y;
  const input = createSyntheticInput();
  for (let i = 0; i < 60; i += 1) stepWorld(w, input, 1 / 60);
  const moved = Math.hypot(s1.center.x - cx0, s1.center.y - cy0);
  check('saw-drone pair is linked on one shared center', linked);
  check('shared center moves at single speed (~150px/s), not double', moved > 140 && moved < 160, `moved=${moved.toFixed(1)}`);
  check('both drones still orbit the same center after 1s', s1.center === s2.center);
}

console.log('v2 fix: chain explosions cannot recurse or double-detonate');
{
  // A mine detonated twice: the dead flag makes the second call a no-op.
  const w = createWorld(112);
  startRun(w);
  const mine = { x: 500, y: 300, armT: 0, life: 5, dead: false };
  w.mines.push(mine);
  const victim = spawnEnemy(w, 'mite', { x: mine.x + 50, y: mine.y });
  let hits = 0;
  const hooks = { burst: () => {}, floater: () => {}, damageEnemy: (_w, e, dmg) => { hits += 1; e.hp -= dmg; }, hurtPlayer: () => {}, dropShards: () => {} };
  detonateMine(w, mine, hooks);
  detonateMine(w, mine, hooks);
  check('a dead mine never detonates twice', hits === 1 && mine.dead === true, `hits=${hits}`);
  check('the chained mite took the mine blast once', victim.hp < victim.maxHp, `miteHp=${victim.hp}`);
  // Four saw-drones clustered tight: one point-blank shot starts a chain
  // that kills the cluster and stops (each enemy dies exactly once).
  const w2 = createWorld(113);
  startRun(w2);
  w2.spawnQueue = [];
  const drones = [
    spawnEnemy(w2, 'sawdrone', { x: 500, y: 300 }),
    spawnEnemy(w2, 'sawdrone', { x: 501, y: 300 }),
    spawnEnemy(w2, 'sawdrone', { x: 502, y: 300 }),
    spawnEnemy(w2, 'sawdrone', { x: 503, y: 300 }),
  ];
  // Stack all four on one orbit point so the chain radius covers them all
  // (a spawned saw-drone sits 90px from its orbit center, not at its spawn point).
  for (const dr of drones) { dr.center = drones[0].center; dr.angle = 0; }
  w2.pbullets.push({ x: drones[0].center.x + 90, y: drones[0].center.y, vx: 0, vy: 0, damage: 9999, radius: 5, pierce: 0, bounces: 0, reflected: false, life: 1.6 });
  stepWorld(w2, createSyntheticInput(), 1 / 60);
  const dead = drones.filter((dr) => dr.hp <= 0).length;
  check('a saw chain kills the clustered drones without hanging', dead === 4, `dead=${dead}`);
  check('each chained death counts exactly once', w2.kills === 4, `kills=${w2.kills}`);
}

console.log('v2 fix: zero-distance guards never produce NaN');
{
  // Induction coil with a bullet and a shard parked exactly on the arena center.
  const w = createWorld(114);
  startRun(w);
  startSector(w, 12);
  const coil = w.coils[0];
  coil.t = 7.5; // active phase
  w.ebullets.push({ x: 640, y: 356, vx: 100, vy: 0, radius: 6, damage: 1, life: 6, mortar: false });
  w.drops.push({ kind: 'shard', x: 640, y: 356, vx: 0, vy: 0, value: 1, life: 12 });
  const hooks = { burst: () => {}, floater: () => {}, damageEnemy: () => {}, hurtPlayer: () => {}, dropShards: () => {} };
  updateCrucible(w, 1 / 60, hooks);
  const bullet = w.ebullets[0];
  check('coil pull at zero distance stays finite', Number.isFinite(bullet.vx) && Number.isFinite(bullet.vy), `vx=${bullet.vx} vy=${bullet.vy}`);
  check('coil shard pull at zero distance stays finite', Number.isFinite(w.drops[0].x) && Number.isFinite(w.drops[0].y));
  // Phase-3 gravity pulse with the player exactly on the boss.
  const w2 = createWorld(115);
  startRun(w2);
  startSector(w2, 14);
  const boss = spawnEnemy(w2, 'helios');
  boss.phase = 3;
  boss.pullT = 0;
  w2.player.x = boss.x;
  w2.player.y = boss.y;
  w2.spawnQueue = [];
  stepWorld(w2, createSyntheticInput(), 1 / 60);
  check('gravity pulse at zero distance stays finite', Number.isFinite(w2.player.vx) && Number.isFinite(w2.player.vy), `vx=${w2.player.vx} vy=${w2.player.vy}`);
  // Zero-length tether segment (point on the segment).
  check('zero-length segment distance is 0, not NaN', distToSegment(10, 10, 10, 10, 10, 10) === 0);
}

console.log('v2 fix: aegis shield cannot be tunneled and wraps atan2');
{
  // A fast lance (1400 px/s) fired point-blank at the frontal shield.
  const w = createWorld(116);
  startRun(w);
  w.spawnQueue = [];
  const a = spawnEnemy(w, 'aegis', { x: 700, y: 400 });
  a.angle = Math.PI; // facing the player on the left
  w.player.x = 640; w.player.y = 400;
  w.player.invuln = 9999;
  const hpBefore = a.hp;
  w.pbullets.push({ x: 660, y: 400, vx: 1400, vy: 0, damage: 150, radius: 5, pierce: 0, bounces: 0, reflected: false, life: 1.6 });
  stepWorld(w, createSyntheticInput(), 1 / 60);
  check('a fast lance cannot tunnel through the frontal shield', a.hp === hpBefore && w.pbullets.length === 0, `hp=${a.hp} bullets=${w.pbullets.length}`);
  // atan2 wrap: the barge faces +PI (left) while the shot comes from -PI.
  const w2 = createWorld(117);
  startRun(w2);
  w2.spawnQueue = [];
  const a2 = spawnEnemy(w2, 'aegis', { x: 700, y: 400 });
  a2.angle = Math.PI;
  w2.player.x = 640; w2.player.y = 400;
  w2.player.invuln = 9999;
  const hp2 = a2.hp;
  w2.pbullets.push({ x: 655, y: 398, vx: 900, vy: 0, damage: 25, radius: 4, pierce: 0, bounces: 0, reflected: false, life: 1.6 });
  stepWorld(w2, createSyntheticInput(), 1 / 60);
  check('a shot across the atan2 wrap still counts as frontal', a2.hp === hp2, `hp=${a2.hp} before=${hp2}`);
}

console.log('v2 fix: boss death shuts down phase hazards');
{
  const w = createWorld(118);
  startRun(w);
  startSector(w, 14);
  w.spawnQueue = [];
  const boss = spawnEnemy(w, 'helios');
  boss.phase = 2;
  boss.hp = 4000; // frac 0.77: stays phase 2 on the first tick
  boss.laserCycle = 1.2; // lasers live
  const mite = spawnEnemy(w, 'mite', { x: 200, y: 200 });
  w.player.x = 640; w.player.y = 500;
  w.player.invuln = 9999;
  // Shutters slammed in (as the phase-2 transition would set them).
  w.shutters.target = 80; w.shutters.left = 80; w.shutters.right = 80;
  stepWorld(w, createSyntheticInput(), 1 / 60);
  check('phase 2 had live lasers before the kill', w.lasers.length === 2, `lasers=${w.lasers.length}`);
  // Shoot the boss down (it transitions to phase 3 on the way).
  boss.hp = 50;
  const input = createSyntheticInput();
  input.mouseDown = true;
  for (let i = 0; i < 300 && boss.hp > 0; i += 1) {
    input.mouseX = boss.x; input.mouseY = boss.y;
    stepWorld(w, input, 1 / 60);
  }
  check('the boss is dead', boss.hp <= 0 && w.boss === null, `hp=${boss.hp}`);
  check('killing HELIOS-PRIME clears the lasers', w.lasers.length === 0);
  check('killing HELIOS-PRIME opens the shutters', w.shutters.target === 0);
  check('killing HELIOS-PRIME converts live bullets to score', w.ebullets.length === 0);
  check('the surviving mite was not counted as a kill', w.kills >= 1 && mite.hp > 0, `kills=${w.kills} miteHp=${mite.hp}`);
  const armorAfterKill = w.armor;
  for (let i = 0; i < 120; i += 1) stepWorld(w, createSyntheticInput(), 1 / 60);
  check('no lasers return after the boss dies', w.lasers.length === 0);
  check('the shutters ease fully open after the boss dies', w.shutters.left === 0 && w.shutters.right === 0);
  check('the player takes no hazard damage after the boss dies', w.armor === armorAfterKill, `armor=${w.armor} before=${armorAfterKill}`);
}

console.log('v2 fix: flare vents telegraph a full 1.2s before blasting');
{
  const w = createWorld(119);
  startRun(w);
  startSector(w, 13);
  w.time = 0;
  check('vent pair 0 telegraphs at t=0', ventPhase(w, w.vents[0]) === 'telegraph');
  w.time = 1.19;
  check('vent pair 0 still telegraphs at t=1.19', ventPhase(w, w.vents[0]) === 'telegraph');
  w.time = 1.2;
  check('vent pair 0 blasts at t=1.2', ventPhase(w, w.vents[0]) === 'blast');
  check('vent pair 1 is idle while pair 0 blasts', ventPhase(w, w.vents[1]) === 'idle');
}

console.log('v2 fix: RANK rescale rewards deep runs only');
{
  check('S+ needs 750k now', rankFor(750000) === 'S+' && rankFor(749999) === 'S');
  check('a Sector 7 wipe (~484k) is S, not S+', rankFor(483840) === 'S');
  check('the old debrief score (148,600) is only B now', rankFor(148600) === 'B');
  check('the new debrief score (812,400) is S+', rankFor(812400) === 'S+');
  check('rank boundaries step cleanly', rankFor(0) === 'D' && rankFor(29999) === 'D' && rankFor(30000) === 'C'
    && rankFor(89999) === 'C' && rankFor(90000) === 'B' && rankFor(179999) === 'B'
    && rankFor(180000) === 'A' && rankFor(359999) === 'A' && rankFor(360000) === 'S');
}

console.log('v2 fix: all 15 Forge nodes at once stay finite');
{
  const w = createWorld(121);
  startRun(w);
  w.upgrades = {};
  for (const n of FORGE_NODES) w.upgrades[n.id] = n.cost.length;
  w.stats = derivedStats(w);
  const st = w.stats;
  const finiteStats = Object.entries(st).every(([, v]) => typeof v !== 'number' || Number.isFinite(v));
  check('every derived stat is finite with all 15 nodes maxed', finiteStats, JSON.stringify(st));
  // Fire, dash, parry, graze, and tick with the full loadout.
  const p = w.player;
  const input = createSyntheticInput();
  input.mouseX = 900; input.mouseY = 400; input.mouseDown = true;
  input.pressed.add(' ');
  w.ebullets.push({ x: p.x + 40, y: p.y, vx: -100, vy: 0, radius: 6, damage: 1, life: 6, mortar: false, grazed: false });
  const m = spawnEnemy(w, 'mite', { x: 800, y: 400 });
  for (let i = 0; i < 300; i += 1) stepWorld(w, input, 1 / 60);
  const bulletsFinite = w.pbullets.every((b) => Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy));
  check('player position, bullets and score stay finite with all 15 nodes', Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(w.score) && bulletsFinite);
  check('the full loadout still fires and the mite takes damage', w.shotsFired > 0 && m.hp < m.maxHp, `shots=${w.shotsFired} miteHp=${m.hp}`);
}

console.log('v2 fix: Forge economy reaches a capstone by Sector 14');
{
  // Focused buyer: only the salvage chain, deepest node first, re-rolls
  // while the next chain node stays affordable afterwards; god-mode armor
  // refills so the run measures income, not pilot survival.
  const CHAIN = ['plating', 'magnet', 'refinery', 'siphon'];
  const world = createWorld(7);
  startRun(world);
  const input = createSyntheticInput();
  let steps = 0;
  const nextChainCost = () => {
    for (const id of CHAIN) {
      const node = FORGE_NODES.find((n) => n.id === id);
      const rank = world.upgrades[id] || 0;
      if (rank < node.cost.length) return node.cost[rank];
    }
    return Infinity;
  };
  while (world.state !== 'over' && steps < 60 * 60 * 30) {
    if (world.state === 'upgrade') {
      for (let reroll = 0; reroll < 3; reroll += 1) {
        let bought = true;
        while (bought) {
          bought = false;
          const offered = world.offer.filter((u) => CHAIN.includes(u.id)
            && (world.upgrades[u.id] || 0) < u.cost.length
            && world.shards >= u.cost[world.upgrades[u.id] || 0]);
          offered.sort((a, b) => CHAIN.indexOf(b.id) - CHAIN.indexOf(a.id));
          if (offered.length > 0 && buyUpgrade(world, world.offer.indexOf(offered[0]))) bought = true;
        }
        if (world.shards - 40 < nextChainCost()) break;
        const offeredNow = world.offer.some((u) => CHAIN.includes(u.id)
          && (world.upgrades[u.id] || 0) < u.cost.length
          && world.shards >= u.cost[world.upgrades[u.id] || 0]);
        if (offeredNow) break;
        world.shards -= 40;
        const available = FORGE_NODES.filter((u) => (world.upgrades[u.id] || 0) < u.cost.length
          && (!u.parent || (world.upgrades[u.parent] || 0) >= 1));
        const pool = [...available];
        const out = [];
        while (out.length < 3 && pool.length > 0) {
          const i = Math.floor(world.rng() * pool.length);
          out.push(pool.splice(i, 1)[0]);
        }
        world.offer = out;
      }
      world.armor = world.stats.maxArmor;
      const inp2 = createSyntheticInput();
      inp2.pressed.add(' ');
      stepWorld(world, inp2, 1 / 60);
      steps += 1;
      continue;
    }
    autopilot(world, input);
    stepWorld(world, input, 1 / 60);
    steps += 1;
  }
  check('a focused run wins Sector 14', world.victory === true, `state=${world.state} sector=${world.sector}`);
  check('a focused run owns a capstone by Sector 14', (world.upgrades.siphon || 0) >= 1
    || (world.upgrades.railbarrage || 0) >= 1 || (world.upgrades.coronaring || 0) >= 1,
    `upgrades=${JSON.stringify(world.upgrades)}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
