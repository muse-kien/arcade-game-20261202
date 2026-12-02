// KILN-9: HELIOS BREAKER — logic tests (Node, no browser needed).
// Run: node test.mjs
// Verifies seeded determinism, scoring, collisions, dash-parry, tethers,
// meltdown, upgrades and the no-wall-clock / no-Math.random rules.

import { readFileSync, readdirSync } from 'node:fs';
import { ENEMIES, FORGE_NODES, SECTORS } from './game/src/config.js';
import { coilPhase, detonateMine, hitIngot, ventPhase } from './game/src/crucible.js';
import { createRandom } from './game/src/random.js';
import { createSyntheticInput } from './game/src/input.js';
import {
  autopilot, buyUpgrade, createWorld, derivedStats, halveTierMult, nextTierMult,
  prevTierMult, snapshot, spawnEnemy, startRun, startSector, stepWorld, streakLabel,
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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
