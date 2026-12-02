# arcade-game-20261202

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/muse-kien/arcade-game-20261202/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/muse-kien/arcade-game-20261202/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**KILN-9: HELIOS BREAKER — CORONA OVERDRIVE (v2)** — pilot salvage-rig RIVET-04 across a runaway orbital slag-foundry locked around the dying white-dwarf star Helios-V. Fire plasma rivets, arc-dash through enemy fire to parry-reflect it, weave electrified Flux Tethers that overcook drones, and detonate the Crucible Meltdown across 14 named sectors — plus an endless Overheat loop — against 12 enemy classes and the three-phase HELIOS-PRIME final boss in the Inner Crucible.

Proof table: **14 sectors · 12 enemy classes + HELIOS-PRIME (3 phases) · Forge Matrix 15 nodes × 3 branches · 4 sector hazards (slag conveyor, induction coils, flare vents, blast-shutters) · Heat Multiplier ladder x1→x8 with graze + streak callouts · 4 mutators · 55 logic tests passing · 100% deterministic seeded runs**.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — the game is a single static page under `game/`, fully offline, keyboard + mouse. Or open `game/index.html` directly from any static server.

## How to play

- **WASD / Arrow keys** — glide the rig (360° thrusters)
- **Mouse + hold left click** — aim and fire plasma rivets
- **Right-click / Space** — Arc-Dash: a 220px invulnerable burst that parries enemy shots (reflecting them at 2.5× damage) and leaves a Flux Tether behind
- **Shift / E at 100% Heat** — Crucible Meltdown: detonates every tether and turns nearby enemy bullets into golden slag shards
- **1 / 2 / 3** — buy upgrades in the Crucible Bay between sectors; **R** reroll, **H** hull weld, **Space** launch the next sector
- **P** pause · **M** mute · **F10** save a PNG snapshot

Systems you can see working: a live Heat Multiplier ladder (x1.0→x2.0→x3.0→x4.0→x6.0→x8.0, halved on hull damage) with a decay ring, graze bonuses (+50 for skimming bullets), streak callouts (5x IGNITED → 35x SUPERNOVA), a D→S+ rank meter, hull plates, a shard bank, a heat gauge, the 15-node Forge Matrix tree on the bottom dock, and a combo feed ticker. New in v2: Sectors 11–14 (Slag Conveyor ingots, Magnetic Induction Rings, Flare Ventilation Shaft, the HELIOS-PRIME crucible), four new enemies (Cinder Lancer rail-sniper, Crucible Aegis shield-barge, tethered Smelter Saw-Drone pairs, Kiln Sower mine-layer), and the three-phase HELIOS-PRIME boss with destructible shoulder turrets, sweeping lasers, spiral curtains and a bullet-to-sparks finale. Enemies telegraph every attack (aim lasers, ram lanes, mortar reticles) so deaths always feel fair.

Deterministic hooks: `?seed=N` fixes the run; `?shot=start|play|end` and `?demo=cover|chaos|upgrades|debrief` (or `?stage=cover|tree|sec13`) stage repeatable frames for screenshots.

## Layout

- `main.ts` — entry program: copies `game/` + `screenshots/` and writes `dossier.json`
- `game/index.html` + `game/src/` — the game (config, seeded PRNG, simulation, Inner Crucible hazards, renderer, screenshot staging, input, audio, shell)
- `test.mjs` — 55 logic tests (`node test.mjs`): seeded determinism, scoring, collisions, dash-parry, tethers, meltdown, upgrades, sector flow, Forge Matrix prereqs, multiplier ladder, graze, new enemies, HELIOS-PRIME phases, Inner Crucible determinism
- `screenshots/` — 4 real renders of the game's own code
- `vendor/makefun-game.ts` — make.fun library, copied from the kit unchanged

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
