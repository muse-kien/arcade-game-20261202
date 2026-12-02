// KILN-9: HELIOS BREAKER — CORONA OVERDRIVE (v2) — tuning, palette,
// enemy and sector tables. Every number that shapes play lives here so
// the game can be balanced without touching the simulation code.

export const FIELD = { width: 1280, height: 720 };
export const DECK = { x: 80, y: 64, width: 1120, height: 584 };
export const STEP = 1 / 60;

export const PALETTE = {
  void: '#0B0D12',
  deck: '#141922',
  grate: '#1E2633',
  rail: '#181E29',
  edge: '#303B4D',
  muted: '#8B99AE',
  ink: '#F2F5FA',
  cyan: '#2CE6FF',
  cyanBright: '#38D9F5',
  cyanWhite: '#E8FCFF',
  amber: '#FF9E1B',
  gold: '#FFD84D',
  goldMolten: '#F5A623',
  crimson: '#FF3B4E',
  oxide: '#B8293D',
  violet: '#C65BFF',
  mint: '#34E89E',
  emerald: '#2EE59D',
  rose: '#FF2E63',
  whiteHot: '#FFF1C9',
  overdrive: '#FFB800',
  hazard: '#FF4D2E',
};

// Player base stats. Upgrades modify a copy of these at run time.
export const PLAYER_BASE = {
  radius: 16,
  speed: 340,
  fireInterval: 1 / 7.5,
  bulletSpeed: 920,
  bulletDamage: 25,
  bulletRadius: 4,
  maxArmor: 5,
  dashDistance: 220,
  dashTime: 0.14,
  dashCooldown: 1.6,
  tetherMax: 3,
  tetherLife: 3.5,
  magnetRadius: 70,
  streams: 1,
  pierce: 0,
  ricochet: 0,
};

export const MULT = {
  kill: 0.2,
  overcook: 0.5,
  parry: 1.0,
  triangle: 1.5,
  vent: 2.0,
  max: 12,
  decaySeconds: 4.5,
  // Visible Heat Multiplier ladder (v2 spec): kills climb one rung.
  tiers: [1, 2, 3, 4, 6, 8],
  grazeDist: 28,
  grazeScore: 50,
  grazeTime: 0.6,
};

// Kill-streak callouts shown beside the multiplier gauge.
export const STREAKS = [
  { at: 5, label: 'IGNITED' },
  { at: 10, label: 'WHITE HOT' },
  { at: 20, label: 'SOLAR FLARE' },
  { at: 35, label: 'SUPERNOVA' },
];

// Enemy roster. hp / speed / score / shards follow the design spec.
export const ENEMIES = {
  mite: {
    name: 'Soot-Mite', shape: 'triangle', hp: 25, speed: 210, radius: 13,
    score: 100, shards: 1, damage: 1, color: '#FF9E1B', behavior: 'chase',
  },
  riveter: {
    name: 'Riveter Drone', shape: 'hex', hp: 60, speed: 145, radius: 17,
    score: 250, shards: 2, damage: 1, color: '#FF3B4E', behavior: 'shooter',
    fireInterval: 2.2, bulletSpeed: 480, aimTime: 0.65, range: 420,
  },
  hulk: {
    name: 'Bellows Hulk', shape: 'trapezoid', hp: 180, speed: 95, radius: 26,
    score: 450, shards: 4, damage: 1, color: '#B8293D', behavior: 'rammer',
  },
  wasp: {
    name: 'Crucible Wasp', shape: 'chevron', hp: 75, speed: 260, radius: 14,
    score: 350, shards: 3, damage: 1, color: '#FF3B4E', behavior: 'flanker',
    fireInterval: 2.4, bulletSpeed: 390, orbit: 240,
  },
  pylon: {
    name: 'Arc-Pylon', shape: 'diamond', hp: 110, speed: 0, radius: 18,
    score: 400, shards: 3, damage: 1, color: '#C65BFF', behavior: 'turret',
    fireInterval: 3.0, bulletSpeed: 420, range: 380,
  },
  mortar: {
    name: 'Slag Mortar', shape: 'quad', hp: 160, speed: 80, radius: 22,
    score: 600, shards: 5, damage: 1, color: '#B8293D', behavior: 'mortar',
    fireInterval: 3.2, bulletSpeed: 300, range: 560,
  },
  kiln: {
    name: 'Mirror-Kiln', shape: 'octagon', hp: 210, speed: 120, radius: 24,
    score: 750, shards: 6, damage: 1, color: '#C65BFF', behavior: 'reflector',
    fireInterval: 2.8, bulletSpeed: 440, range: 460,
  },
  weaver: {
    name: 'Overclock Weaver', shape: 'triprong', hp: 190, speed: 150, radius: 20,
    score: 850, shards: 7, damage: 1, color: '#FFD84D', behavior: 'weaver',
    fireInterval: 3.4, bulletSpeed: 400, range: 420,
  },
  // ---- v2: Inner Crucible enemies ----
  lancer: {
    name: 'Cinder Lancer', shape: 'needle', hp: 90, speed: 170, radius: 15,
    score: 500, shards: 4, damage: 1, color: '#FF2E63', behavior: 'lancer',
    fireInterval: 3.4, bulletSpeed: 1150, aimTime: 0.9, lockTime: 0.3, range: 640,
  },
  aegis: {
    name: 'Crucible Aegis', shape: 'barge', hp: 320, speed: 55, radius: 30,
    score: 900, shards: 8, damage: 1, color: '#F5A623', behavior: 'aegis',
    shieldArc: (130 * Math.PI) / 180, rearMult: 2,
  },
  sawdrone: {
    name: 'Smelter Saw-Drone', shape: 'rotor', hp: 70, speed: 200, radius: 14,
    score: 450, shards: 3, damage: 1, color: '#F5A623', behavior: 'saw',
    orbit: 90, sweepSpeed: 1.4, chainRadius: 150, chainDamage: 120,
  },
  sower: {
    name: 'Kiln Sower', shape: 'sower', hp: 240, speed: 70, radius: 26,
    score: 800, shards: 6, damage: 1, color: '#B8293D', behavior: 'sower',
    fireInterval: 2.6, mineArm: 1.0, mineLife: 6, mineRadius: 110, mineDamage: 1,
  },
  warden: {
    name: 'FORGE-WARDEN MK.IX', shape: 'dreadnought', hp: 1800, speed: 110, radius: 64,
    score: 5000, shards: 35, damage: 2, color: '#B8293D', behavior: 'boss',
    fireInterval: 2.6, bulletSpeed: 360, ventHp: 250,
  },
  // ---- v2: final boss, Sector 14 ----
  helios: {
    name: 'HELIOS-PRIME', shape: 'prism', hp: 5200, speed: 60, radius: 110,
    score: 25000, shards: 120, damage: 2, color: '#F5A623', behavior: 'helios',
    fireInterval: 2.4, bulletSpeed: 380, turretHp: 320, phase2At: 0.66, phase3At: 0.33,
  },
};

// Elites pay +30% Scrap with the Scrap Refinery node.
export const ELITE_TYPES = new Set([
  'hulk', 'mortar', 'kiln', 'weaver', 'aegis', 'sower', 'warden', 'helios',
]);

// Fourteen named sectors. Each entry is { type, count } spawn orders.
export const SECTORS = [
  { name: 'SECTOR 01 // INTAKE GRATE', bonus: 1000, spawn: [{ type: 'mite', count: 18 }, { type: 'riveter', count: 4 }] },
  { name: 'SECTOR 02 // SLAG TROUGH', bonus: 1500, spawn: [{ type: 'mite', count: 22 }, { type: 'riveter', count: 6 }, { type: 'hulk', count: 3 }] },
  { name: 'SECTOR 03 // VOLTAIC BUSBAR', bonus: 2200, spawn: [{ type: 'mite', count: 16 }, { type: 'riveter', count: 6 }, { type: 'pylon', count: 4 }, { type: 'hulk', count: 2 }] },
  { name: 'SECTOR 04 // COOLING FLUE', bonus: 3000, spawn: [{ type: 'mite', count: 18 }, { type: 'wasp', count: 8 }, { type: 'riveter', count: 5 }, { type: 'hulk', count: 3 }] },
  { name: 'SECTOR 05 // PRIMARY CRUCIBLE', bonus: 5000, boss: true, spawn: [{ type: 'warden', count: 1 }, { type: 'mite', count: 6 }, { type: 'riveter', count: 4 }] },
  { name: 'SECTOR 06 // MAGNETIZER DECK', bonus: 4500, spawn: [{ type: 'mite', count: 20 }, { type: 'mortar', count: 4 }, { type: 'wasp', count: 6 }] },
  { name: 'SECTOR 07 // ANNEALING CHAMBER', bonus: 5500, spawn: [{ type: 'riveter', count: 14 }, { type: 'kiln', count: 5 }, { type: 'mortar', count: 4 }, { type: 'hulk', count: 4 }] },
  { name: 'SECTOR 08 // OVERCLOCK FOUNDRY', bonus: 6800, spawn: [{ type: 'mite', count: 24 }, { type: 'weaver', count: 5 }, { type: 'wasp', count: 6 }, { type: 'kiln', count: 4 }, { type: 'pylon', count: 4 }] },
  { name: 'SECTOR 09 // WHITE-DWARF CORE', bonus: 8500, spawn: [{ type: 'mite', count: 24 }, { type: 'riveter', count: 10 }, { type: 'wasp', count: 8 }, { type: 'hulk', count: 6 }, { type: 'kiln', count: 4 }, { type: 'weaver', count: 6 }] },
  { name: 'SECTOR 10 // KILN-9 MELTDOWN', bonus: 25000, boss: true, spawn: [{ type: 'warden', count: 1 }, { type: 'weaver', count: 4 }, { type: 'wasp', count: 8 }] },
  // ---- v2: Inner Crucible ----
  { name: 'SECTOR 11 // SLAG CONVEYOR', bonus: 9000, hazard: 'conveyor', spawn: [{ type: 'mite', count: 16 }, { type: 'lancer', count: 4 }, { type: 'aegis', count: 2 }, { type: 'sower', count: 2 }, { type: 'riveter', count: 6 }] },
  { name: 'SECTOR 12 // MAGNETIC INDUCTION RINGS', bonus: 11000, hazard: 'coils', spawn: [{ type: 'sawdrone', count: 4 }, { type: 'lancer', count: 4 }, { type: 'weaver', count: 4 }, { type: 'wasp', count: 6 }, { type: 'mite', count: 16 }] },
  { name: 'SECTOR 13 // FLARE VENTILATION SHAFT', bonus: 14000, hazard: 'vents', spawn: [{ type: 'sower', count: 4 }, { type: 'aegis', count: 3 }, { type: 'lancer', count: 4 }, { type: 'kiln', count: 4 }, { type: 'mortar', count: 4 }, { type: 'mite', count: 18 }] },
  { name: 'SECTOR 14 // THE HELIOS CRUCIBLE', bonus: 50000, boss: true, hazard: 'crucible', spawn: [{ type: 'helios', count: 1 }, { type: 'sawdrone', count: 2 }, { type: 'lancer', count: 2 }, { type: 'mite', count: 6 }] },
];

// FORGE MATRIX — the v2 upgrade tree: 3 branches x 5 nodes.
// root (tier 0) -> 2 mid nodes -> 1 mid node -> capstone.
// cost[tier] buys tier+1; max rank = cost.length. `parent` must be owned
// (rank >= 1) before the node can be offered.
export const FORGE_NODES = [
  // Branch 1: KINETIC ORDNANCE (cyan)
  { id: 'twinbore', branch: 'kinetic', tier: 0, parent: null, name: 'TWIN VULCAN', desc: 'Faster fire rate, +1 parallel rivet stream per rank', cost: [90, 180, 315], icon: 'twin' },
  { id: 'piercing', branch: 'kinetic', tier: 1, parent: 'twinbore', name: 'PIERCING SLUGS', desc: 'Shots pass through +1 target, bypass Aegis shields', cost: [135, 255], icon: 'pier' },
  { id: 'ricochet', branch: 'kinetic', tier: 1, parent: 'twinbore', name: 'SPLIT RICOCHET', desc: 'Side bolts bounce once off arena walls', cost: [120, 240], icon: 'rico' },
  { id: 'heavybore', branch: 'kinetic', tier: 2, parent: 'piercing', name: 'HEAVY BORE', desc: 'Wider projectiles, +25% damage, bigger knockback', cost: [150, 285], icon: 'bore' },
  { id: 'railbarrage', branch: 'kinetic', tier: 3, parent: 'heavybore', name: 'RAIL-BARRAGE', desc: 'CAPSTONE: every 5th shot fires a plasma lance', cost: [280], icon: 'rail' },
  // Branch 2: THERMAL REACTOR (gold)
  { id: 'thrusters', branch: 'thermal', tier: 0, parent: null, name: 'THRUSTER OVERCLOCK', desc: '+12% glide speed, -0.25s dash cooldown', cost: [70, 135, 225], icon: 'vane' },
  { id: 'phasedash', branch: 'thermal', tier: 1, parent: 'thrusters', name: 'PHASE DASH', desc: 'Shorter dash cooldown, longer invulnerability trail', cost: [115, 225], icon: 'phas' },
  { id: 'dashnova', branch: 'thermal', tier: 2, parent: 'phasedash', name: 'DASH NOVA', desc: 'Dashing releases a scorching ring that clears bullets', cost: [135, 270], icon: 'nova' },
  { id: 'overheat', branch: 'thermal', tier: 1, parent: 'thrusters', name: 'OVERHEAT VENT', desc: 'Rapid firing charges a burst shockwave on kill', cost: [130, 255], icon: 'vent' },
  { id: 'coronaring', branch: 'thermal', tier: 3, parent: 'overheat', name: 'CORONA RING', desc: 'CAPSTONE: orbiting plasma halo, radius grows with combo', cost: [300], icon: 'coro' },
  // Branch 3: SALVAGE HARVEST (emerald)
  { id: 'plating', branch: 'salvage', tier: 0, parent: null, name: 'REINFORCED PLATING', desc: '+1 max hull integrity, instant +1 repair', cost: [115, 225, 375], icon: 'plate' },
  { id: 'magnet', branch: 'salvage', tier: 1, parent: 'plating', name: 'MAGNET CORE', desc: '+80px Scrap vacuum radius, +15% Scrap value', cost: [65, 130], icon: 'mag' },
  { id: 'stabilizer', branch: 'salvage', tier: 2, parent: 'magnet', name: 'COMBO STABILIZER', desc: '+2.0s slower multiplier decay window', cost: [105, 210], icon: 'stab' },
  { id: 'refinery', branch: 'salvage', tier: 2, parent: 'magnet', name: 'SCRAP REFINERY', desc: '+30% Scrap value from elites and slag ingots', cost: [120, 240], icon: 'refi' },
  { id: 'siphon', branch: 'salvage', tier: 3, parent: 'refinery', name: 'OVERDRIVE SIPHON', desc: 'CAPSTONE: kills at x6.0+ restore hull, drop double Scrap', cost: [250], icon: 'siph' },
];

// The loadout dock and offer code read UPGRADES; it is the Forge tree.
export const UPGRADES = FORGE_NODES;

export const BRANCHES = {
  kinetic: { name: 'KINETIC ORDNANCE', color: '#38D9F5' },
  thermal: { name: 'THERMAL REACTOR', color: '#F5A623' },
  salvage: { name: 'SALVAGE HARVEST', color: '#2EE59D' },
};

export const PICKUPS = {
  coolant: { name: 'COOLANT', color: '#34E89E', effect: 'armor' },
  thermite: { name: 'THERMITE CELL', color: '#FF9E1B', effect: 'rapid' },
  magnet: { name: 'MAGNET COIL', color: '#FFD84D', effect: 'vacuum' },
  chrono: { name: 'CHRONO-FUSE', color: '#E8FCFF', effect: 'slow' },
};

// Rank ladder, rescaled ~6-8x in the v2 fix-up: a full victory run lands
// near 2M and a Sector 7 wipe near 480k, so S+ must need a deep or
// victorious run (750k), not the old 100k reachable by Sector 2-3.
export const RANKS = [
  { grade: 'D', min: 0 }, { grade: 'C', min: 30000 }, { grade: 'B', min: 90000 },
  { grade: 'A', min: 180000 }, { grade: 'S', min: 360000 }, { grade: 'S+', min: 750000 },
];

export const BEST_KEY = 'kiln9-helios-breaker.best';
