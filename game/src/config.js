// KILN-9: HELIOS BREAKER — tuning, palette, enemy and sector tables.
// Every number that shapes play lives here so the game can be balanced
// without touching the simulation code.

export const FIELD = { width: 1280, height: 720 };
export const DECK = { x: 80, y: 64, width: 1120, height: 584 };
export const STEP = 1 / 60;

export const PALETTE = {
  void: '#0B0E13',
  deck: '#141922',
  grate: '#1E2633',
  rail: '#181E29',
  edge: '#303B4D',
  muted: '#8B99AE',
  ink: '#F2F5FA',
  cyan: '#2CE6FF',
  cyanWhite: '#E8FCFF',
  amber: '#FF9E1B',
  gold: '#FFD84D',
  crimson: '#FF3B4E',
  oxide: '#B8293D',
  violet: '#C65BFF',
  mint: '#34E89E',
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
};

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
  warden: {
    name: 'FORGE-WARDEN MK.IX', shape: 'dreadnought', hp: 1800, speed: 110, radius: 64,
    score: 5000, shards: 35, damage: 2, color: '#B8293D', behavior: 'boss',
    fireInterval: 2.6, bulletSpeed: 360, ventHp: 250,
  },
};

// Ten named sectors. Each entry is { type, count } spawn orders.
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
];

// Ten named foundry upgrades, three tiers each. cost[tier] buys tier+1.
export const UPGRADES = [
  { id: 'twinbore', name: 'TUNGSTEN TWIN-BORE', desc: '+1 parallel rivet stream per rank', cost: [120, 240, 420], icon: 'twin' },
  { id: 'capacitor', name: 'ARC-CAPACITOR MESH', desc: '+1 max Flux Tether, +1.2s tether life', cost: [100, 200, 350], icon: 'mesh' },
  { id: 'shears', name: 'MIRROR-EDGE SHEARS', desc: 'Parry radius +28px, reflected bolts split 3-way', cost: [130, 260, 400], icon: 'shear' },
  { id: 'primer', name: 'SLAG-CHAIN PRIMER', desc: 'Overcooked kills detonate for AoE damage', cost: [140, 280, 450], icon: 'chain' },
  { id: 'thrusters', name: 'HYDRAULIC THRUSTER VANES', desc: '+12% glide speed, -0.25s dash cooldown', cost: [90, 180, 300], icon: 'vane' },
  { id: 'plating', name: 'HULL RIVET PLATING', desc: '+1 max armor plate, instant +1 repair', cost: [150, 300, 500], icon: 'plate' },
  { id: 'turbine', name: 'HEAT-SINK TURBINE', desc: '+25% heat charge, +60px meltdown radius', cost: [110, 220, 360], icon: 'turb' },
  { id: 'rifling', name: 'RICOCHET RIFLING', desc: 'Rivets bounce off walls, +20% dmg per bounce', cost: [130, 250, 400], icon: 'rico' },
  { id: 'magnet', name: 'SALVAGE MAGNET ARRAY', desc: '+80px shard pickup radius, +15% shard value', cost: [85, 170, 280], icon: 'mag' },
  { id: 'turret', name: 'AUTO-TURRET PYLON', desc: 'Orbiting welder satellite fires spark bolts', cost: [200, 380, 600], icon: 'tur' },
];

export const PICKUPS = {
  coolant: { name: 'COOLANT', color: '#34E89E', effect: 'armor' },
  thermite: { name: 'THERMITE CELL', color: '#FF9E1B', effect: 'rapid' },
  magnet: { name: 'MAGNET COIL', color: '#FFD84D', effect: 'vacuum' },
  chrono: { name: 'CHRONO-FUSE', color: '#E8FCFF', effect: 'slow' },
};

export const RANKS = [
  { grade: 'D', min: 0 }, { grade: 'C', min: 5000 }, { grade: 'B', min: 15000 },
  { grade: 'A', min: 30000 }, { grade: 'S', min: 60000 }, { grade: 'S+', min: 100000 },
];

export const BEST_KEY = 'kiln9-helios-breaker.best';
