// KILN-9: HELIOS BREAKER — the simulation. Pure logic: no DOM, no wall
// clock, no Math.random. Every random draw comes from the world's seeded
// PRNG, so the same seed + the same inputs always produce the same run.
// The renderer and the browser shell only read this state and draw it.

import { DECK, ENEMIES, MULT, PLAYER_BASE, RANKS, SECTORS, STEP, UPGRADES } from './config.js';
import { chance, clamp, createRandom, dist2, distToSegment, int, pick, pointInTriangle, range } from './random.js';

export const EVENT = {
  SHOOT: 'shoot', HIT: 'hit', KILL: 'kill', PARRY: 'parry', DASH: 'dash',
  HURT: 'hurt', SHARD: 'shard', PICKUP: 'pickup', MELTDOWN: 'meltdown',
  GRIDLOCK: 'gridlock', SECTOR: 'sector', BOSS: 'boss', OVER: 'over',
  CLICK: 'click', BUY: 'buy',
};

let nextId = 1;

export function derivedStats(world) {
  const t = (id) => world.upgrades[id] || 0;
  return {
    speed: PLAYER_BASE.speed * (1 + 0.12 * t('thrusters')),
    fireInterval: PLAYER_BASE.fireInterval / (world.player.rapidT > 0 ? 1.6 : 1),
    streams: PLAYER_BASE.streams + t('twinbore'),
    bulletDamage: PLAYER_BASE.bulletDamage,
    maxArmor: PLAYER_BASE.maxArmor + t('plating'),
    dashCooldown: Math.max(0.6, PLAYER_BASE.dashCooldown - 0.25 * t('thrusters')),
    tetherMax: PLAYER_BASE.tetherMax + t('capacitor'),
    tetherLife: PLAYER_BASE.tetherLife + 1.2 * t('capacitor'),
    parryRadius: 68 + 28 * t('shears'),
    primerDmg: [0, 70, 120, 180][t('primer')],
    primerRadius: [0, 110, 145, 180][t('primer')],
    heatGain: 1 + 0.25 * t('turbine'),
    meltdownRadius: 260 + 60 * t('turbine'),
    ricochet: t('rifling'),
    magnetRadius: PLAYER_BASE.magnetRadius + 80 * t('magnet'),
    shardValue: 1 + 0.15 * t('magnet'),
    turrets: t('turret'),
    splitReflect: t('shears') >= 1,
  };
}

export function createWorld(seed) {
  const world = {
    seed: seed | 0,
    rng: createRandom(seed),
    time: 0,
    state: 'title', // title | play | upgrade | over
    victory: false,
    score: 0,
    best: 0,
    shards: 0,
    heat: 0,
    mult: 1,
    multTimer: 0,
    combo: 0,
    peakCombo: 0,
    kills: 0,
    parries: 0,
    overcookedKills: 0,
    triangles: 0,
    meltdowns: 0,
    ventsBroken: 0,
    shotsFired: 0,
    shotsHit: 0,
    sector: 1,
    sectorKills: 0,
    sectorDamageTaken: 0,
    armor: PLAYER_BASE.maxArmor,
    player: null,
    stats: null,
    upgrades: {},
    enemies: [],
    pbullets: [],
    ebullets: [],
    drops: [],
    tethers: [],
    hazards: [],
    mortars: [],
    particles: [],
    floaters: [],
    scorch: [],
    dashPoints: [],
    spawnQueue: [],
    spawnTimer: 0,
    boss: null,
    offer: [],
    events: [],
    runTime: 0,
    grade: 'D',
    attract: true,
  };
  world.player = freshPlayer(world);
  world.stats = derivedStats(world);
  buildSpawnQueue(world, 1);
  return world;
}

function freshPlayer(world) {
  return {
    x: 640, y: 400, vx: 0, vy: 0,
    aimX: 900, aimY: 300,
    fireCd: 0, dashCd: 0, dashT: 0,
    dashFromX: 0, dashFromY: 0, dashDirX: 1, dashDirY: 0,
    invuln: 0, rapidT: 0, vacuumT: 0, slowT: 0,
    turretCd: 0, turretAngle: 0,
  };
}

export function rankFor(score) {
  let grade = 'D';
  for (const r of RANKS) if (score >= r.min) grade = r.grade;
  return grade;
}

function buildSpawnQueue(world, sector) {
  const def = SECTORS[Math.min(sector, 10) - 1];
  const q = [];
  for (const s of def.spawn) for (let i = 0; i < s.count; i += 1) q.push(s.type);
  // Seeded shuffle so the same seed spawns the same order.
  for (let i = q.length - 1; i > 0; i -= 1) {
    const j = Math.floor(world.rng() * (i + 1));
    [q[i], q[j]] = [q[j], q[i]];
  }
  world.spawnQueue = q;
  world.spawnTimer = 0.4;
}

export function startRun(world) {
  const seed = world.seed;
  const fresh = createWorld(seed);
  Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
  world.state = 'play';
  world.attract = false;
  world.events.push(EVENT.CLICK);
}

export function startSector(world, n) {
  world.sector = n;
  world.sectorKills = 0;
  world.sectorDamageTaken = 0;
  world.enemies = [];
  world.ebullets = [];
  world.pbullets = [];
  world.tethers = [];
  world.hazards = [];
  world.mortars = [];
  world.boss = null;
  world.player.x = 640;
  world.player.y = 480;
  world.player.vx = 0;
  world.player.vy = 0;
  buildSpawnQueue(world, n);
  const def = SECTORS[Math.min(n, 10) - 1];
  if (def.boss) world.events.push(EVENT.BOSS);
}

function edgeSpawn(world) {
  const side = int(world.rng, 0, 3);
  const m = 30;
  if (side === 0) return { x: range(world.rng, DECK.x + m, DECK.x + DECK.width - m), y: DECK.y + m };
  if (side === 1) return { x: range(world.rng, DECK.x + m, DECK.x + DECK.width - m), y: DECK.y + DECK.height - m };
  if (side === 2) return { x: DECK.x + m, y: range(world.rng, DECK.y + m, DECK.y + DECK.height - m) };
  return { x: DECK.x + DECK.width - m, y: range(world.rng, DECK.y + m, DECK.y + DECK.height - m) };
}

export function spawnEnemy(world, type, at) {
  const def = ENEMIES[type];
  const scale = world.sector > 10 ? 1 + 0.18 * (world.sector - 10) : 1;
  const pos = at || edgeSpawn(world);
  const e = {
    id: nextId += 1,
    type,
    def,
    x: pos.x, y: pos.y,
    vx: 0, vy: 0,
    hp: Math.round(def.hp * scale),
    maxHp: Math.round(def.hp * scale),
    radius: def.radius,
    speed: def.speed * (world.sector > 10 ? 1 + 0.05 * (world.sector - 10) : 1),
    fireCd: range(world.rng, 1, def.fireInterval || 2),
    aimT: 0,
    angle: range(world.rng, 0, Math.PI * 2),
    orbitDir: chance(world.rng, 0.5) ? 1 : -1,
    state: 'chase',
    stateT: 0,
    lockX: 0, lockY: 0,
    flash: 0,
    overcooked: false,
    overcookT: 0,
    stunT: 0,
    slowT: 0,
    buffed: false,
    vents: null,
    ventBroken: 0,
    hitCd: 0,
  };
  if (type === 'warden') {
    e.vents = [];
    for (let i = 0; i < 4; i += 1) {
      e.vents.push({ angle: (i * Math.PI) / 2, hp: def.ventHp, maxHp: def.ventHp, broken: false });
    }
    world.boss = e;
  }
  world.enemies.push(e);
  return e;
}

function addScore(world, base, multGain) {
  const gained = Math.round(base * world.mult);
  world.score += gained;
  world.mult = Math.min(MULT.max, world.mult + multGain);
  world.multTimer = MULT.decaySeconds;
  world.combo += 1;
  world.peakCombo = Math.max(world.peakCombo, world.combo);
  return gained;
}

function floater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
  if (world.floaters.length > 8) world.floaters.shift();
}

function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const s = range(world.rng, speed * 0.4, speed);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: range(world.rng, 0.3, 0.7), maxLife: 0.7,
      size: range(world.rng, 3, 8), color, shape: 'tri',
    });
  }
  if (world.particles.length > 400) world.particles.splice(0, world.particles.length - 400);
}

function dropShards(world, x, y, count, valueMult) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    world.drops.push({
      kind: 'shard', x, y,
      vx: Math.cos(a) * range(world.rng, 40, 140),
      vy: Math.sin(a) * range(world.rng, 40, 140),
      value: Math.round(1 * (valueMult || 1)), life: 12,
    });
  }
}

function maybeDropPickup(world, x, y) {
  const r = world.rng();
  if (r < 0.05) world.drops.push({ kind: 'coolant', x, y, vx: 0, vy: 0, life: 12 });
  else if (r < 0.09) world.drops.push({ kind: 'thermite', x, y, vx: 0, vy: 0, life: 12 });
  else if (r < 0.12) world.drops.push({ kind: 'magnet', x, y, vx: 0, vy: 0, life: 12 });
  else if (r < 0.15) world.drops.push({ kind: 'chrono', x, y, vx: 0, vy: 0, life: 12 });
}

function damageEnemy(world, e, dmg, opts = {}) {
  if (e.hp <= 0) return;
  let final = dmg;
  if (e.overcooked) final *= 1.5;
  if (e.type === 'warden' && e.ventBroken > 0) final *= 1 + 0.25 * e.ventBroken;
  e.hp -= final;
  e.flash = 0.09;
  world.events.push(EVENT.HIT);
  if (e.hp <= 0) killEnemy(world, e, opts.cause || 'rivet');
}

function killEnemy(world, e, cause) {
  if (e.hp > 0) e.hp = 0;
  const def = e.def;
  const overcooked = e.overcooked;
  const multGain = cause === 'parry' ? MULT.parry : overcooked ? MULT.overcook : MULT.kill;
  const gained = addScore(world, def.score, multGain);
  world.kills += 1;
  world.sectorKills += 1;
  if (cause === 'parry') world.parries += 1;
  if (overcooked) world.overcookedKills += 1;
  world.heat = Math.min(100, world.heat + 4 * world.stats.heatGain);
  floater(world, e.x, e.y - 20, `+${gained.toLocaleString('en-US')}`, overcooked ? '#FF9E1B' : '#F2F5FA');
  burst(world, e.x, e.y, def.color, e.type === 'warden' ? 40 : 12, 260);
  world.scorch.push({ x: e.x, y: e.y, r: e.radius + 14, life: 8, maxLife: 8 });
  if (world.scorch.length > 24) world.scorch.shift();
  const shardCount = Math.round(def.shards * (overcooked ? 2 : 1) * world.stats.shardValue);
  dropShards(world, e.x, e.y, shardCount);
  maybeDropPickup(world, e.x, e.y);
  if (world.stats.primerDmg > 0 && overcooked) {
    for (const other of world.enemies) {
      if (other !== e && other.hp > 0 && dist2(other.x, other.y, e.x, e.y) < world.stats.primerRadius ** 2) {
        other.overcooked = true;
        other.overcookT = 3;
        damageEnemy(world, other, world.stats.primerDmg, { cause: 'primer' });
      }
    }
  }
  if (e.type === 'weaver') {
    for (const other of world.enemies) {
      if (other !== e && dist2(other.x, other.y, e.x, e.y) < 180 * 180) other.stunT = 1.5;
    }
    floater(world, e.x, e.y - 40, 'EMP PULSE!', '#FFD84D');
  }
  if (e.type === 'warden') {
    world.boss = null;
    world.drops.push({ kind: 'coolant', x: e.x - 30, y: e.y, vx: 0, vy: 0, life: 15 });
    world.drops.push({ kind: 'thermite', x: e.x + 30, y: e.y, vx: 0, vy: 0, life: 15 });
    floater(world, e.x, e.y - 70, 'FORGE-WARDEN DOWN!', '#FFD84D');
  }
  world.events.push(EVENT.KILL);
}

function hurtPlayer(world, dmg) {
  const p = world.player;
  if (p.invuln > 0 || p.dashT > 0 || world.state !== 'play') return;
  world.armor -= dmg;
  world.sectorDamageTaken += dmg;
  p.invuln = 1.5;
  world.combo = 0;
  world.mult = world.mult >= 2 ? world.mult / 2 : 1;
  world.multTimer = 0;
  burst(world, p.x, p.y, '#FF3B4E', 16, 300);
  world.events.push(EVENT.HURT);
  if (world.armor <= 0) {
    world.armor = 0;
    gameOver(world, false);
  }
}

export function gameOver(world, victory) {
  world.victory = victory;
  world.state = 'over';
  world.grade = rankFor(world.score);
  world.events.push(EVENT.OVER);
}

function firePlayer(world) {
  const p = world.player;
  const st = world.stats;
  const baseAngle = Math.atan2(p.aimY - p.y, p.aimX - p.x);
  for (let i = 0; i < st.streams; i += 1) {
    const spread = (i - (st.streams - 1) / 2) * 0.105;
    const a = baseAngle + spread;
    world.pbullets.push({
      x: p.x + Math.cos(a) * 22, y: p.y + Math.sin(a) * 22,
      vx: Math.cos(a) * st.bulletSpeed, vy: Math.sin(a) * st.bulletSpeed,
      damage: st.bulletDamage, radius: 4, pierce: st.pierce, bounces: st.ricochet,
      reflected: false, life: 1.6,
    });
  }
  world.shotsFired += st.streams;
  p.fireCd = st.fireInterval;
  world.events.push(EVENT.SHOOT);
}

function tryDash(world, dirX, dirY) {
  const p = world.player;
  if (p.dashCd > 0 || world.state !== 'play') return false;
  const len = Math.hypot(dirX, dirY) || 1;
  p.dashDirX = dirX / len;
  p.dashDirY = dirY / len;
  p.dashFromX = p.x;
  p.dashFromY = p.y;
  p.dashT = PLAYER_BASE.dashTime;
  p.dashCd = world.stats.dashCooldown;
  p.invuln = Math.max(p.invuln, PLAYER_BASE.dashTime + 0.05);
  world.events.push(EVENT.DASH);
  return true;
}

function finishDash(world) {
  const p = world.player;
  const x2 = clamp(p.x, DECK.x + 16, DECK.x + DECK.width - 16);
  const y2 = clamp(p.y, DECK.y + 16, DECK.y + DECK.height - 16);
  const tether = { x1: p.dashFromX, y1: p.dashFromY, x2, y2, life: world.stats.tetherLife, maxLife: world.stats.tetherLife };
  world.tethers.push(tether);
  if (world.tethers.length > world.stats.tetherMax) world.tethers.shift();
  world.dashPoints.push({ x: x2, y: y2 });
  if (world.dashPoints.length > 3) world.dashPoints.shift();
  // Grid lock: the last three dash endpoints form a triangle; zap what's inside.
  if (world.dashPoints.length === 3) {
    const [a, b, c] = world.dashPoints;
    let zapped = 0;
    for (const e of world.enemies) {
      if (e.hp > 0 && pointInTriangle(e.x, e.y, a.x, a.y, b.x, b.y, c.x, c.y)) {
        damageEnemy(world, e, 250, { cause: 'triangle' });
        zapped += 1;
      }
    }
    if (zapped > 0) {
      world.triangles += 1;
      const gained = addScore(world, 800, MULT.triangle);
      floater(world, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, `GRID LOCK +${gained.toLocaleString('en-US')}`, '#2CE6FF');
      world.events.push(EVENT.GRIDLOCK);
      world.dashPoints = [];
    }
  }
}

export function tryMeltdown(world) {
  const p = world.player;
  if (world.heat < 100 || world.state !== 'play' || world.tethers.length === 0) return false;
  world.meltdowns += 1;
  world.heat = 0;
  let hits = 0;
  for (const t of world.tethers) {
    const mx = (t.x1 + t.x2) / 2;
    const my = (t.y1 + t.y2) / 2;
    for (const e of [...world.enemies]) {
      if (e.hp > 0 && distToSegment(e.x, e.y, t.x1, t.y1, t.x2, t.y2) < 160) {
        damageEnemy(world, e, 300, { cause: 'meltdown' });
        hits += 1;
      }
    }
    burst(world, mx, my, '#E8FCFF', 18, 380);
  }
  // Convert nearby enemy bullets into golden shards worth +500 each.
  let converted = 0;
  for (const b of world.ebullets) {
    if (dist2(b.x, b.y, p.x, p.y) < world.stats.meltdownRadius ** 2) {
      b.dead = true;
      converted += 1;
    }
  }
  world.ebullets = world.ebullets.filter((b) => !b.dead);
  if (converted > 0) {
    const gained = addScore(world, 500 * converted, 0);
    floater(world, p.x, p.y - 40, `SLAG SHARDS +${gained.toLocaleString('en-US')}`, '#FFD84D');
    dropShards(world, p.x, p.y, converted);
  }
  if (hits >= 6) floater(world, p.x, p.y - 70, 'CHAIN REACTION!', '#FF9E1B');
  world.tethers = [];
  world.events.push(EVENT.MELTDOWN);
  return true;
}

function fireEnemyBullet(world, e, angle, speed, damage) {
  world.ebullets.push({
    x: e.x + Math.cos(angle) * (e.radius + 6),
    y: e.y + Math.sin(angle) * (e.radius + 6),
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    radius: 6, damage: damage || 1, life: 6, mortar: false,
  });
}

function updateEnemy(world, e, dt) {
  const p = world.player;
  const def = e.def;
  const slowMul = p.slowT > 0 ? 0.45 : 1;
  if (e.flash > 0) e.flash -= dt;
  if (e.overcookT > 0) {
    e.overcookT -= dt;
    if (e.overcookT <= 0) e.overcooked = false;
  }
  if (e.stunT > 0) { e.stunT -= dt; return; }
  // Weaver aura: nearby weavers buff speed and fire rate.
  e.buffed = false;
  for (const o of world.enemies) {
    if (o.type === 'weaver' && o !== e && o.hp > 0 && dist2(o.x, o.y, e.x, e.y) < 300 * 300) { e.buffed = true; break; }
  }
  const speedMul = (e.buffed ? 1.4 : 1) * slowMul;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = dx / d;
  const ny = dy / d;
  e.fireCd -= dt * (e.buffed ? 1.35 : 1) * slowMul;

  switch (def.behavior) {
    case 'chase': {
      e.vx += nx * e.speed * 3 * dt;
      e.vy += ny * e.speed * 3 * dt;
      break;
    }
    case 'shooter': {
      if (d > def.range) { e.vx += nx * e.speed * dt * 2; e.vy += ny * e.speed * dt * 2; }
      else { e.vx *= 0.9; e.vy *= 0.9; }
      if (e.fireCd <= 0 && d < def.range + 60) {
        e.aimT += dt;
        if (e.aimT >= def.aimTime) {
          fireEnemyBullet(world, e, Math.atan2(dy, dx), def.bulletSpeed, 1);
          e.fireCd = def.fireInterval;
          e.aimT = 0;
        }
      } else if (d >= def.range + 60) e.aimT = 0;
      break;
    }
    case 'rammer': {
      if (e.state === 'chase') {
        e.vx += nx * e.speed * 2 * dt;
        e.vy += ny * e.speed * 2 * dt;
        if (d < 420 && Math.abs(dx) > Math.abs(dy) * 0.4) {
          e.state = 'telegraph'; e.stateT = 0.9;
          e.lockX = nx; e.lockY = ny;
        }
      } else if (e.state === 'telegraph') {
        e.stateT -= dt;
        e.vx *= 0.85; e.vy *= 0.85;
        if (e.stateT <= 0) { e.state = 'ram'; e.stateT = 0.55; e.vx = e.lockX * 460; e.vy = e.lockY * 460; }
      } else {
        e.stateT -= dt;
        world.hazards.push({ x: e.x, y: e.y, r: 16, life: 3, maxLife: 3 });
        if (e.stateT <= 0) e.state = 'chase';
      }
      break;
    }
    case 'flanker': {
      const orbit = def.orbit;
      const tx = p.x + Math.cos(e.angle) * orbit;
      const ty = p.y + Math.sin(e.angle) * orbit;
      e.angle += e.orbitDir * 1.1 * dt;
      e.vx += (tx - e.x) * 2 * dt;
      e.vy += (ty - e.y) * 2 * dt;
      if (e.fireCd <= 0 && d < 520) {
        const base = Math.atan2(dy, dx);
        for (const off of [-0.22, 0, 0.22]) fireEnemyBullet(world, e, base + off, def.bulletSpeed, 1);
        e.fireCd = def.fireInterval;
      }
      break;
    }
    case 'turret': {
      if (e.fireCd <= 0 && d < def.range) {
        fireEnemyBullet(world, e, Math.atan2(dy, dx), def.bulletSpeed, 1);
        e.fireCd = def.fireInterval;
      }
      break;
    }
    case 'mortar': {
      if (e.fireCd <= 0 && d < def.range) {
        world.mortars.push({ x: p.x, y: p.y, t: 1.3, maxT: 1.3 });
        e.fireCd = def.fireInterval;
      }
      break;
    }
    case 'reflector': {
      e.angle += 0.7 * dt;
      if (d > 300) { e.vx += nx * e.speed * dt * 2; e.vy += ny * e.speed * dt * 2; }
      else { e.vx *= 0.92; e.vy *= 0.92; }
      if (e.fireCd <= 0 && d < def.range) {
        fireEnemyBullet(world, e, Math.atan2(dy, dx), def.bulletSpeed, 1);
        e.fireCd = def.fireInterval;
      }
      break;
    }
    case 'weaver': {
      if (d > 260) { e.vx += nx * e.speed * dt * 2; e.vy += ny * e.speed * dt * 2; }
      else { e.vx *= 0.9; e.vy *= 0.9; }
      if (e.fireCd <= 0 && d < def.range) {
        fireEnemyBullet(world, e, Math.atan2(dy, dx), def.bulletSpeed, 1);
        e.fireCd = def.fireInterval;
      }
      break;
    }
    case 'boss': {
      e.angle += 0.25 * dt;
      if (d > 200) { e.vx += nx * e.speed * 0.8 * dt; e.vy += ny * e.speed * 0.8 * dt; }
      else { e.vx *= 0.94; e.vy *= 0.94; }
      const phase2 = e.hp < e.maxHp * 0.5;
      if (e.fireCd <= 0) {
        const n = phase2 ? 16 : 12;
        const off = world.rng() * Math.PI * 2;
        for (let i = 0; i < n; i += 1) {
          const a = off + (i * Math.PI * 2) / n;
          fireEnemyBullet(world, e, a, def.bulletSpeed, 1);
        }
        e.fireCd = phase2 ? 2.0 : def.fireInterval;
      }
      if (phase2 && world.rng() < dt * 0.07) spawnEnemy(world, 'mite');
      break;
    }
    default: break;
  }

  // Integrate velocity with damping and deck bounds.
  const sp = Math.hypot(e.vx, e.vy);
  const cap = e.speed * speedMul * (e.state === 'ram' ? 3 : 1);
  if (sp > cap) { e.vx = (e.vx / sp) * cap; e.vy = (e.vy / sp) * cap; }
  e.x = clamp(e.x + e.vx * dt, DECK.x + e.radius, DECK.x + DECK.width - e.radius);
  e.y = clamp(e.y + e.vy * dt, DECK.y + e.radius, DECK.y + DECK.height - e.radius);
  if (e.type !== 'pylon') { e.vx *= 0.98; e.vy *= 0.98; }
}

function updatePlayer(world, input, dt) {
  const p = world.player;
  const st = world.stats;
  const ax = input.axis();
  if (p.dashT > 0) {
    p.dashT -= dt;
    const dashSpeed = PLAYER_BASE.dashDistance / PLAYER_BASE.dashTime;
    p.x += p.dashDirX * dashSpeed * dt;
    p.y += p.dashDirY * dashSpeed * dt;
    if (p.dashT <= 0) finishDash(world);
  } else {
    const accel = 340 / 0.08;
    p.vx += ax.x * accel * dt;
    p.vy += ax.y * accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > st.speed) { p.vx = (p.vx / sp) * st.speed; p.vy = (p.vy / sp) * st.speed; }
    if (ax.x === 0) p.vx *= Math.pow(0.0001, dt);
    if (ax.y === 0) p.vy *= Math.pow(0.0001, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  p.x = clamp(p.x, DECK.x + 16, DECK.x + DECK.width - 16);
  p.y = clamp(p.y, DECK.y + 16, DECK.y + DECK.height - 16);
  p.aimX = input.mouseX;
  p.aimY = input.mouseY;
  if (p.fireCd > 0) p.fireCd -= dt;
  if (p.dashCd > 0) p.dashCd -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.rapidT > 0) p.rapidT -= dt;
  if (p.vacuumT > 0) p.vacuumT -= dt;
  if (p.slowT > 0) p.slowT -= dt;
  if (input.mouseDown && p.fireCd <= 0) firePlayer(world);
  const pressed = input.consumePressed();
  if ((pressed.has(' ') || input.consumeRightClick()) && p.dashCd <= 0) {
    const dir = ax.x !== 0 || ax.y !== 0 ? { x: ax.x, y: ax.y } : { x: p.aimX - p.x, y: p.aimY - p.y };
    tryDash(world, dir.x, dir.y);
  }
  if ((pressed.has('shift') || pressed.has('e')) && world.heat >= 100) tryMeltdown(world);
  // Orbiting auto-turrets.
  if (st.turrets > 0) {
    p.turretCd -= dt;
    p.turretAngle += 2.2 * dt;
    if (p.turretCd <= 0) {
      let best = null;
      let bestD = 420 * 420;
      for (const e of world.enemies) {
        if (e.hp <= 0) continue;
        const d2 = dist2(e.x, e.y, p.x, p.y);
        if (d2 < bestD) { bestD = d2; best = e; }
      }
      if (best) {
        const a = Math.atan2(best.y - p.y, best.x - p.x);
        world.pbullets.push({
          x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 24,
          vx: Math.cos(a) * 700, vy: Math.sin(a) * 700,
          damage: 18, radius: 3, pierce: 0, bounces: 0, reflected: false, life: 1.2,
        });
        p.turretCd = 0.45;
      }
    }
  }
}

function updateBullets(world, dt) {
  const p = world.player;
  // Player bullets.
  for (const b of world.pbullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let dead = b.life <= 0;
    // Wall ricochet.
    if (!dead && b.bounces > 0) {
      if (b.x < DECK.x + 4 || b.x > DECK.x + DECK.width - 4) { b.vx = -b.vx; b.bounces -= 1; b.damage *= 1.2; b.x = clamp(b.x, DECK.x + 4, DECK.x + DECK.width - 4); }
      if (b.y < DECK.y + 4 || b.y > DECK.y + DECK.height - 4) { b.vy = -b.vy; b.bounces -= 1; b.damage *= 1.2; b.y = clamp(b.y, DECK.y + 4, DECK.y + DECK.height - 4); }
    }
    if (!dead && (b.x < DECK.x || b.x > DECK.x + DECK.width || b.y < DECK.y || b.y > DECK.y + DECK.height)) dead = true;
    if (!dead) {
      for (const e of world.enemies) {
        if (e.hp <= 0) continue;
        // Boss vents absorb hits first.
        if (e.type === 'warden' && e.vents) {
          let ventHit = false;
          for (const v of e.vents) {
            if (v.broken) continue;
            const vx = e.x + Math.cos(v.angle + e.angle) * 48;
            const vy = e.y + Math.sin(v.angle + e.angle) * 48;
            if (dist2(b.x, b.y, vx, vy) < 20 * 20) {
              v.hp -= b.damage;
              e.flash = 0.09;
              world.shotsHit += 1;
              if (v.hp <= 0) {
                v.broken = true;
                e.ventBroken += 1;
                world.ventsBroken += 1;
                const gained = addScore(world, 500, MULT.vent);
                floater(world, vx, vy - 16, `VENT BROKEN! +${gained.toLocaleString('en-US')}`, '#FFD84D');
                burst(world, vx, vy, '#FFD84D', 18, 320);
                world.drops.push({ kind: 'coolant', x: vx, y: vy, vx: 0, vy: 0, life: 12 });
              }
              ventHit = true;
              break;
            }
          }
          if (ventHit) { dead = b.pierce <= 0; if (b.pierce > 0) b.pierce -= 1; continue; }
        }
        // Mirror-Kiln front shield: rivets from the front bounce off.
        if (e.type === 'kiln') {
          const toB = Math.atan2(b.y - e.y, b.x - e.x);
          let diff = Math.abs(toB - e.angle);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff < Math.PI / 2 && dist2(b.x, b.y, e.x, e.y) < (e.radius + b.radius + 4) ** 2) {
            burst(world, b.x, b.y, '#C65BFF', 4, 120);
            dead = true;
            break;
          }
        }
        if (dist2(b.x, b.y, e.x, e.y) < (e.radius + b.radius) ** 2) {
          world.shotsHit += 1;
          damageEnemy(world, e, b.damage, { cause: b.reflected ? 'parry' : 'rivet' });
          if (b.pierce > 0) { b.pierce -= 1; } else { dead = true; }
          break;
        }
      }
    }
    b.dead = dead;
  }
  world.pbullets = world.pbullets.filter((b) => !b.dead);

  // Enemy bullets: parry on dash, hurt on contact.
  for (const b of world.ebullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let dead = b.life <= 0
      || b.x < DECK.x - 20 || b.x > DECK.x + DECK.width + 20
      || b.y < DECK.y - 20 || b.y > DECK.y + DECK.height + 20;
    if (!dead && p.dashT > 0) {
      const d2 = dist2(b.x, b.y, p.x, p.y);
      if (d2 < (world.stats.parryRadius + b.radius) ** 2) {
        // Parry-reflect: the bullet turns cyan and flies at the aim point.
        const a = Math.atan2(p.aimY - p.y, p.aimX - p.x);
        const speed = Math.hypot(b.vx, b.vy) * 1.4;
        const mk = (ang) => world.pbullets.push({
          x: b.x, y: b.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
          damage: 62.5, radius: 5, pierce: 1, bounces: 0, reflected: true, life: 2,
        });
        mk(a);
        if (world.stats.splitReflect) { mk(a - 0.18); mk(a + 0.18); }
        world.parries += 1;
        world.heat = Math.min(100, world.heat + 8 * world.stats.heatGain);
        addScore(world, 250, 0);
        world.mult = Math.min(MULT.max, world.mult + MULT.parry);
        world.multTimer = MULT.decaySeconds;
        floater(world, b.x, b.y - 14, 'PARRY x2.5', '#2CE6FF');
        burst(world, b.x, b.y, '#2CE6FF', 10, 260);
        world.events.push(EVENT.PARRY);
        p.dashCd = 0; // instant reset on a parry-reflect kill window
        dead = true;
      }
    }
    if (!dead && p.invuln <= 0 && p.dashT <= 0) {
      if (dist2(b.x, b.y, p.x, p.y) < (16 + b.radius) ** 2) {
        hurtPlayer(world, b.damage);
        dead = true;
      }
    }
    b.dead = dead;
  }
  world.ebullets = world.ebullets.filter((b) => !b.dead);
}

function updateTethers(world, dt) {
  for (const t of world.tethers) {
    t.life -= dt;
    for (const e of world.enemies) {
      if (e.hp <= 0) continue;
      if (distToSegment(e.x, e.y, t.x1, t.y1, t.x2, t.y2) < e.radius + 10) {
        if (!e.overcooked) {
          e.overcooked = true;
          floater(world, e.x, e.y - 18, 'OVERCOOKED!', '#FF9E1B');
        }
        e.overcookT = 3;
        damageEnemy(world, e, 45 * dt, { cause: 'tether' });
      }
    }
  }
  world.tethers = world.tethers.filter((t) => t.life > 0);
}

function updateDrops(world, dt) {
  const p = world.player;
  const magnetR = world.stats.magnetRadius * (p.vacuumT > 0 ? 10 : 1);
  for (const d of world.drops) {
    d.life -= dt;
    const d2 = dist2(d.x, d.y, p.x, p.y);
    if (d2 < magnetR * magnetR) {
      const dist = Math.sqrt(d2) || 1;
      const pull = 900 * dt;
      d.x += ((p.x - d.x) / dist) * pull;
      d.y += ((p.y - d.y) / dist) * pull;
    } else {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.92;
      d.vy *= 0.92;
    }
    if (d2 < 26 * 26) {
      if (d.kind === 'shard') {
        world.shards += d.value;
        const gained = Math.round(25 * world.mult * d.value);
        world.score += gained;
        world.events.push(EVENT.SHARD);
      } else if (d.kind === 'coolant') {
        if (world.armor < world.stats.maxArmor) world.armor += 1;
        else world.score += 1500;
        floater(world, p.x, p.y - 30, '+1 ARMOR', '#34E89E');
        world.events.push(EVENT.PICKUP);
      } else if (d.kind === 'thermite') {
        p.rapidT = 6;
        floater(world, p.x, p.y - 30, 'RAPID FIRE!', '#FF9E1B');
        world.events.push(EVENT.PICKUP);
      } else if (d.kind === 'magnet') {
        p.vacuumT = 8;
        floater(world, p.x, p.y - 30, 'SHARD VACUUM!', '#FFD84D');
        world.events.push(EVENT.PICKUP);
      } else if (d.kind === 'chrono') {
        p.slowT = 4.5;
        floater(world, p.x, p.y - 30, 'CHRONO-FUSE!', '#E8FCFF');
        world.events.push(EVENT.PICKUP);
      }
      d.dead = true;
    }
    if (d.life <= 0) d.dead = true;
  }
  world.drops = world.drops.filter((d) => !d.dead);
}

function updateHazards(world, dt) {
  const p = world.player;
  for (const h of world.hazards) {
    h.life -= dt;
    if (p.invuln <= 0 && p.dashT <= 0 && dist2(h.x, h.y, p.x, p.y) < (h.r + 14) ** 2) {
      hurtPlayer(world, 1);
      h.life = 0;
    }
  }
  world.hazards = world.hazards.filter((h) => h.life > 0);
  for (const m of world.mortars) {
    m.t -= dt;
    if (m.t <= 0) {
      burst(world, m.x, m.y, '#FF9E1B', 22, 340);
      world.scorch.push({ x: m.x, y: m.y, r: 95, life: 4.5, maxLife: 4.5 });
      if (p.invuln <= 0 && p.dashT <= 0 && dist2(m.x, m.y, p.x, p.y) < 95 * 95) hurtPlayer(world, 1);
      for (const e of world.enemies) {
        if (e.hp > 0 && e.type !== 'mortar' && dist2(m.x, m.y, e.x, e.y) < 95 * 95) {
          damageEnemy(world, e, 120, { cause: 'mortar' });
        }
      }
    }
  }
  world.mortars = world.mortars.filter((m) => m.t > 0);
}

function updateParticles(world, dt) {
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.94;
    pt.vy *= 0.94;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  for (const f of world.floaters) { f.y -= 34 * dt; f.life -= dt; }
  world.floaters = world.floaters.filter((f) => f.life > 0);
  for (const s of world.scorch) s.life -= dt;
  world.scorch = world.scorch.filter((s) => s.life > 0);
}

function maybeSectorClear(world) {
  if (world.spawnQueue.length === 0 && world.enemies.length === 0 && world.state === 'play') {
    const def = SECTORS[Math.min(world.sector, 10) - 1];
    const rankBonus = { D: 1, C: 1.15, B: 1.3, A: 1.5, S: 1.8, 'S+': 2.2 }[rankFor(world.score)] || 1;
    const bonus = Math.round(def.bonus * rankBonus);
    const noHit = world.sectorDamageTaken === 0 ? 1500 : 0;
    world.score += bonus + noHit;
    floater(world, 640, 300, `SECTOR CLEAR +${(bonus + noHit).toLocaleString('en-US')}`, '#FFD84D');
    world.events.push(EVENT.SECTOR);
    if (world.sector >= 10) {
      gameOver(world, true);
      return;
    }
    world.state = 'upgrade';
    world.offer = rollOffer(world);
  }
}

function rollOffer(world) {
  const available = UPGRADES.filter((u) => (world.upgrades[u.id] || 0) < 3);
  const out = [];
  const pool = [...available];
  while (out.length < 3 && pool.length > 0) {
    const i = Math.floor(world.rng() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

export function buyUpgrade(world, index) {
  if (world.state !== 'upgrade') return false;
  const u = world.offer[index];
  if (!u) return false;
  const tier = world.upgrades[u.id] || 0;
  const cost = u.cost[tier];
  if (world.shards < cost) return false;
  world.shards -= cost;
  world.upgrades[u.id] = tier + 1;
  world.stats = derivedStats(world);
  if (u.id === 'plating' && world.armor < world.stats.maxArmor) world.armor += 1;
  world.events.push(EVENT.BUY);
  return true;
}

export function launchNextSector(world) {
  if (world.state !== 'upgrade') return;
  world.state = 'play';
  startSector(world, world.sector + 1);
}

/** One fixed simulation step. `input` matches the shape from input.js. */
export function stepWorld(world, input, dt) {
  world.events = [];
  world.time += dt;
  if (world.state === 'title') {
    autopilot(world, input);
    updatePlay(world, input, dt, true);
    return world.events;
  }
  if (world.state === 'play') {
    world.runTime += dt;
    updatePlay(world, input, dt, false);
    return world.events;
  }
  if (world.state === 'upgrade') {
    const pressed = input.consumePressed();
    if (pressed.has('1')) buyUpgrade(world, 0);
    else if (pressed.has('2')) buyUpgrade(world, 1);
    else if (pressed.has('3')) buyUpgrade(world, 2);
    else if (pressed.has('r') && world.shards >= 40) {
      world.shards -= 40;
      world.offer = rollOffer(world);
      world.events.push(EVENT.CLICK);
    } else if (pressed.has('h') && world.shards >= 90 && world.armor < world.stats.maxArmor) {
      world.shards -= 90;
      world.armor += 1;
      world.events.push(EVENT.BUY);
    }
    else if (pressed.has(' ') || pressed.has('Enter')) launchNextSector(world);
    updateParticles(world, dt);
    return world.events;
  }
  // over: particles settle, nothing else moves.
  updateParticles(world, dt);
  return world.events;
}

function updatePlay(world, input, dt, attract) {
  const p = world.player;
  // Spawning.
  if (world.spawnQueue.length > 0) {
    world.spawnTimer -= dt;
    const aliveCap = world.boss ? 10 : 14;
    if (world.spawnTimer <= 0 && world.enemies.length < aliveCap) {
      const type = world.spawnQueue.shift();
      spawnEnemy(world, type);
      world.spawnTimer = 0.55;
    }
  }
  updatePlayer(world, input, dt);
  for (const e of [...world.enemies]) {
    if (e.hp > 0) updateEnemy(world, e, dt);
  }
  // Contact damage: enemies touching the rig hurt it (and take a hit back).
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    if (dist2(e.x, e.y, p.x, p.y) < (e.radius + 14) ** 2) {
      if (p.invuln <= 0 && p.dashT <= 0) {
        hurtPlayer(world, e.def.damage);
        damageEnemy(world, e, 30, { cause: 'contact' });
      }
    }
  }
  world.enemies = world.enemies.filter((e) => e.hp > 0);
  updateBullets(world, dt);
  world.enemies = world.enemies.filter((e) => e.hp > 0);
  updateTethers(world, dt);
  world.enemies = world.enemies.filter((e) => e.hp > 0);
  updateDrops(world, dt);
  updateHazards(world, dt);
  updateParticles(world, dt);
  // Multiplier decay.
  if (world.multTimer > 0) {
    world.multTimer -= dt;
    if (world.multTimer <= 0 && world.mult > 1) world.mult = Math.max(1, world.mult - dt * 2);
  } else if (world.mult > 1) {
    world.mult = Math.max(1, world.mult - dt * 1.2);
  }
  // Passive heat trickle so Meltdown stays reachable.
  if (!attract) world.heat = Math.min(100, world.heat + 0.8 * dt);
  if (!attract) maybeSectorClear(world);
  // Attract mode: never die, never clear — reset the rig softly instead.
  if (attract) {
    if (world.armor <= 0) { world.armor = world.stats.maxArmor; p.x = 640; p.y = 400; }
    if (world.spawnQueue.length === 0 && world.enemies.length === 0) {
      buildSpawnQueue(world, Math.min(world.sector + 1, 4));
      world.sector = Math.min(world.sector + 1, 4);
    }
  }
}

/**
 * Steer the rig like a decent player: chase the nearest enemy, fire at it,
 * dash through incoming fire, melt down when the crucible is full. Used by
 * the title-screen attract mode and by the deterministic screenshot scenes.
 * Writes into a synthetic input object and returns it.
 */
export function autopilot(world, input) {
  const p = world.player;
  let target = null;
  let bestD = Infinity;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d2 = dist2(e.x, e.y, p.x, p.y);
    if (d2 < bestD) { bestD = d2; target = e; }
  }
  if (target) {
    input.mouseX = target.x;
    input.mouseY = target.y;
    input.mouseDown = true;
    const d = Math.sqrt(bestD) || 1;
    const want = d > 260 ? 1 : d < 150 ? -1 : 0;
    input.ax = ((target.x - p.x) / d) * want;
    input.ay = ((target.y - p.y) / d) * want;
    // Strafe a little so the rig never sits still.
    input.ax += Math.sin(world.time * 1.7) * 0.35;
    input.ay += Math.cos(world.time * 1.3) * 0.35;
  } else if (world.drops.length > 0) {
    const d0 = world.drops[0];
    const d = Math.hypot(d0.x - p.x, d0.y - p.y) || 1;
    input.ax = (d0.x - p.x) / d;
    input.ay = (d0.y - p.y) / d;
    input.mouseDown = false;
  } else {
    input.ax = Math.sin(world.time * 0.6) * 0.5;
    input.ay = Math.cos(world.time * 0.8) * 0.5;
    input.mouseDown = false;
  }
  // Dash through the nearest incoming bullet.
  let threat = null;
  let threatD = 110 * 110;
  for (const b of world.ebullets) {
    const d2 = dist2(b.x, b.y, p.x, p.y);
    if (d2 < threatD) { threatD = d2; threat = b; }
  }
  if (threat && p.dashCd <= 0) {
    input.pressed.add(' ');
  }
  if (world.heat >= 100 && world.tethers.length >= 2 && world.enemies.length >= 4) {
    input.pressed.add('Shift');
  }
  return input;
}

/** Small deterministic snapshot for tests: same seed + inputs => same hash. */
export function snapshot(world) {
  const round = (v) => Math.round(v * 1000) / 1000;
  return JSON.stringify({
    score: world.score,
    shards: world.shards,
    armor: world.armor,
    sector: world.sector,
    kills: world.kills,
    mult: round(world.mult),
    heat: round(world.heat),
    px: round(world.player.x),
    py: round(world.player.y),
    enemies: world.enemies.map((e) => [e.type, round(e.x), round(e.y), Math.round(e.hp * 10) / 10]),
    pbullets: world.pbullets.length,
    ebullets: world.ebullets.length,
    state: world.state,
  });
}
