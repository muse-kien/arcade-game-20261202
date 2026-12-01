// Seeded PRNG (mulberry32) plus small deterministic helpers. The same seed
// always produces the same stream, which is what makes replays, demo frames
// and the ?seed= hook reproducible. Game logic never calls Math.random().

export function createRandom(seed) {
  let a = (seed | 0) >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Float in [min, max) from the seeded stream. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Integer in [min, max] from the seeded stream. */
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of an array from the seeded stream. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/** True with probability p, from the seeded stream. */
export function chance(rng, p) {
  return rng() < p;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Distance from point (px,py) to segment (x1,y1)-(x2,y2). */
export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.sqrt(dist2(px, py, cx, cy));
}

/** True when point (px,py) lies inside triangle (ax,ay)(bx,by)(cx,cy). */
export function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (d === 0) return false;
  const s = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / d;
  const t = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / d;
  return s >= 0 && t >= 0 && s + t <= 1;
}
