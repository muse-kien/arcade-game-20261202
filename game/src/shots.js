// Deterministic screenshot scenes. Every scene plays the real rules
// forward from a fresh world (or stages real entities through the same
// spawn/damage code), steered by the same autopilot a player would face,
// so each frame is what the game really looks like — and the same seed
// always gives the same frame.

import { DECK } from './config.js';
import { createSyntheticInput } from './input.js';
import { clamp, range } from './random.js';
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
    world.sector = 5;
    world.score = 84750;
    world.mult = 9.5;
    world.multTimer = 4.2;
    world.heat = 100;
    world.shards = 480;
    world.armor = 5;
    world.combo = 31;
    world.peakCombo = 42;
    world.kills = 87;
    world.parries = 18;
    world.upgrades = { twinbore: 2, capacitor: 2, shears: 3, turret: 1, magnet: 2, plating: 1 };
    world.stats = derivedStats(world);
    const boss = spawnEnemy(world, 'warden', { x: 780, y: 340 });
    boss.vents[0].broken = true;
    boss.vents[0].hp = 0;
    boss.ventBroken = 1;
    boss.hp = 1240;
    seedEnemies(world, [
      ['mite', 470, 360, true], ['mite', 520, 430, true], ['mite', 400, 470, true],
      ['mite', 560, 380, true], ['hulk', 610, 460, true], ['riveter', 900, 220, false],
      ['wasp', 980, 430, false], ['mite', 700, 240, false],
    ]);
    addTether(world, 420, 410, 560, 330);
    addTether(world, 560, 330, 620, 480);
    addTether(world, 620, 480, 420, 410);
    // Reflected cyan-core projectiles streaking back at the boss.
    for (const [x, y, ang] of [[520, 380, -0.35], [560, 420, -0.15], [500, 430, -0.5]]) {
      world.pbullets.push({ x, y, vx: Math.cos(ang) * 900, vy: Math.sin(ang) * 900, damage: 62.5, radius: 5, pierce: 1, bounces: 0, reflected: true, life: 2 });
    }
    // Boss radial volley, frozen mid-flight.
    for (let i = 0; i < 12; i += 1) {
      const a = (i * Math.PI * 2) / 12 + 0.3;
      world.ebullets.push({ x: 780 + Math.cos(a) * 110, y: 340 + Math.sin(a) * 110, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, radius: 6, damage: 1, life: 6, mortar: false });
    }
    placeShards(world, 420, 410, 18);
    addFloater(world, 520, 300, 'GRID LOCK +1,600!', '#2CE6FF');
    addFloater(world, 470, 350, 'PARRY x2.5!', '#FFD84D');
    for (let i = 0; i < 26; i += 1) {
      const a = world.rng() * Math.PI * 2;
      world.particles.push({ x: 700 + Math.cos(a) * range(world.rng, 10, 90), y: 340 + Math.sin(a) * range(world.rng, 10, 90), vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.6, maxLife: 0.7, size: range(world.rng, 3, 8), color: i % 2 ? '#FF9E1B' : '#FFD84D', shape: 'tri' });
    }
    world.scorch.push({ x: 520, y: 420, r: 60, life: 7, maxLife: 8 });
    world.scorch.push({ x: 760, y: 380, r: 80, life: 6, maxLife: 8 });
    return { screen: SCREEN_PLAY, best: 84750 };
  }

  if (demo === 'chaos') {
    world.sector = 8;
    world.score = 62300;
    world.mult = 8.0;
    world.multTimer = 3.8;
    world.heat = 100;
    world.shards = 310;
    world.combo = 27;
    world.peakCombo = 35;
    world.kills = 64;
    world.upgrades = { twinbore: 2, capacitor: 3, shears: 2, primer: 2, turbine: 1 };
    world.stats = derivedStats(world);
    seedEnemies(world, [
      ['kiln', 700, 300, true], ['kiln', 900, 420, true], ['weaver', 820, 240, true],
      ['pylon', 980, 300, true], ['pylon', 620, 520, false], ['wasp', 760, 480, true],
      ['weaver', 560, 280, false], ['mite', 680, 380, true], ['mite', 840, 360, true],
    ]);
    addTether(world, 420, 410, 700, 300);
    addTether(world, 700, 300, 900, 420);
    addTether(world, 900, 420, 760, 520);
    addTether(world, 760, 520, 420, 410);
    addTether(world, 560, 280, 820, 240);
    for (let i = 0; i < 40; i += 1) {
      const cx = [700, 900, 820][i % 3];
      const cy = [300, 420, 240][i % 3];
      const a = world.rng() * Math.PI * 2;
      world.particles.push({ x: cx + Math.cos(a) * range(world.rng, 5, 60), y: cy + Math.sin(a) * range(world.rng, 5, 60), vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, life: 0.6, maxLife: 0.7, size: range(world.rng, 3, 9), color: ['#E8FCFF', '#2CE6FF', '#FF9E1B'][i % 3], shape: 'tri' });
    }
    addFloater(world, 640, 240, 'CHAIN x8 // +12,400!', '#FFD84D');
    addFloater(world, 700, 300, 'MELTDOWN!', '#E8FCFF');
    placeShards(world, 640, 360, 12);
    return { screen: SCREEN_PLAY, best: 62300 };
  }

  if (demo === 'upgrades') {
    world.sector = 6;
    world.score = 41200;
    world.mult = 3.5;
    world.shards = 480;
    world.armor = 4;
    world.kills = 52;
    world.state = 'upgrade';
    world.upgrades = { twinbore: 1, capacitor: 1, magnet: 1, thrusters: 1 };
    world.stats = derivedStats(world);
    world.offer = [
      { id: 'twinbore', name: 'TUNGSTEN TWIN-BORE', desc: '+1 parallel rivet stream per rank', cost: [120, 240, 420], icon: 'twin' },
      { id: 'shears', name: 'MIRROR-EDGE SHEARS', desc: 'Parry radius +28px, reflected bolts split 3-way', cost: [130, 260, 400], icon: 'shear' },
      { id: 'turret', name: 'AUTO-TURRET PYLON', desc: 'Orbiting welder satellite fires spark bolts', cost: [200, 380, 600], icon: 'tur' },
    ];
    seedEnemies(world, []);
    return { screen: SCREEN_PLAY, best: 41200 };
  }

  // debrief: a completed S-rank run ticket.
  world.sector = 10;
  world.score = 96400;
  world.mult = 11.5;
  world.shards = 1240;
  world.armor = 3;
  world.kills = 214;
  world.parries = 25;
  world.overcookedKills = 61;
  world.triangles = 9;
  world.meltdowns = 5;
  world.ventsBroken = 8;
  world.peakCombo = 58;
  world.combo = 58;
  world.runTime = 742;
  world.upgrades = { twinbore: 3, capacitor: 2, shears: 3, primer: 2, thrusters: 2, plating: 1, turbine: 1, magnet: 2 };
  world.stats = derivedStats(world);
  world.victory = true;
  world.grade = 'S';
  world.state = 'over';
  return { screen: SCREEN_OVER, best: 96400 };
}
