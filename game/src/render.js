// KILN-9: HELIOS BREAKER — all canvas drawing. Everything rendered here
// is read from the world state, so a frozen world renders a frozen frame
// and a staged world renders the staged frame. No wall clock: pulsing uses
// world.time, which keeps screenshots deterministic.

import { BRANCHES, DECK, FIELD, FORGE_NODES, PALETTE, RANKS, SECTORS, UPGRADES } from './config.js';
import { clamp } from './random.js';
import { drawCrucible } from './crucible.js';
import { rankFor, streakLabel } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const FONT_DISPLAY = '"Bahnschrift", "DIN Condensed", "Arial Narrow", "Segoe UI", sans-serif';
const FONT_MONO = '"JetBrains Mono", "Consolas", "SFMono-Regular", monospace';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function poly(ctx, x, y, radius, sides, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rot + (i * Math.PI * 2) / sides;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function text(ctx, s, x, y, font, color, align = 'left', baseline = 'alphabetic') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(s, x, y);
}

function fmt(n) {
  return Math.floor(n).toLocaleString('en-US');
}

function pad(n, w) {
  return String(Math.floor(n)).padStart(w, '0');
}

function drawDeck(ctx, world) {
  ctx.fillStyle = PALETTE.deck;
  ctx.fillRect(DECK.x, DECK.y, DECK.width, DECK.height);
  // Recessed hex-and-grate grid, 40px.
  ctx.strokeStyle = PALETTE.grate;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = DECK.x + 40; x < DECK.x + DECK.width; x += 40) {
    ctx.moveTo(x, DECK.y);
    ctx.lineTo(x, DECK.y + DECK.height);
  }
  for (let y = DECK.y + 40; y < DECK.y + DECK.height; y += 40) {
    ctx.moveTo(DECK.x, y);
    ctx.lineTo(DECK.x + DECK.width, y);
  }
  ctx.stroke();
  // Molten vents: glowing grates that pulse with sim time.
  const pulse = 0.5 + 0.5 * Math.sin(world.time * 2.2);
  for (const vx of [220, 640, 1060]) {
    const vg = ctx.createLinearGradient(vx - 70, 0, vx + 70, 0);
    vg.addColorStop(0, 'rgba(255,158,27,0)');
    vg.addColorStop(0.5, `rgba(255,158,27,${0.10 + 0.10 * pulse})`);
    vg.addColorStop(1, 'rgba(255,158,27,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(vx - 70, DECK.y + DECK.height - 46, 140, 46);
    ctx.strokeStyle = 'rgba(255,158,27,0.5)';
    ctx.strokeRect(vx - 70, DECK.y + DECK.height - 46, 140, 46);
  }
  // Scorch decals from chain detonations.
  for (const s of world.scorch) {
    const a = clamp(s.life / s.maxLife, 0, 1) * 0.4;
    ctx.fillStyle = `rgba(5,5,8,${a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,158,27,${a * 0.5})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Hazard chevrons along the left/right furnace rails.
  ctx.save();
  ctx.fillStyle = 'rgba(255,158,27,0.85)';
  for (const side of [0, 1]) {
    const x0 = side === 0 ? DECK.x + 6 : DECK.x + DECK.width - 22;
    for (let y = DECK.y + 10; y < DECK.y + DECK.height - 20; y += 34) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + 16, y + 10);
      ctx.lineTo(x0, y + 20);
      ctx.lineTo(x0 + 4, y + 10);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  // Deck border.
  ctx.strokeStyle = PALETTE.edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(DECK.x, DECK.y, DECK.width, DECK.height);
}

function drawTethers(ctx, world) {
  for (const t of world.tethers) {
    const a = clamp(t.life / t.maxLife, 0, 1);
    ctx.strokeStyle = `rgba(44,230,255,${0.25 + 0.55 * a})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,252,255,0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
    // End nodes.
    for (const [x, y] of [[t.x1, t.y1], [t.x2, t.y2]]) {
      ctx.fillStyle = '#E8FCFF';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Dash-point triangle preview.
  if (world.dashPoints.length >= 2) {
    ctx.strokeStyle = 'rgba(44,230,255,0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    world.dashPoints.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawHazards(ctx, world) {
  for (const h of world.hazards) {
    const a = clamp(h.life / h.maxLife, 0, 1);
    ctx.fillStyle = `rgba(255,158,27,${0.22 * a})`;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const m of world.mortars) {
    const k = 1 - m.t / m.maxT;
    ctx.strokeStyle = 'rgba(255,59,78,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 95 * (1 - k * 0.55), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,59,78,0.18)';
    ctx.beginPath();
    ctx.arc(m.x, m.y, 95 * (1 - k * 0.55), 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '!', m.x, m.y, `700 22px ${FONT_DISPLAY}`, '#FF3B4E', 'center', 'middle');
  }
}

function drawDrops(ctx, world) {
  for (const d of world.drops) {
    if (d.kind === 'shard') {
      const bob = Math.sin(world.time * 5 + d.x) * 2;
      ctx.save();
      ctx.translate(d.x, d.y + bob);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#FF9E1B';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.fillStyle = '#FFD84D';
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.restore();
    } else {
      const colors = { coolant: '#34E89E', thermite: '#FF9E1B', magnet: '#FFD84D', chrono: '#E8FCFF' };
      const c = colors[d.kind] || '#F2F5FA';
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0B0E13';
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, d.kind[0].toUpperCase(), d.x, d.y, `700 12px ${FONT_DISPLAY}`, '#0B0E13', 'center', 'middle');
    }
  }
}

function drawEnemy(ctx, world, e) {
  const flash = e.flash > 0;
  const body = flash ? '#FFFFFF' : e.def.color;
  const dark = '#0B0E13';
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.stunT > 0) ctx.globalAlpha = 0.65;
  // Overcooked glow.
  if (e.overcooked) {
    ctx.strokeStyle = 'rgba(255,158,27,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 7 + Math.sin(world.time * 9) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = body;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  const r = e.radius;
  switch (e.def.shape) {
    case 'triangle': poly(ctx, 0, 0, r + 2, 3, Math.atan2(world.player.y - e.y, world.player.x - e.x)); ctx.fill(); ctx.stroke(); break;
    case 'hex': poly(ctx, 0, 0, r, 6, world.time * 0.8); ctx.fill(); ctx.stroke(); break;
    case 'trapezoid': {
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.7); ctx.lineTo(r, -r * 0.7); ctx.lineTo(r * 0.7, r * 0.7); ctx.lineTo(-r * 0.7, r * 0.7);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'chevron': {
      ctx.rotate(Math.atan2(world.player.y - e.y, world.player.x - e.x));
      ctx.beginPath();
      ctx.moveTo(r, 0); ctx.lineTo(-r * 0.6, -r * 0.8); ctx.lineTo(-r * 0.2, 0); ctx.lineTo(-r * 0.6, r * 0.8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'diamond': poly(ctx, 0, 0, r, 4, Math.PI / 4 + Math.sin(world.time * 2) * 0.15); ctx.fill(); ctx.stroke(); break;
    case 'quad': {
      ctx.fillRect(-r, -r * 0.5, r * 2, r);
      ctx.fillRect(-r * 0.5, -r, r, r * 2);
      ctx.strokeRect(-r, -r * 0.5, r * 2, r);
      ctx.strokeRect(-r * 0.5, -r, r, r * 2);
      break;
    }
    case 'octagon': poly(ctx, 0, 0, r, 8, e.angle); ctx.fill(); ctx.stroke(); break;
    case 'triprong': {
      for (let i = 0; i < 3; i += 1) {
        const a = e.angle + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(a + 0.35) * r * 0.5, Math.sin(a + 0.35) * r * 0.5);
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    }
    case 'dreadnought': {
      poly(ctx, 0, 0, r, 6, e.angle * 0.4); ctx.fill(); ctx.stroke();
      poly(ctx, 0, 0, r * 0.62, 6, -e.angle * 0.6); ctx.fillStyle = '#3A0E16'; ctx.fill(); ctx.stroke();
      break;
    }
    case 'needle': {
      // Cinder Lancer: twin-pronged needle hull with a rose optical slit.
      // Rotation is baked into the points (no ctx.rotate: the telegraph
      // drawn after this switch needs unrotated space).
      const a = Math.atan2(world.player.y - e.y, world.player.x - e.x);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = (lx, ly) => lx * ca - ly * sa;
      const py = (lx, ly) => lx * sa + ly * ca;
      ctx.beginPath();
      ctx.moveTo(px(r + 6, 0), py(r + 6, 0));
      ctx.lineTo(px(-r * 0.4, -r * 0.5), py(-r * 0.4, -r * 0.5));
      ctx.lineTo(px(-r, -r * 0.2), py(-r, -r * 0.2));
      ctx.lineTo(px(-r, r * 0.2), py(-r, r * 0.2));
      ctx.lineTo(px(-r * 0.4, r * 0.5), py(-r * 0.4, r * 0.5));
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF1C9';
      ctx.fillRect(px(2, -2), py(2, -2), r * 0.7, 4);
      break;
    }
    case 'barge': {
      // Crucible Aegis: wide hexagonal steel barge, nose toward the player.
      poly(ctx, 0, 0, r, 6, e.angle); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#F5A623';
      ctx.beginPath();
      ctx.arc(Math.cos(e.angle + Math.PI) * r * 0.55, Math.sin(e.angle + Math.PI) * r * 0.55, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'rotor': {
      // Smelter Saw-Drone: spinning circular rotor with teeth.
      ctx.rotate(e.angle * 2);
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI * 2) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4);
        ctx.lineTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
        ctx.lineTo(Math.cos(a + 0.3) * r * 0.5, Math.sin(a + 0.3) * r * 0.5);
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF1C9';
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'sower': {
      // Kiln Sower: twin-hulled barge with underside bomb bays.
      ctx.fillRect(-r, -r * 0.6, r * 0.8, r * 1.2);
      ctx.fillRect(r * 0.2, -r * 0.6, r * 0.8, r * 1.2);
      ctx.strokeRect(-r, -r * 0.6, r * 0.8, r * 1.2);
      ctx.strokeRect(r * 0.2, -r * 0.6, r * 0.8, r * 1.2);
      ctx.fillStyle = '#FF9E1B';
      for (const bx of [-r * 0.6, r * 0.6]) {
        ctx.beginPath(); ctx.arc(bx, r * 0.7, 5, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'prism': {
      // HELIOS-PRIME: massive multi-component solar core.
      const phase = e.phase || 1;
      ctx.fillStyle = body;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Phase 1 containment plates.
      if (phase === 1) {
        ctx.fillStyle = '#1C222D';
        for (let i = 0; i < 4; i += 1) {
          const a0 = e.angle * 0.4 + (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.arc(0, 0, r - 8, a0, a0 + Math.PI / 2 - 0.25);
          ctx.arc(0, 0, r - 30, a0 + Math.PI / 2 - 0.25, a0, true);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
      // Spinning 4-spoke solar prism (white-gold on the molten body so
      // the spokes read at thumbnail scale).
      ctx.strokeStyle = phase === 3 ? '#FF2E63' : '#FFF1C9';
      ctx.lineWidth = 5;
      for (let i = 0; i < 4; i += 1) {
        const a = e.angle + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
        ctx.lineTo(Math.cos(a) * (r - 18), Math.sin(a) * (r - 18));
        ctx.stroke();
      }
      ctx.strokeStyle = '#0B0D12';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r - 34, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = phase === 3 ? '#FFF1C9' : '#F5A623';
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = phase === 3 ? '#FF2E63' : '#0B0D12';
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // Boss vents.
  if (e.type === 'warden' && e.vents) {
    for (const v of e.vents) {
      const vx = Math.cos(v.angle + e.angle) * 48;
      const vy = Math.sin(v.angle + e.angle) * 48;
      ctx.fillStyle = v.broken ? '#1E2633' : '#FFD84D';
      ctx.beginPath(); ctx.arc(vx, vy, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
      if (!v.broken) {
        ctx.fillStyle = '#0B0E13';
        ctx.fillRect(vx - 6, vy - 2, 12, 4);
      }
    }
  }
  // HELIOS-PRIME shoulder turrets.
  if (e.type === 'helios' && e.turrets) {
    for (const tur of e.turrets) {
      const tx = Math.cos(tur.angle + e.angle * 0.4) * 95;
      const ty = Math.sin(tur.angle + e.angle * 0.4) * 95;
      ctx.fillStyle = tur.broken ? '#1E2633' : '#FF2E63';
      ctx.beginPath(); ctx.arc(tx, ty, 15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
      if (!tur.broken) {
        ctx.fillStyle = '#FFF1C9';
        ctx.beginPath(); ctx.arc(tx, ty, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Cinder Lancer aim / lock telegraph.
  if (e.type === 'lancer' && (e.state === 'aim' || e.state === 'lock')) {
    const lx = e.lockX * 640;
    const ly = e.lockY * 640;
    if (e.state === 'aim') {
      ctx.strokeStyle = 'rgba(255,46,99,0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Crucible Aegis frontal shield arc (130 degrees, gold rim).
  if (e.type === 'aegis') {
    const arc = e.def.shieldArc;
    ctx.strokeStyle = 'rgba(56,217,245,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 12, e.angle - arc / 2, e.angle + arc / 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56,217,245,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, e.radius + 12, e.angle - arc / 2, e.angle + arc / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#F5A623';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 12, e.angle - arc / 2, e.angle + arc / 2);
    ctx.stroke();
  }
  // Riveter aim laser telegraph.
  if (e.type === 'riveter' && e.aimT > 0) {
    ctx.strokeStyle = `rgba(255,59,78,${0.35 + 0.5 * (e.aimT / e.def.aimTime)})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(world.player.x - e.x, world.player.y - e.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Hulk ram telegraph lane.
  if (e.type === 'hulk' && e.state === 'telegraph') {
    ctx.strokeStyle = 'rgba(255,158,27,0.7)';
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(e.lockX * 420, e.lockY * 420);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // HP ticks above wounded heavies.
  if (e.maxHp >= 160 && e.hp < e.maxHp) {
    const w = e.radius * 2;
    const frac = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = '#0B0E13';
    ctx.fillRect(e.x - w / 2 - 1, e.y - e.radius - 12, w + 2, 6);
    ctx.fillStyle = frac > 0.5 ? '#34E89E' : frac > 0.25 ? '#FF9E1B' : '#FF3B4E';
    ctx.fillRect(e.x - w / 2, e.y - e.radius - 11, w * frac, 4);
  }
  // Boss HP bar across the top of the deck.
  if (e.type === 'warden') {
    const frac = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = '#0B0E13';
    ctx.fillRect(340, 70, 600, 12);
    ctx.fillStyle = '#B8293D';
    ctx.fillRect(341, 71, 598 * frac, 10);
    ctx.strokeStyle = PALETTE.edge;
    ctx.strokeRect(340, 70, 600, 12);
    text(ctx, 'FORGE-WARDEN MK.IX', 640, 64, `600 12px ${FONT_DISPLAY}`, '#FFD84D', 'center');
  }
  // HELIOS-PRIME boss bar with explicit phase-break notches at 66% / 33%.
  if (e.type === 'helios') {
    const frac = clamp(e.hp / e.maxHp, 0, 1);
    const phase = e.phase || 1;
    ctx.fillStyle = '#0B0E13';
    ctx.fillRect(340, 70, 600, 12);
    ctx.fillStyle = phase === 3 ? '#FFF1C9' : '#F5A623';
    ctx.fillRect(341, 71, 598 * frac, 10);
    ctx.strokeStyle = PALETTE.edge;
    ctx.strokeRect(340, 70, 600, 12);
    ctx.strokeStyle = '#F2F5FA';
    ctx.lineWidth = 2;
    for (const notch of [0.66, 0.33]) {
      ctx.beginPath();
      ctx.moveTo(340 + 600 * notch, 68);
      ctx.lineTo(340 + 600 * notch, 84);
      ctx.stroke();
    }
    const phaseName = phase === 1 ? 'CONTAINMENT SHELL' : phase === 2 ? 'CORONA BREACH' : 'MELTDOWN SINGULARITY';
    text(ctx, `HELIOS-PRIME // PHASE ${phase} — ${phaseName}`, 640, 64, `600 12px ${FONT_DISPLAY}`, '#FFD84D', 'center');
    if (e.exposedT > 0) {
      text(ctx, 'CORE EXPOSED x1.5!', 640, 96, `700 12px ${FONT_MONO}`, '#FF2E63', 'center');
    }
  }
}

function drawSawLinks(ctx, world) {
  // Crackling plasma tether between bonded Smelter Saw-Drone pairs.
  for (const e of world.enemies) {
    if (e.type !== 'sawdrone' || e.pairId === null) continue;
    const partner = world.enemies.find((o) => o.id === e.pairId);
    if (!partner || partner.id < e.id) continue;
    const flick = 0.6 + 0.4 * Math.sin(world.time * 18 + e.x * 0.01);
    ctx.strokeStyle = `rgba(245,166,35,${flick})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(partner.x, partner.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,241,201,0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(partner.x, partner.y);
    ctx.stroke();
  }
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const blink = p.invuln > 0 && Math.floor(world.time * 14) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (blink) ctx.globalAlpha = 0.35;
  // Thruster flame.
  const moving = Math.hypot(p.vx, p.vy) > 40;
  if (moving) {
    const a = Math.atan2(p.vy, p.vx) + Math.PI;
    ctx.fillStyle = '#FF9E1B';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a + 0.5) * 26, Math.sin(a + 0.5) * 26);
    ctx.lineTo(Math.cos(a - 0.5) * 26, Math.sin(a - 0.5) * 26);
    ctx.closePath();
    ctx.fill();
  }
  // Rig body: riveted diamond hull, cyan.
  ctx.rotate(Math.atan2(p.aimY - p.y, p.aimX - p.x));
  ctx.fillStyle = '#2CE6FF';
  ctx.strokeStyle = '#0B0E13';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(2, -12); ctx.lineTo(-16, -8); ctx.lineTo(-10, 0); ctx.lineTo(-16, 8); ctx.lineTo(2, 12);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#E8FCFF';
  ctx.beginPath(); ctx.arc(4, 0, 5, 0, Math.PI * 2); ctx.fill();
  // Gun barrel.
  ctx.fillStyle = '#181E29';
  ctx.fillRect(14, -3, 14, 6);
  // Forge attachments: extra wing cannons (Kinetic), gold heat-fins
  // (Thermal), emerald collector arc (Salvage) — visible progression.
  if ((world.upgrades.twinbore || 0) >= 2 || (world.upgrades.railbarrage || 0) >= 1) {
    ctx.fillStyle = '#38D9F5';
    ctx.fillRect(6, -18, 16, 4);
    ctx.fillRect(6, 14, 16, 4);
  }
  if ((world.upgrades.thrusters || 0) >= 1) {
    ctx.fillStyle = '#F5A623';
    ctx.beginPath();
    ctx.moveTo(-12, -8); ctx.lineTo(-22, -14); ctx.lineTo(-20, -4);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, 8); ctx.lineTo(-22, 14); ctx.lineTo(-20, 4);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Corona Ring halo (Thermal capstone): plasma ring around the rig.
  if (world.haloR > 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const pulse = 0.5 + 0.5 * Math.sin(world.time * 6);
    ctx.strokeStyle = `rgba(245,166,35,${0.35 + 0.35 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, world.haloR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F5A623';
    const ha = world.time * 2.4;
    ctx.beginPath();
    ctx.arc(Math.cos(ha) * world.haloR, Math.sin(ha) * world.haloR, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Salvage collector arc (Magnet Core): emerald sweep ring.
  if ((world.upgrades.magnet || 0) >= 1) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = 'rgba(46,229,157,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, world.time * 1.5, world.time * 1.5 + Math.PI * 1.2);
    ctx.stroke();
    ctx.restore();
  }
  // Dash cooldown arc (left) + heat arc (right) under the rig.
  const st = world.stats;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.lineWidth = 3;
  if (p.dashCd > 0) {
    ctx.strokeStyle = 'rgba(44,230,255,0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, 26, Math.PI * 0.5, Math.PI * 0.5 + Math.PI * (1 - p.dashCd / st.dashCooldown));
    ctx.stroke();
  }
  if (world.heat > 0) {
    const frac = world.heat / 100;
    ctx.strokeStyle = world.heat >= 100 ? '#FFD84D' : '#FF9E1B';
    ctx.beginPath();
    ctx.arc(0, 0, 30, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * frac);
    ctx.stroke();
  }
  ctx.restore();
  // Orbiting turret satellites.
  if (st.turrets > 0) {
    for (let i = 0; i < st.turrets; i += 1) {
      const a = p.turretAngle + (i * Math.PI * 2) / st.turrets;
      const tx = p.x + Math.cos(a) * 44;
      const ty = p.y + Math.sin(a) * 44;
      ctx.fillStyle = '#FFD84D';
      ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0B0E13'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  // Crosshair at the aim point (live play only — not over menus).
  if (world.state === 'play' || world.state === 'title') {
    ctx.save();
    ctx.translate(p.aimX, p.aimY);
    ctx.strokeStyle = '#E8FCFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * 12, dy * 12);
      ctx.lineTo(dx * 17, dy * 17);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBullets(ctx, world) {
  for (const b of world.pbullets) {
    ctx.fillStyle = b.reflected ? '#2CE6FF' : '#FFD84D';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius + 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of world.ebullets) {
    ctx.fillStyle = '#FF3B4E';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius + 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius - 1, 0, Math.PI * 2); ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.life * 9);
    ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    text(ctx, f.text, f.x, f.y, `700 15px ${FONT_MONO}`, f.color, 'center');
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world) {
  // Top telemetry rail.
  ctx.fillStyle = PALETTE.rail;
  ctx.fillRect(0, 0, 1280, 64);
  ctx.strokeStyle = PALETTE.edge;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(1280, 64); ctx.stroke();
  // Left: hull plates.
  text(ctx, 'HULL', 24, 16, `600 11px ${FONT_DISPLAY}`, PALETTE.muted);
  for (let i = 0; i < world.stats.maxArmor; i += 1) {
    const x = 24 + i * 26;
    ctx.fillStyle = i < world.armor ? '#34E89E' : '#1E2633';
    ctx.strokeStyle = PALETTE.edge;
    rr(ctx, x, 24, 22, 16, 3); ctx.fill(); ctx.stroke();
  }
  const sectorDef = SECTORS[Math.min(world.sector, SECTORS.length) - 1];
  text(ctx, sectorDef.name, 24, 56, `600 12px ${FONT_DISPLAY}`, PALETTE.ink);
  // Wave progress: enemies remaining.
  const remaining = world.enemies.length + world.spawnQueue.length;
  const total = world.enemies.length + world.spawnQueue.length + world.sectorKills;
  text(ctx, `HOSTILES ${remaining}`, 300, 30, `600 12px ${FONT_MONO}`, remaining === 0 ? '#34E89E' : '#FF3B4E');
  ctx.fillStyle = '#1E2633';
  ctx.fillRect(300, 38, 140, 6);
  if (total > 0) {
    ctx.fillStyle = '#2CE6FF';
    ctx.fillRect(300, 38, 140 * (1 - remaining / total), 6);
  }
  // Center: score + Heat Multiplier ladder (x1 -> x2 -> x3 -> x4 -> x6 -> x8).
  const multColor = world.mult >= 8 ? '#FFD84D' : world.mult >= 4 ? '#2CE6FF' : PALETTE.ink;
  text(ctx, pad(world.score, 6), 640, 36, `700 32px ${FONT_MONO}`, PALETTE.ink, 'center');
  text(ctx, `x${world.mult.toFixed(1)}${world.mult >= 8 ? ' OVERDRIVE' : ''}`, 640, 56, `700 13px ${FONT_MONO}`, multColor, 'center');
  // Multiplier decay ring (window grows with Combo Stabilizer).
  if (world.mult > 1) {
    ctx.strokeStyle = multColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(760, 32, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(world.multTimer / world.stats.decaySeconds, 0, 1));
    ctx.stroke();
  }
  // Kill-streak callout badge under the Heat gauge, clear of the boss bar
  // (5 IGNITED / 10 WHITE HOT / 20 SOLAR FLARE / 35 SUPERNOVA).
  const streak = streakLabel(world.combo);
  if (world.combo >= 5 && streak) {
    ctx.fillStyle = 'rgba(255,216,77,0.14)';
    ctx.strokeStyle = '#FFD84D';
    ctx.lineWidth = 1;
    const label = `${world.combo} STREAK // ${streak}`;
    const w = 12 + label.length * 8.4;
    rr(ctx, 1256 - w, 68, w, 22, 4); ctx.fill(); ctx.stroke();
    text(ctx, label, 1256 - w / 2, 84, `700 12px ${FONT_MONO}`, '#FFD84D', 'center');
  }
  // Right: shards + heat.
  text(ctx, `SLAG ${fmt(world.shards)}`, 1256, 22, `600 13px ${FONT_MONO}`, '#FF9E1B', 'right');
  const heatFrac = world.heat / 100;
  ctx.fillStyle = '#1E2633';
  ctx.fillRect(1080, 30, 176, 10);
  ctx.fillStyle = world.heat >= 100 ? '#FFD84D' : '#FF9E1B';
  ctx.fillRect(1080, 30, 176 * heatFrac, 10);
  ctx.strokeStyle = PALETTE.edge;
  ctx.strokeRect(1080, 30, 176, 10);
  text(ctx, world.heat >= 100 ? 'MELTDOWN READY [SHIFT]' : `HEAT ${Math.floor(world.heat)}%`, 1256, 56, `600 11px ${FONT_MONO}`, world.heat >= 100 ? '#FFD84D' : PALETTE.muted, 'right');
  // Bottom loadout dock.
  ctx.fillStyle = PALETTE.rail;
  ctx.fillRect(0, 648, 1280, 72);
  ctx.strokeStyle = PALETTE.edge;
  ctx.beginPath(); ctx.moveTo(0, 648); ctx.lineTo(1280, 648); ctx.stroke();
  // Upgrade sockets (15 Forge nodes): tight pitch so the combo ticker fits.
  text(ctx, 'LOADOUT', 24, 664, `600 11px ${FONT_DISPLAY}`, PALETTE.muted);
  UPGRADES.forEach((u, i) => {
    const tier = world.upgrades[u.id] || 0;
    const x = 24 + i * 28;
    ctx.fillStyle = tier > 0 ? '#2CE6FF' : '#1E2633';
    ctx.strokeStyle = PALETTE.edge;
    rr(ctx, x, 670, 26, 26, 4); ctx.fill(); ctx.stroke();
    text(ctx, u.name.slice(0, 2), x + 13, 688, `700 11px ${FONT_DISPLAY}`, tier > 0 ? '#0B0E13' : PALETTE.muted, 'center', 'middle');
    for (let t = 0; t < 3; t += 1) {
      ctx.fillStyle = t < tier ? '#FFD84D' : '#303B4D';
      ctx.fillRect(x + 4 + t * 7, 700, 5, 3);
    }
  });
  // Combo feed ticker.
  const feed = world.combo >= 5
    ? `${world.combo}-CHAIN  |  PEAK ${world.peakCombo}  |  PARRIES ${world.parries}  |  TETHERS ${world.tethers.length}/${world.stats.tetherMax}`
    : `TETHERS ${world.tethers.length}/${world.stats.tetherMax}  |  DASH ${world.player.dashCd <= 0 ? 'READY' : 'CHARGING'}  |  KILLS ${world.kills}`;
  text(ctx, feed, 640, 682, `600 13px ${FONT_MONO}`, PALETTE.muted, 'center');
  // Rank meter.
  const grade = RANKS.reduce((g, r) => (world.score >= r.min ? r.grade : g), 'D');
  const nextRank = RANKS.find((r) => r.min > world.score);
  text(ctx, `RANK ${grade}${nextRank ? `  → ${nextRank.grade} @ ${fmt(nextRank.min)}` : '  · MAX'}`, 1256, 682, `700 14px ${FONT_MONO}`, grade === 'S' || grade === 'S+' ? '#FFD84D' : PALETTE.ink, 'right');
  // Sector tag bottom-left under dock? Wave number is shown in the top rail sector name; add explicit wave.
  text(ctx, `WAVE ${world.sector}`, 24, 640, `600 11px ${FONT_MONO}`, PALETTE.muted);
}

function drawTitle(ctx, world) {
  // Left dossier card over the live attract-mode deck.
  ctx.fillStyle = 'rgba(20,25,34,0.88)';
  ctx.fillRect(60, 110, 460, 500);
  ctx.strokeStyle = PALETTE.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(60, 110, 460, 500);
  text(ctx, 'ORBITAL FOUNDRY // HELIOS-V', 84, 146, `600 12px ${FONT_DISPLAY}`, '#FF9E1B');
  text(ctx, `BEST: ${fmt(world.best)} // ${rankFor(world.best)}-RANK`, 496, 146, `600 12px ${FONT_MONO}`, PALETTE.muted, 'right');
  text(ctx, 'KILN-9', 84, 216, `700 52px ${FONT_DISPLAY}`, PALETTE.ink);
  text(ctx, 'HELIOS BREAKER', 84, 246, `600 20px ${FONT_DISPLAY}`, '#FF9E1B');
  ctx.fillStyle = '#F5A623';
  rr(ctx, 84, 256, 210, 22, 3); ctx.fill();
  text(ctx, 'V2: CORONA OVERDRIVE', 189, 272, `700 11px ${FONT_DISPLAY}`, '#0B0D12', 'center', 'middle');
  text(ctx, 'Pilot salvage-rig RIVET-04 across a runaway orbital', 84, 296, `500 13px ${FONT_DISPLAY}`, PALETTE.muted);
  text(ctx, 'slag-foundry. Dash, parry, weave Flux Tethers,', 84, 316, `500 13px ${FONT_DISPLAY}`, PALETTE.muted);
  text(ctx, 'overcook the rogue drones — and break HELIOS-PRIME.', 84, 336, `500 13px ${FONT_DISPLAY}`, PALETTE.muted);
  // Deploy CTA.
  ctx.fillStyle = '#FF9E1B';
  rr(ctx, 84, 356, 260, 48, 4); ctx.fill();
  text(ctx, 'DEPLOY RIG  [ENTER]', 214, 386, `700 17px ${FONT_DISPLAY}`, '#0B0E13', 'center', 'middle');
  // Modes.
  const modes = ['STANDARD RUN · 14 SECTORS', 'INNER CRUCIBLE · SECTORS 11–14', 'DAILY SEED · FAIR SCORE'];
  modes.forEach((m, i) => {
    const y = 428 + i * 30;
    ctx.fillStyle = i === 0 ? '#2CE6FF' : '#1E2633';
    ctx.strokeStyle = PALETTE.edge;
    rr(ctx, 84, y, 412, 24, 3); ctx.fill(); ctx.stroke();
    text(ctx, m, 96, y + 16, `600 12px ${FONT_DISPLAY}`, i === 0 ? '#0B0E13' : PALETTE.ink);
  });
  // Controls.
  text(ctx, '[WASD] GLIDE    [LMB] RIVETS    [RMB/SPACE] DASH + TETHER    [SHIFT] MELTDOWN', 84, 546, `600 12px ${FONT_MONO}`, PALETTE.muted);
  text(ctx, '14 SECTORS · 12 ENEMY CLASSES + HELIOS-PRIME · FORGE MATRIX 15 NODES', 84, 572, `600 11px ${FONT_MONO}`, PALETTE.muted);
  text(ctx, 'CLICK DEPLOY OR PRESS ENTER — ?seed=N FOR A FIXED RUN', 84, 596, `600 11px ${FONT_MONO}`, '#8B99AE');
}

/** Forge Matrix node layout: 3 color-coded lanes, root -> mids -> capstone.
 * Nodes sharing a (branch, tier) stack around the lane center so no two
 * boxes ever overlap (Salvage has twin tier-1 and twin tier-2 nodes). */
function forgeLayout() {
  const lanes = { kinetic: 200, thermal: 312, salvage: 424 };
  const cols = { 0: 110, 1: 320, 2: 530, 3: 730 };
  const groups = {};
  for (const n of FORGE_NODES) {
    const k = `${n.branch}:${n.tier}`;
    (groups[k] = groups[k] || []).push(n);
  }
  const pos = {};
  for (const n of FORGE_NODES) {
    const g = groups[`${n.branch}:${n.tier}`];
    const y = lanes[n.branch] + (g.length === 2 ? (g.indexOf(n) === 0 ? -26 : 26) : 0);
    pos[n.id] = { x: cols[n.tier], y, w: 170, h: 52 };
  }
  return pos;
}

function drawUpgradeBay(ctx, world) {
  ctx.fillStyle = 'rgba(11,14,19,0.82)';
  ctx.fillRect(0, 64, 1280, 584);
  const grade = rankFor(world.score);
  text(ctx, `FORGE MATRIX // SECTOR ${pad(world.sector, 2)} CLEARED — GRADE: ${grade}`, 40, 108, `700 22px ${FONT_DISPLAY}`, '#FFD84D');
  text(ctx, `SCRAP ${fmt(world.shards)}`, 1240, 108, `600 16px ${FONT_MONO}`, '#FF9E1B', 'right');
  text(ctx, 'Install nodes to rebuild the rig — [1] [2] [3] buy the highlighted offers', 40, 132, `600 12px ${FONT_MONO}`, PALETTE.muted);

  const pos = forgeLayout();
  const offered = new Set(world.offer.map((u) => u.id));
  const offerKey = {};
  world.offer.forEach((u, i) => { offerKey[u.id] = i + 1; });
  // Dependency bus lines.
  for (const n of FORGE_NODES) {
    if (!n.parent) continue;
    const a = pos[n.parent];
    const b = pos[n.id];
    const owned = (world.upgrades[n.parent] || 0) >= 1;
    ctx.strokeStyle = owned ? '#8E9CB0' : '#2E3747';
    ctx.lineWidth = 2;
    ctx.setLineDash(owned ? [] : [5, 5]);
    ctx.beginPath();
    ctx.moveTo(a.x + a.w, a.y + a.h / 2);
    ctx.lineTo(b.x, b.y + b.h / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Lane labels.
  for (const [branch, y] of Object.entries({ kinetic: 200, thermal: 312, salvage: 424 })) {
    text(ctx, BRANCHES[branch].name, 40, y - 52, `600 11px ${FONT_DISPLAY}`, BRANCHES[branch].color);
  }
  // Nodes as octagonal circuit modules with rank pips.
  for (const n of FORGE_NODES) {
    const p = pos[n.id];
    const tier = world.upgrades[n.id] || 0;
    const maxRank = n.cost.length;
    const isOffer = offered.has(n.id);
    const cost = n.cost[tier];
    const afford = cost !== undefined && world.shards >= cost;
    const branchColor = BRANCHES[n.branch].color;
    ctx.fillStyle = tier > 0 ? branchColor : '#181E29';
    ctx.strokeStyle = isOffer ? '#FFD84D' : tier > 0 ? branchColor : '#2E3747';
    ctx.lineWidth = isOffer ? 2.5 : 1.5;
    if (tier === 0 && !isOffer) ctx.setLineDash([5, 4]);
    rr(ctx, p.x, p.y, p.w, p.h, 6); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    const ink = tier > 0 ? '#0B0D12' : PALETTE.ink;
    text(ctx, isOffer ? `[${offerKey[n.id]}] ${n.name}` : n.name, p.x + 10, p.y + 20, `700 12px ${FONT_DISPLAY}`, ink);
    text(ctx, tier > 0 ? `RANK ${tier}/${maxRank}` : cost !== undefined ? `${fmt(cost)} SCRAP` : 'MAXED', p.x + 10, p.y + 38, `600 11px ${FONT_MONO}`, tier > 0 ? '#0B0D12' : afford ? '#FFD84D' : PALETTE.muted);
    for (let t = 0; t < maxRank; t += 1) {
      ctx.fillStyle = t < tier ? '#0B0D12' : '#303B4D';
      ctx.fillRect(p.x + 10 + t * 10, p.y + p.h - 10, 8, 4);
    }
  }
  // Inspector panel: the first offered node (or the first root when none).
  const focus = world.offer[0] || FORGE_NODES[0];
  const fTier = world.upgrades[focus.id] || 0;
  const fCost = focus.cost[fTier];
  const ix = 940;
  ctx.fillStyle = '#181E29';
  ctx.strokeStyle = BRANCHES[focus.branch].color;
  ctx.lineWidth = 1.5;
  rr(ctx, ix, 160, 300, 250, 6); ctx.fill(); ctx.stroke();
  text(ctx, BRANCHES[focus.branch].name, ix + 16, 190, `600 11px ${FONT_DISPLAY}`, BRANCHES[focus.branch].color);
  text(ctx, focus.name, ix + 16, 220, `700 16px ${FONT_DISPLAY}`, PALETTE.ink);
  text(ctx, `RANK ${fTier} / ${focus.cost.length}${focus.tier === 3 ? ' · CAPSTONE' : ''}`, ix + 16, 244, `600 12px ${FONT_MONO}`, '#FFD84D');
  const words = focus.desc.split(' ');
  let line = '';
  let ly = 272;
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 30) {
      text(ctx, line.trim(), ix + 16, ly, `500 13px ${FONT_DISPLAY}`, PALETTE.muted);
      line = w;
      ly += 20;
    } else line += ' ' + w;
  }
  if (line.trim()) text(ctx, line.trim(), ix + 16, ly, `500 13px ${FONT_DISPLAY}`, PALETTE.muted);
  if (fCost !== undefined) {
    ctx.fillStyle = world.shards >= fCost ? '#FF9E1B' : '#1E2633';
    rr(ctx, ix + 16, 340, 268, 40, 4); ctx.fill();
    text(ctx, `INSTALL [${offerKey[focus.id] || 1}] — ${fmt(fCost)} SCRAP`, ix + 150, 365, `700 14px ${FONT_MONO}`, world.shards >= fCost ? '#0B0E13' : PALETTE.muted, 'center', 'middle');
  } else {
    text(ctx, 'MAX RANK INSTALLED', ix + 150, 360, `700 13px ${FONT_MONO}`, '#34E89E', 'center');
  }
  // Ship preview note: installed hardware is drawn on the rig in play.
  text(ctx, 'Installed nodes add visible hardware to the rig:', ix + 16, 402, `500 11px ${FONT_DISPLAY}`, PALETTE.muted);
  // Bottom action bar.
  text(ctx, 'REROLL BAY (40 SHARDS) [R]      EMERGENCY HULL WELD (+1 ARMOR, 90 SHARDS) [H]', 40, 512, `600 13px ${FONT_MONO}`, PALETTE.muted);
  ctx.fillStyle = '#FF9E1B';
  rr(ctx, 940, 520, 300, 48, 4); ctx.fill();
  text(ctx, `DEPLOY TO SECTOR ${pad(world.sector + 1, 2)}  [SPACE]`, 1090, 550, `700 16px ${FONT_DISPLAY}`, '#0B0E13', 'center', 'middle');
}

function drawOver(ctx, world) {
  ctx.fillStyle = 'rgba(11,14,19,0.78)';
  ctx.fillRect(0, 64, 1280, 584);
  const isHeliosWin = world.victory && world.sector >= 14;
  const title = isHeliosWin
    ? 'HELIOS BROKEN // CRUCIBLE NEUTRALIZED'
    : world.victory ? 'KILN BREAKER — HELIOS-V RECLAIMED' : 'RIG SHATTERED — SHIFT DEBRIEF';
  text(ctx, title, 640, 140, `700 30px ${FONT_DISPLAY}`, world.victory ? '#FFD84D' : '#FF3B4E', 'center');
  text(ctx, `FINAL GRADE  ${world.grade}`, 640, 190, `700 22px ${FONT_DISPLAY}`, '#FFD84D', 'center');
  text(ctx, fmt(world.score), 640, 252, `700 52px ${FONT_MONO}`, PALETTE.ink, 'center');
  text(ctx, `SECTOR ${pad(world.sector, 2)}  ·  RUN TIME ${fmt(world.runTime)}s  ·  ${world.victory ? 'SECTOR ' + pad(world.sector, 2) + ' CLEARED' : 'SECTOR ' + pad(world.sector, 2) + ' REACHED'}`, 640, 286, `600 14px ${FONT_MONO}`, PALETTE.muted, 'center');
  // Four telemetry tiles.
  const tiles = [
    { label: 'PEAK MULTIPLIER', value: `x${world.mult.toFixed(1)}`, sub: `${world.peakCombo}-CHAIN PEAK` },
    { label: 'COMBAT MASTERY', value: `${world.parries} PARRIES`, sub: `${world.overcookedKills} OVERCOOKED · ${world.triangles} TRIANGLES` },
    { label: 'BUILD', value: `${Object.values(world.upgrades).reduce((a, b) => a + b, 0)} UPGRADES`, sub: Object.keys(world.upgrades).map((k) => `${k.toUpperCase().slice(0, 4)} ${world.upgrades[k]}`).join('  ') || 'NO UPGRADES BOUGHT' },
    { label: 'HARVEST', value: `${fmt(world.shards)} SHARDS`, sub: `${world.kills} KILLS · ${world.ventsBroken} VENTS BROKEN` },
  ];
  tiles.forEach((t, i) => {
    const x = 180 + i * 250;
    ctx.fillStyle = '#181E29';
    ctx.strokeStyle = PALETTE.edge;
    rr(ctx, x, 320, 230, 110, 6); ctx.fill(); ctx.stroke();
    text(ctx, t.label, x + 16, 348, `600 11px ${FONT_DISPLAY}`, PALETTE.muted);
    text(ctx, t.value, x + 16, 380, `700 17px ${FONT_MONO}`, PALETTE.ink);
    text(ctx, t.sub.slice(0, 30), x + 16, 406, `500 11px ${FONT_MONO}`, PALETTE.muted);
  });
  // Next-goal teaser.
  if (isHeliosWin) {
    text(ctx, 'ENDLESS OVERDRIVE UNLOCKED — SECTORS 11–14 LOOP AT RISING DENSITY [ENTER]', 640, 472, `600 13px ${FONT_MONO}`, '#2EE59D', 'center');
    ctx.fillStyle = '#1E2633';
    ctx.fillRect(440, 486, 400, 8);
    ctx.fillStyle = '#FFD84D';
    ctx.fillRect(440, 486, 400, 8);
  } else {
    const need = Math.max(0, 25 - world.parries);
    text(ctx, `NEXT GOAL — MIRROR MASTER: ${world.parries}/25 PARRY-REFLECT KILLS — ${need} MORE TO UNLOCK +15% SCORE MUTATOR`, 640, 472, `600 13px ${FONT_MONO}`, '#2CE6FF', 'center');
    ctx.fillStyle = '#1E2633';
    ctx.fillRect(440, 486, 400, 8);
    ctx.fillStyle = '#2CE6FF';
    ctx.fillRect(440, 486, 400 * clamp(world.parries / 25, 0, 1), 8);
  }
  // Actions.
  ctx.fillStyle = '#FF9E1B';
  rr(ctx, 440, 520, 400, 48, 4); ctx.fill();
  text(ctx, 'REDEPLOY IMMEDIATELY  [R / ENTER]', 640, 550, `700 16px ${FONT_DISPLAY}`, '#0B0E13', 'center', 'middle');
  text(ctx, 'TITLE SCREEN [T]  ·  DAILY SEED [D]', 640, 596, `600 12px ${FONT_MONO}`, PALETTE.muted, 'center');
}

/** Draw one frame of the game for the given screen. */
export function render(ctx, world, screen) {
  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawDeck(ctx, world);
  drawCrucible(ctx, world);
  drawTethers(ctx, world);
  drawHazards(ctx, world);
  drawDrops(ctx, world);
  for (const e of world.enemies) drawEnemy(ctx, world, e);
  drawSawLinks(ctx, world);
  drawBullets(ctx, world);
  drawPlayer(ctx, world);
  drawParticles(ctx, world);
  drawHud(ctx, world);
  if (screen === SCREEN_TITLE || world.state === 'title') drawTitle(ctx, world);
  if (world.state === 'upgrade') drawUpgradeBay(ctx, world);
  if (world.state === 'over') drawOver(ctx, world);
}
