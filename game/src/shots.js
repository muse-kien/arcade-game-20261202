// Deterministic screenshot scenes. Every scene plays the real rules
// forward from a fresh world (or stages real entities through the same
// spawn/damage code), steered by the same autopilot a player would face,
// so each frame is what the game really looks like — and the same seed
// always gives the same frame.

import { DECK, FORGE_NODES } from './config.js';
import { createSyntheticInput } from './input.js';
import { clamp, range } from './random.js';
import { initCrucible } from './crucible.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import {
  autopilot, derivedStats, spawnEnemy, startRun, stepWorld,
} from './world.js';

const STEP = 1 / 60;
const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** Reckless autopilot for the end scene: charges the nearest enemy, never dashes. */
function reckless(world, input) {
  const p = world.player;
  let target = null;
  let bestD = Infinity;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d2 = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d2 < bestD) { bestD = d2; target = e; }
  }
  if (target) {
    const d = Math.sqrt(bestD) || 1;
    input.ax = (target.x - p.x) / d;
    input.ay = (target.y - p.y) / d;
    input.mouseX = target.x;
    input.mouseY = target.y;
    input.mouseDown = true;
  }
  return input;
}

/**
 * Set `world` to the named shot scene and return the screen to draw.
 * start: 5s of attract-mode play behind the title card.
 * play: a dense mid-run Sector 04 firefight, 26s in.
 * end: a reckless run played until the rig shatters.
 */
export function stageShot(name, world) {
  const input = createSyntheticInput();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      autopilot(world, input);
      stepWorld(world, input, STEP);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  startRun(world);
  if (name === 'play') {
    // Jump straight into a busy Sector 04 so the frame is dense.
    world.sector = 4;
    world.spawnQueue = [];
    for (const type of ['mite', 'mite', 'mite', 'mite', 'mite', 'wasp', 'wasp', 'riveter', 'riveter', 'hulk', 'mite', 'mite', 'wasp']) {
      spawnEnemy(world, type);
    }
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      autopilot(world, input);
      if (world.state !== 'play') break;
      stepWorld(world, input, STEP);
    }
    return { screen: world.state === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: world.score };
  }
  // end: reckless pilot, no dashing, until game over (capped).
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    reckless(world, input);
    stepWorld(world, input, STEP);
    if (world.state === 'over') break;
  }
  return { screen: SCREEN_OVER, best: world.score };
}

function placeShards(world, cx, cy, n) {
  for (let i = 0; i < n; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const r = range(world.rng, 30, 260);
    world.drops.push({
      kind: 'shard',
      x: clamp(cx + Math.cos(a) * r, DECK.x + 10, DECK.x + DECK.width - 10),
      y: clamp(cy + Math.sin(a) * r, DECK.y + 10, DECK.y + DECK.height - 10),
      vx: 0, vy: 0, value: 1, life: 12,
    });
  }
}

function addTether(world, x1, y1, x2, y2) {
  world.tethers.push({ x1, y1, x2, y2, life: 2.8, maxLife: 3.5 });
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

function seedEnemies(world, placements) {
  for (const [type, x, y, overcooked] of placements) {
    const e = spawnEnemy(world, type, { x, y });
    if (overcooked) { e.overcooked = true; e.overcookT = 3; }
    if (type === 'hulk') e.stateT = 0.4;
  }
}

/**
 * Staged demo frames (?demo=cover|chaos|upgrades|debrief). Built from the
 * same entities, renderer and HUD as live play — frozen at the peak frame
 * the design spec storyboards, with the telemetry the spec calls for.
 */
export function stageDemo(name, world) {
  const demo = name === 'chaos' ? 'chaos' : name === 'upgrades' ? 'upgrades' : name === 'debrief' ? 'debrief' : 'cover';
  startRun(world);
  world.state = 'play';
  world.spawnQueue = []; // staged frames show only the placed entities
  world.player.x = 420;
  world.player.y = 410;

  if (demo === 'cover') {
    // Hero cover: Sector 14, HELIOS-PRIME Phase 2 (Corona Breach).
    world.sector = 14;
    initCrucible(world, 14);
    world.shutters.left = 80;
    world.shutters.right = 80;
    world.shutters.target = 80;
    world.score = 412000;
    world.mult = 6.0;
    world.multTimer = 3.6;
    world.heat = 82;
    world.shards = 480;
    world.armor = 5;
    world.combo = 27;
    world.peakCombo = 35;
    world.kills = 87;
    world.parries = 18;
    world.grazes = 31;
    world.player.x = 560;
    world.player.y = 540;
    world.player.aimX = 640;
    world.player.aimY = 210;
    world.upgrades = { twinbore: 2, piercing: 1, thrusters: 2, phasedash: 1, magnet: 2, plating: 1, stabilizer: 1 };
    world.stats = derivedStats(world);
    const boss = spawnEnemy(world, 'helios', { x: 640, y: 210 });
    boss.hp = Math.round(boss.maxHp * 0.4);
    boss.phase = 2;
    boss.laserAngle = 0.6;
    boss.laserCycle = 1.2;
    boss.turrets[0].broken = true;
    boss.turrets[0].hp = 0;
    // Two sweeping laser beams, live.
    for (const off of [0, Math.PI]) {
      const a = boss.laserAngle + off;
      world.lasers.push({
        x1: boss.x, y1: boss.y,
        x2: boss.x + Math.cos(a) * 700, y2: boss.y + Math.sin(a) * 700,
        life: 0.1, maxLife: 0.1, telegraph: false,
      });
    }
    // Tethered Saw-Drone pair on the left flank.
    const saw1 = spawnEnemy(world, 'sawdrone', { x: 300, y: 340 });
    const saw2 = spawnEnemy(world, 'sawdrone', { x: 380, y: 420 });
    saw1.center = { x: 340, y: 380, vx: 60, vy: 40 };
    saw2.center = saw1.center;
    saw1.angle = 0.4;
    saw2.angle = 0.4 + Math.PI;
    // Cinder Lancer locking from the top-right.
    const lancer = spawnEnemy(world, 'lancer', { x: 1050, y: 180 });
    lancer.state = 'lock';
    lancer.stateT = 0.2;
    lancer.lockX = (world.player.x - lancer.x) / 640;
    lancer.lockY = (world.player.y - lancer.y) / 640;
    seedEnemies(world, [
      ['mite', 470, 360, true], ['mite', 520, 430, true], ['mite', 700, 300, false],
      ['wasp', 980, 430, false], ['riveter', 900, 220, false],
    ]);
    // Twin piercing rail bolts into the boss core.
    for (const [x, y, ang] of [[600, 480, -1.25], [620, 500, -1.2]]) {
      world.pbullets.push({ x, y, vx: Math.cos(ang) * 900, vy: Math.sin(ang) * 900, damage: 62.5, radius: 5, pierce: 1, bounces: 0, reflected: true, life: 2 });
    }
    // Crescent of enemy projectiles curving around the player.
    for (let i = 0; i < 10; i += 1) {
      const a = -0.4 + (i * Math.PI) / 9;
      world.ebullets.push({ x: 640 + Math.cos(a) * 220, y: 380 + Math.sin(a) * 160, vx: Math.cos(a + 1.2) * 360, vy: Math.sin(a + 1.2) * 360, radius: 6, damage: 1, life: 6, mortar: false, grazed: false });
    }
    placeShards(world, 560, 540, 14);
    addFloater(world, 640, 300, '+1,200', '#FFD84D');
    addFloater(world, 600, 500, '+50 GRAZE', '#38D9F5');
    addFloater(world, 700, 260, 'SOLAR FLARE!', '#FFD84D');
    for (let i = 0; i < 26; i += 1) {
      const a = world.rng() * Math.PI * 2;
      world.particles.push({ x: 640 + Math.cos(a) * range(world.rng, 10, 110), y: 210 + Math.sin(a) * range(world.rng, 10, 110), vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.6, maxLife: 0.7, size: range(world.rng, 3, 8), color: i % 2 ? '#F5A623' : '#FFD84D', shape: 'tri' });
    }
    world.scorch.push({ x: 560, y: 520, r: 60, life: 7, maxLife: 8 });
    world.scorch.push({ x: 700, y: 300, r: 80, life: 6, maxLife: 8 });
    return { screen: SCREEN_PLAY, best: 412000 };
  }

  if (demo === 'chaos') {
    // Sector 13 showcase: flare column blazing, Aegis + Sower mine chain.
    world.sector = 13;
    initCrucible(world, 13);
    world.time = 1.5; // vent pair 0 is mid-blast at this clock
    world.score = 385000;
    world.mult = 8.0;
    world.multTimer = 3.8;
    world.heat = 100;
    world.shards = 310;
    world.combo = 24;
    world.peakCombo = 31;
    world.kills = 64;
    world.player.x = 700;
    world.player.y = 480;
    world.player.aimX = 850;
    world.player.aimY = 380;
    world.upgrades = { twinbore: 2, piercing: 1, thrusters: 2, phasedash: 1, dashnova: 1, plating: 1, magnet: 1 };
    world.stats = derivedStats(world);
    const aegis = spawnEnemy(world, 'aegis', { x: 850, y: 380 });
    aegis.angle = Math.atan2(world.player.y - aegis.y, world.player.x - aegis.x);
    spawnEnemy(world, 'sower', { x: 400, y: 200 });
    seedEnemies(world, [
      ['lancer', 980, 240, false], ['kiln', 620, 300, true], ['mortar', 900, 480, false],
      ['mite', 680, 380, true], ['mite', 840, 360, true], ['wasp', 760, 520, true],
    ]);
    // An armed mine mid-chain, ring drawn.
    world.mines.push({ x: 700, y: 330, armT: 0, life: 5, dead: false });
    world.mines.push({ x: 560, y: 300, armT: 0.4, life: 5.5, dead: false });
    addTether(world, 700, 480, 850, 380);
    for (let i = 0; i < 30; i += 1) {
      const a = world.rng() * Math.PI * 2;
      world.particles.push({ x: 700 + Math.cos(a) * range(world.rng, 5, 70), y: 330 + Math.sin(a) * range(world.rng, 5, 70), vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, life: 0.6, maxLife: 0.7, size: range(world.rng, 3, 9), color: ['#E8FCFF', '#FF9E1B', '#FFD84D'][i % 3], shape: 'tri' });
    }
    addFloater(world, 700, 300, 'MINE CHAIN! +2,400', '#FF9E1B');
    addFloater(world, 640, 240, 'x8.0 OVERDRIVE', '#FFD84D');
    placeShards(world, 700, 480, 12);
    return { screen: SCREEN_PLAY, best: 385000 };
  }

  if (demo === 'upgrades') {
    // Forge Matrix tree after Sector 12: 7 nodes lit across 3 branches.
    world.sector = 12;
    world.score = 268000;
    world.mult = 3.5;
    world.shards = 480;
    world.armor = 4;
    world.kills = 52;
    world.state = 'upgrade';
    world.upgrades = { twinbore: 2, piercing: 1, thrusters: 2, phasedash: 1, plating: 2, magnet: 1, stabilizer: 1 };
    world.stats = derivedStats(world);
    const byId = (id) => FORGE_NODES.find((n) => n.id === id);
    world.offer = [byId('heavybore'), byId('dashnova'), byId('refinery')];
    seedEnemies(world, []);
    return { screen: SCREEN_PLAY, best: 268000 };
  }

  // debrief: a completed S+ run — HELIOS-PRIME broken in Sector 14.
  // Score sits above the rescaled S+ cutoff (750k) so the frame still
  // shows the top rank under the new ladder.
  world.sector = 14;
  world.score = 812400;
  world.mult = 8.0;
  world.shards = 1240;
  world.armor = 3;
  world.kills = 214;
  world.parries = 25;
  world.grazes = 31;
  world.overcookedKills = 61;
  world.triangles = 9;
  world.meltdowns = 5;
  world.ventsBroken = 8;
  world.peakCombo = 58;
  world.combo = 58;
  world.runTime = 742;
  world.upgrades = {
    twinbore: 3, piercing: 2, heavybore: 2, railbarrage: 1,
    thrusters: 3, phasedash: 2, dashnova: 2, overheat: 2, coronaring: 1,
    plating: 3, magnet: 2, stabilizer: 2, refinery: 2, siphon: 1,
  };
  world.stats = derivedStats(world);
  world.victory = true;
  world.grade = 'S+';
  world.state = 'over';
  return { screen: SCREEN_OVER, best: 812400 };
}
