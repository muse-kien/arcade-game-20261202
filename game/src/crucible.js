// KILN-9: HELIOS BREAKER — CORONA OVERDRIVE (v2) — Inner Crucible
// sector hazards. Pure state + seeded draws only: no DOM, no wall clock,
// no Math.random. world.js owns the hooks (damage, bursts, score) and
// passes them in, so this module never imports the simulation back.
//
// Hazards:
//   Sector 11 SLAG CONVEYOR — destructible slag ingots on two rails.
//   They block enemy bullets, crack when shot, shatter into Scrap.
//   Sector 12 MAGNETIC INDUCTION RINGS — two coils on the far edges.
//   Every 9.5s cycle: 6s idle, 1s telegraph ring, 2.5s magnetic field
//   that curves slow projectiles inward and pulls loose Scrap center.
//   Sector 13 FLARE VENTILATION SHAFT — four furnace grates on the top
//   edge. Alternating pairs telegraph 1.2s, then blast a 1.5s solar
//   purge column down a lane.
//   Sector 14 THE HELIOS CRUCIBLE — blast-shutters slide in/out on
//   boss phase transitions, reshaping the arena.

import { DECK, PALETTE } from './config.js';
import { clamp, dist2, distToSegment, range } from './random.js';

export const INGOT_HP = 60;
export const MINE_ARM_TIME = 1.0;
export const MINE_LIFE = 6;
export const MINE_RADIUS = 110;
export const COIL_PERIOD = 9.5;
export const COIL_TELEGRAPH_AT = 6;
export const COIL_ACTIVE_AT = 7;
export const VENT_CYCLE = 4.7;
export const VENT_TELEGRAPH = 1.2;
export const VENT_BLAST = 1.5;
export const VENT_LANE_W = 46;

/** Build the hazard set for a sector. Called from startSector. */
export function initCrucible(world, sector) {
  world.ingots = [];
  world.coils = [];
  world.vents = [];
  world.mines = [];
  world.lasers = [];
  world.shutters = { left: 0, right: 0, target: 0 };
  world.coilT = 0;
  world.ventHitCd = 0;
  if (sector === 11) {
    // Two glowing rails, three ingots each.
    for (const y of [DECK.y + 180, DECK.y + 400]) {
      for (const x of [DECK.x + 260, DECK.x + 560, DECK.x + 860]) {
        world.ingots.push({ x, y, w: 120, h: 26, hp: INGOT_HP, maxHp: INGOT_HP });
      }
    }
  } else if (sector === 12) {
    world.coils.push(
      { x: DECK.x + 24, y: DECK.y + DECK.height / 2, t: 0, side: -1 },
      { x: DECK.x + DECK.width - 24, y: DECK.y + DECK.height / 2, t: 4.75, side: 1 },
    );
  } else if (sector === 13) {
    for (let i = 0; i < 4; i += 1) {
      world.vents.push({
        x: DECK.x + 150 + i * 280,
        pair: i % 2,
        w: VENT_LANE_W,
      });
    }
  }
}

/** Coil phase for the current cycle time: idle | telegraph | active. */
export function coilPhase(t) {
  const ph = t % COIL_PERIOD;
  if (ph >= COIL_ACTIVE_AT) return 'active';
  if (ph >= COIL_TELEGRAPH_AT) return 'telegraph';
  return 'idle';
}

/** Vent phase for a lane: idle | telegraph | blast. Pairs alternate. */
export function ventPhase(world, vent) {
  const cycle = (world.time + vent.pair * (VENT_CYCLE / 2)) % VENT_CYCLE;
  if (cycle < VENT_TELEGRAPH) return 'telegraph';
  if (cycle < VENT_TELEGRAPH + VENT_BLAST) return 'blast';
  return 'idle';
}

/**
 * Player bullet vs ingot. Returns true when the bullet struck an ingot
 * (the bullet dies); applies damage and shatters at 0 hp.
 */
export function hitIngot(world, x, y, dmg, hooks) {
  for (const ing of world.ingots) {
    if (x >= ing.x - ing.w / 2 && x <= ing.x + ing.w / 2
      && y >= ing.y - ing.h / 2 && y <= ing.y + ing.h / 2) {
      ing.hp -= dmg;
      if (ing.hp <= 0) {
        ing.dead = true;
        hooks.burst(world, ing.x, ing.y, '#F5A623', 14, 300);
        hooks.floater(world, ing.x, ing.y - 20, 'SLAG SHATTERED!', '#F5A623');
        hooks.dropShards(world, ing.x, ing.y, 4);
        world.ventsBroken += 0; // ingots are cover, not vents; no stat side-effect
      }
      return true;
    }
  }
  return false;
}

/** Enemy bullet vs ingot: ingots block enemy fire (no damage taken). */
export function blocksIngot(world, x, y) {
  for (const ing of world.ingots) {
    if (!ing.dead
      && x >= ing.x - ing.w / 2 && x <= ing.x + ing.w / 2
      && y >= ing.y - ing.h / 2 && y <= ing.y + ing.h / 2) return true;
  }
  return false;
}

/** Detonate one mine: blast wave hurts nearby enemies, extends streak. */
export function detonateMine(world, mine, hooks) {
  if (mine.dead) return;
  mine.dead = true;
  hooks.burst(world, mine.x, mine.y, '#FF9E1B', 22, 380);
  hooks.burst(world, mine.x, mine.y, '#FFD84D', 10, 200);
  for (const e of [...world.enemies]) {
    if (e.hp > 0 && dist2(e.x, e.y, mine.x, mine.y) < MINE_RADIUS * MINE_RADIUS) {
      hooks.damageEnemy(world, e, 150, { cause: 'mine' });
    }
  }
  // Chain-detonating a mine extends the kill streak window.
  world.multTimer = Math.min(world.multTimer + 1, 6);
  hooks.floater(world, mine.x, mine.y - 18, 'MINE CHAIN!', '#FF9E1B');
}

/** Drop a thermal mine at (x, y) — called by the Kiln Sower. */
export function dropMine(world, x, y) {
  world.mines.push({ x, y, armT: MINE_ARM_TIME, life: MINE_LIFE, dead: false });
}

/** One hazard step. hooks: { burst, floater, damageEnemy, hurtPlayer, dropShards }. */
export function updateCrucible(world, dt, hooks) {
  const p = world.player;
  world.ingots = world.ingots.filter((ing) => !ing.dead);

  // Blast-shutters ease toward their target inset.
  const sh = world.shutters;
  const rate = 80 * dt;
  if (sh.left < sh.target) sh.left = Math.min(sh.target, sh.left + rate);
  else if (sh.left > sh.target) sh.left = Math.max(sh.target, sh.left - rate);
  if (sh.right < sh.target) sh.right = Math.min(sh.target, sh.right + rate);
  else if (sh.right > sh.target) sh.right = Math.max(sh.target, sh.right - rate);

  // Induction coils: telegraph, then a magnetic field.
  world.coilT += dt;
  for (const coil of world.coils) {
    coil.t += dt;
    if (coilPhase(coil.t) !== 'active') continue;
    const cx = DECK.x + DECK.width / 2;
    const cy = DECK.y + DECK.height / 2;
    // Curve slow enemy projectiles toward the arena center.
    for (const b of world.ebullets) {
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 520) continue;
      const dx = cx - b.x;
      const dy = cy - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const pull = 260 * dt;
      b.vx += (dx / d) * pull;
      b.vy += (dy / d) * pull;
      const sp2 = Math.hypot(b.vx, b.vy);
      if (sp2 > sp) { b.vx = (b.vx / sp2) * sp; b.vy = (b.vy / sp2) * sp; }
    }
    // Pull loose Scrap toward the center, rewarding mid-arena sweeps.
    for (const d of world.drops) {
      if (d.kind !== 'shard') continue;
      const dx = cx - d.x;
      const dy = cy - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      d.x += (dx / dist) * 140 * dt;
      d.y += (dy / dist) * 140 * dt;
    }
  }

  // Flare vents: telegraph lanes, then purge columns.
  if (world.ventHitCd > 0) world.ventHitCd -= dt;
  for (const vent of world.vents) {
    if (ventPhase(world, vent) !== 'blast') continue;
    if (world.ventHitCd <= 0
      && p.invuln <= 0 && p.dashT <= 0
      && Math.abs(p.x - vent.x) < vent.w / 2 + 14
      && p.y > DECK.y && p.y < DECK.y + DECK.height) {
      hooks.hurtPlayer(world, 1);
      world.ventHitCd = 1.0;
    }
  }

  // Thermal mines: arm, then detonate on proximity or expiry.
  for (const mine of world.mines) {
    if (mine.armT > 0) mine.armT -= dt;
    mine.life -= dt;
    if (mine.dead) continue;
    if (mine.life <= 0) {
      detonateMine(world, mine, hooks);
      continue;
    }
    if (mine.armT <= 0 && p.invuln <= 0 && p.dashT <= 0
      && dist2(mine.x, mine.y, p.x, p.y) < MINE_RADIUS * MINE_RADIUS) {
      detonateMine(world, mine, hooks);
      hooks.hurtPlayer(world, 1);
    }
  }
  world.mines = world.mines.filter((m) => !m.dead);

  // Boss lasers: telegraphed beams hurt on contact once live.
  for (const laser of world.lasers) {
    laser.life -= dt;
    if (laser.telegraph) continue;
    if (p.invuln <= 0 && p.dashT <= 0
      && distToSegment(p.x, p.y, laser.x1, laser.y1, laser.x2, laser.y2) < 16 + 14) {
      hooks.hurtPlayer(world, 1);
    }
  }
  world.lasers = world.lasers.filter((l) => l.life > 0);
}

/** Draw ingots, coils, vents, shutters, mines and boss lasers. */
export function drawCrucible(ctx, world) {
  // Slag conveyor rails + ingots (Sector 11).
  for (const y of [DECK.y + 180, DECK.y + 400]) {
    if (world.ingots.length === 0 && world.sector !== 11) continue;
    ctx.strokeStyle = 'rgba(245,166,35,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(DECK.x, y - 18);
    ctx.lineTo(DECK.x + DECK.width, y - 18);
    ctx.moveTo(DECK.x, y + 18);
    ctx.lineTo(DECK.x + DECK.width, y + 18);
    ctx.stroke();
  }
  for (const ing of world.ingots) {
    const frac = clamp(ing.hp / ing.maxHp, 0, 1);
    ctx.fillStyle = frac > 0.5 ? '#F5A623' : '#B8293D';
    ctx.fillRect(ing.x - ing.w / 2, ing.y - ing.h / 2, ing.w, ing.h);
    ctx.strokeStyle = '#0B0D12';
    ctx.lineWidth = 2;
    ctx.strokeRect(ing.x - ing.w / 2, ing.y - ing.h / 2, ing.w, ing.h);
    // Crack lines as the ingot takes damage.
    if (frac < 0.66) {
      ctx.strokeStyle = 'rgba(11,13,18,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ing.x - 30, ing.y - 10);
      ctx.lineTo(ing.x - 5, ing.y + 4);
      ctx.lineTo(ing.x + 12, ing.y - 8);
      ctx.stroke();
    }
    if (frac < 0.33) {
      ctx.beginPath();
      ctx.moveTo(ing.x + 30, ing.y + 10);
      ctx.lineTo(ing.x + 5, ing.y - 2);
      ctx.lineTo(ing.x - 12, ing.y + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFF1C9';
    ctx.fillRect(ing.x - ing.w / 2 + 6, ing.y - 3, ing.w * frac, 6);
  }
  // Induction coils (Sector 12).
  for (const coil of world.coils) {
    const phase = coilPhase(coil.t);
    ctx.fillStyle = '#1C222D';
    ctx.strokeStyle = '#F5A623';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(coil.x, coil.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = phase === 'active' ? '#FFF1C9' : '#F5A623';
    ctx.beginPath();
    ctx.arc(coil.x, coil.y, 10, 0, Math.PI * 2);
    ctx.fill();
    if (phase === 'telegraph') {
      const pulse = 0.5 + 0.5 * Math.sin(world.time * 14);
      ctx.strokeStyle = `rgba(255,46,99,${0.4 + 0.5 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(coil.x, coil.y, 60 + pulse * 30, 0, Math.PI * 2);
      ctx.stroke();
    } else if (phase === 'active') {
      ctx.strokeStyle = 'rgba(56,217,245,0.55)';
      ctx.lineWidth = 2;
      const r = 60 + ((world.time * 40) % 120);
      ctx.beginPath();
      ctx.arc(coil.x, coil.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Flare vents (Sector 13).
  for (const vent of world.vents) {
    const phase = ventPhase(world, vent);
    ctx.fillStyle = '#1C222D';
    ctx.fillRect(vent.x - vent.w, DECK.y, vent.w * 2, 18);
    ctx.strokeStyle = '#3E4A5E';
    ctx.lineWidth = 1;
    ctx.strokeRect(vent.x - vent.w, DECK.y, vent.w * 2, 18);
    if (phase === 'telegraph') {
      const flick = Math.floor(world.time * 12) % 2 === 0;
      ctx.fillStyle = flick ? 'rgba(255,46,99,0.5)' : 'rgba(255,46,99,0.2)';
      ctx.fillRect(vent.x - vent.w / 2, DECK.y + 18, vent.w, DECK.height - 18);
    } else if (phase === 'blast') {
      const grad = ctx.createLinearGradient(0, DECK.y, 0, DECK.y + DECK.height);
      grad.addColorStop(0, 'rgba(255,241,201,0.85)');
      grad.addColorStop(0.4, 'rgba(245,166,35,0.55)');
      grad.addColorStop(1, 'rgba(255,77,46,0.25)');
      ctx.fillStyle = grad;
      ctx.fillRect(vent.x - vent.w / 2, DECK.y + 18, vent.w, DECK.height - 18);
    }
  }
  // Blast-shutters (Sector 14 boss arena).
  const sh = world.shutters;
  if (sh && (sh.left > 0 || sh.right > 0)) {
    ctx.fillStyle = '#1C222D';
    ctx.strokeStyle = '#3E4A5E';
    ctx.lineWidth = 2;
    if (sh.left > 0) {
      ctx.fillRect(DECK.x, DECK.y, sh.left, DECK.height);
      ctx.strokeRect(DECK.x, DECK.y, sh.left, DECK.height);
    }
    if (sh.right > 0) {
      ctx.fillRect(DECK.x + DECK.width - sh.right, DECK.y, sh.right, DECK.height);
      ctx.strokeRect(DECK.x + DECK.width - sh.right, DECK.y, sh.right, DECK.height);
    }
    ctx.fillStyle = 'rgba(255,158,27,0.8)';
    for (let y = DECK.y + 20; y < DECK.y + DECK.height; y += 52) {
      if (sh.left > 0) ctx.fillRect(DECK.x + sh.left - 8, y, 6, 24);
      if (sh.right > 0) ctx.fillRect(DECK.x + DECK.width - sh.right + 2, y, 6, 24);
    }
  }
  // Thermal mines.
  for (const mine of world.mines) {
    const armed = mine.armT <= 0;
    ctx.fillStyle = armed ? '#FF4D2E' : '#8B99AE';
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0B0D12';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FFF1C9';
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, 4, 0, Math.PI * 2);
    ctx.fill();
    if (armed) {
      ctx.strokeStyle = 'rgba(255,77,46,0.6)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mine.x, mine.y, MINE_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = 'rgba(139,153,174,0.7)';
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(mine.x, mine.y, MINE_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // Boss lasers (HELIOS-PRIME phase 2).
  for (const laser of world.lasers) {
    if (laser.telegraph) {
      ctx.strokeStyle = 'rgba(255,46,99,0.45)';
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle = '#FF2E63';
      ctx.lineWidth = 5;
    }
    ctx.beginPath();
    ctx.moveTo(laser.x1, laser.y1);
    ctx.lineTo(laser.x2, laser.y2);
    ctx.stroke();
    if (!laser.telegraph) {
      ctx.strokeStyle = '#FFF1C9';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(laser.x1, laser.y1);
      ctx.lineTo(laser.x2, laser.y2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}
