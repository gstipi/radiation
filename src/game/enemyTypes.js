// Enemy roster. Stats are at level 1; scaled by area level.
// behavior: chase | ranged | explode | charge | leap | burrow | turret | spawner | blink | aura | shriek
export const ENEMIES = {
  // --- Mutants ---
  radrat:    { name: 'Rad Rat', faction: 'mutant', model: 'radrat', hp: 12, dmg: 4, speed: 4.0, r: 0.35, xp: 2, behavior: 'chase', reach: 0.5, atkCd: 0.9, windup: 0.2, pack: [4, 8], minLvl: 1, scale: 1 },
  dog:       { name: 'Ghoul Hound', faction: 'mutant', model: 'dog', hp: 24, dmg: 7, speed: 5.3, r: 0.5, xp: 4, behavior: 'chase', reach: 0.6, atkCd: 1.0, windup: 0.25, pack: [2, 4], minLvl: 2 },
  bloater:   { name: 'Bloater', faction: 'mutant', model: 'bloater', hp: 36, dmg: 26, speed: 2.4, r: 0.75, xp: 6, behavior: 'explode', blast: 3.2, windup: 0.75, pack: [1, 3], minLvl: 3, rad: 25 },
  roach:     { name: 'Giant Roach', faction: 'mutant', model: 'roach', hp: 18, dmg: 5, speed: 4.3, r: 0.45, xp: 3, behavior: 'chase', reach: 0.5, atkCd: 0.8, windup: 0.15, pack: [5, 10], minLvl: 5, biomes: ['jungle', 'swamp', 'industrial', 'city'] },
  spitter:   { name: 'Spitter', faction: 'mutant', model: 'spitter', hp: 32, dmg: 9, speed: 2.8, r: 0.45, xp: 6, behavior: 'ranged', prefDist: 9, range: 13, atkCd: 2.2, windup: 0.5, proj: { speed: 9, size: 0.35, color: 0x9aff30, lob: true, puddle: true }, pack: [1, 3], minLvl: 4 },
  brute:     { name: 'Brute', faction: 'mutant', model: 'brute', hp: 150, dmg: 22, speed: 2.5, r: 0.9, xp: 18, behavior: 'charge', reach: 0.9, atkCd: 2.0, windup: 0.8, chargeSpeed: 13, pack: [1, 1], minLvl: 6, mass: 4 },
  mantis:    { name: 'Stalker', faction: 'mutant', model: 'mantis', hp: 60, dmg: 16, speed: 4.6, r: 0.55, xp: 10, behavior: 'leap', reach: 0.7, atkCd: 1.0, windup: 0.6, pack: [1, 3], minLvl: 9, biomes: ['jungle', 'forest', 'swamp'] },
  wasp:      { name: 'Rad Wasp', faction: 'mutant', model: 'wasp', hp: 11, dmg: 5, speed: 5.6, r: 0.35, xp: 2, behavior: 'chase', reach: 0.55, atkCd: 0.7, windup: 0.15, flying: 1.3, pack: [5, 9], minLvl: 7, biomes: ['jungle', 'swamp', 'forest', 'crater', 'desert'] },
  shrieker:  { name: 'Shrieker', faction: 'mutant', model: 'shrieker', hp: 48, dmg: 0, speed: 3.3, r: 0.5, xp: 12, behavior: 'shriek', prefDist: 10, range: 15, atkCd: 6.5, windup: 0.9, shriekR: 11, pack: [1, 1], minLvl: 9 },
  worm:      { name: 'Burrower', faction: 'mutant', model: 'worm', hp: 90, dmg: 18, speed: 5.0, r: 0.75, xp: 14, behavior: 'burrow', reach: 1.0, atkCd: 1.2, windup: 0.6, pack: [1, 2], minLvl: 10, biomes: ['desert', 'tundra', 'crater'] },
  // --- Raiders ---
  scav:      { name: 'Scavenger', faction: 'raider', model: 'scav', hp: 28, dmg: 8, speed: 3.6, r: 0.45, xp: 4, behavior: 'chase', reach: 0.7, atkCd: 1.1, windup: 0.3, pack: [2, 4], minLvl: 1, drops: 1.4 },
  gunner:    { name: 'Raider', faction: 'raider', model: 'gunner', hp: 32, dmg: 6, speed: 3.3, r: 0.45, xp: 6, behavior: 'ranged', prefDist: 10, range: 15, atkCd: 1.6, windup: 0.4, burst: 3, burstGap: 0.12, proj: { speed: 22, size: 0.18, color: 0xff8040 }, pack: [2, 3], minLvl: 2, drops: 1.6 },
  shotgunner:{ name: 'Raider Brute', faction: 'raider', model: 'shotgunner', hp: 55, dmg: 5, speed: 3.4, r: 0.5, xp: 8, behavior: 'ranged', prefDist: 5, range: 8, atkCd: 2.0, windup: 0.5, pellets: 5, spread: 0.5, proj: { speed: 18, size: 0.16, color: 0xffa040 }, pack: [1, 2], minLvl: 5, drops: 1.6 },
  bomber:    { name: 'Zealot', faction: 'raider', model: 'bomber', hp: 28, dmg: 30, speed: 4.2, r: 0.45, xp: 7, behavior: 'explode', blast: 3.5, windup: 0.6, pack: [1, 3], minLvl: 6, fire: true },
  enforcer:  { name: 'Enforcer', faction: 'raider', model: 'enforcer', hp: 130, dmg: 16, speed: 2.9, r: 0.6, xp: 14, behavior: 'chase', reach: 0.8, atkCd: 1.4, windup: 0.45, shield: 0.75, pack: [1, 2], minLvl: 8, drops: 2, mass: 2.5 },
  sniper:    { name: 'Marksman', faction: 'raider', model: 'sniper', hp: 38, dmg: 22, speed: 3.0, r: 0.45, xp: 10, behavior: 'ranged', prefDist: 18, range: 24, atkCd: 3.6, windup: 1.3, laser: true, proj: { speed: 45, size: 0.14, color: 0xff3030 }, pack: [1, 1], minLvl: 10, drops: 2 },
  pyro:      { name: 'Pyro', faction: 'raider', model: 'pyro', hp: 50, dmg: 3, speed: 3.4, r: 0.5, xp: 9, behavior: 'ranged', prefDist: 3.5, range: 6.5, atkCd: 2.1, windup: 0.5, burst: 10, burstGap: 0.08, proj: { speed: 10, size: 0.42, color: 0xff7020, flame: true }, pack: [1, 2], minLvl: 8, drops: 1.6 },
  juggernaut:{ name: 'Juggernaut', faction: 'raider', model: 'juggernaut', hp: 300, dmg: 5, speed: 1.8, r: 0.75, xp: 30, behavior: 'ranged', prefDist: 9, range: 14, atkCd: 3.4, windup: 1.0, burst: 14, burstGap: 0.08, proj: { speed: 24, size: 0.16, color: 0xffb040 }, pack: [1, 1], minLvl: 14, drops: 3, mass: 6, shield: 0.4 },
  // --- Machines ---
  drone:     { name: 'Scout Drone', faction: 'machine', model: 'drone', hp: 26, dmg: 5, speed: 4.4, r: 0.45, xp: 6, behavior: 'ranged', prefDist: 7, range: 11, atkCd: 1.4, windup: 0.35, flying: 1.6, proj: { speed: 16, size: 0.2, color: 0xff3030 }, pack: [2, 4], minLvl: 4, metal: true },
  sentry:    { name: 'Sentry Gun', faction: 'machine', model: 'sentry', hp: 90, dmg: 6, speed: 0, r: 0.65, xp: 10, behavior: 'turret', range: 16, atkCd: 2.2, windup: 0.6, burst: 5, burstGap: 0.1, proj: { speed: 20, size: 0.18, color: 0xffd040 }, pack: [1, 2], minLvl: 5, metal: true, mass: 99 },
  secbot:    { name: 'Security Bot', faction: 'machine', model: 'secbot', hp: 120, dmg: 9, speed: 2.3, r: 0.6, xp: 14, behavior: 'ranged', prefDist: 8, range: 13, atkCd: 1.8, windup: 0.45, burst: 2, burstGap: 0.2, proj: { speed: 15, size: 0.28, color: 0x40e0ff }, pack: [1, 2], minLvl: 8, metal: true, mass: 3 },
  spiderbot: { name: 'Crawler Mine', faction: 'machine', model: 'spiderbot', hp: 18, dmg: 24, speed: 5.0, r: 0.45, xp: 5, behavior: 'explode', blast: 3.0, windup: 0.45, pack: [2, 4], minLvl: 6, metal: true },
  mech:      { name: 'Walker', faction: 'machine', model: 'mech', hp: 420, dmg: 14, speed: 1.9, r: 1.2, xp: 40, behavior: 'ranged', prefDist: 10, range: 18, atkCd: 3.0, windup: 0.8, burst: 4, burstGap: 0.18, proj: { speed: 12, size: 0.35, color: 0xff6020, rocket: true, blast: 2.2 }, pack: [1, 1], minLvl: 14, metal: true, mass: 10 },
  mortar:    { name: 'Mortar Bot', faction: 'machine', model: 'mortar', hp: 110, dmg: 18, speed: 1.6, r: 0.7, xp: 18, behavior: 'ranged', prefDist: 15, range: 22, atkCd: 3.2, windup: 0.7, proj: { speed: 13, size: 0.3, color: 0xffa040, lob: true, blast: 2.4 }, pack: [1, 2], minLvl: 11, metal: true },
  // --- Ghouls / Anomalies ---
  crawler:   { name: 'Crawler', faction: 'ghoul', model: 'crawler', hp: 16, dmg: 6, speed: 3.9, r: 0.45, xp: 3, behavior: 'chase', reach: 0.5, atkCd: 0.8, windup: 0.2, pack: [4, 7], minLvl: 4 },
  feral:     { name: 'Feral', faction: 'ghoul', model: 'feral', hp: 22, dmg: 6, speed: 4.4, r: 0.45, xp: 4, behavior: 'chase', reach: 0.6, atkCd: 0.9, windup: 0.2, pack: [3, 6], minLvl: 1 },
  husk:      { name: 'Husk', faction: 'ghoul', model: 'husk', hp: 70, dmg: 12, speed: 2.1, r: 0.6, xp: 9, behavior: 'chase', reach: 0.7, atkCd: 1.4, windup: 0.4, splits: 'feral', pack: [1, 3], minLvl: 3, mass: 2 },
  glowing:   { name: 'Glowing One', faction: 'ghoul', model: 'glowing', hp: 110, dmg: 14, speed: 2.4, r: 0.55, xp: 18, behavior: 'aura', auraR: 4, auraRad: 18, range: 12, atkCd: 3.0, windup: 0.8, proj: { speed: 10, size: 0.45, color: 0x9aff40 }, pack: [1, 1], minLvl: 9 },
  wraith:    { name: 'Rad Wraith', faction: 'ghoul', model: 'wraith', hp: 55, dmg: 14, speed: 3.6, r: 0.5, xp: 12, behavior: 'blink', reach: 0.7, atkCd: 1.1, windup: 0.35, blinkCd: 4, pack: [1, 3], minLvl: 12 },
  hivenode:  { name: 'Hive Node', faction: 'ghoul', model: 'hivenode', hp: 220, dmg: 0, speed: 0, r: 1.3, xp: 24, behavior: 'spawner', spawn: ['feral', 'roach'], spawnCd: 5, spawnMax: 6, pack: [1, 1], minLvl: 7, mass: 99 },
};

// Bosses: big HP pools, phase-based patterns implemented in bosses.js
export const BOSSES = {
  ratking:    { name: 'The Rat King', model: 'ratking', hp: 1400, dmg: 14, speed: 3.6, r: 1.4, scale: 3.2, xp: 220, faction: 'mutant', biome: ['suburbs', 'forest'], minLvl: 3 },
  warlord:    { name: 'Warlord Krell', model: 'warlord', hp: 2200, dmg: 9, speed: 2.8, r: 1.0, scale: 1.7, xp: 320, faction: 'raider', biome: ['city', 'desert'], minLvl: 6 },
  behemoth:   { name: 'Behemoth', model: 'behemoth', hp: 3600, dmg: 30, speed: 2.6, r: 2.0, scale: 2.2, xp: 420, faction: 'mutant', biome: ['desert', 'forest', 'tundra'], minLvl: 9 },
  sentinel:   { name: 'Sentinel Mk.IV', model: 'sentinel', hp: 4200, dmg: 16, speed: 1.8, r: 2.0, scale: 1.7, xp: 520, faction: 'machine', biome: ['industrial', 'city'], minLvl: 11 },
  broodmother:{ name: 'Broodmother', model: 'broodmother', hp: 4800, dmg: 20, speed: 3.0, r: 2.0, scale: 2.0, xp: 600, faction: 'mutant', biome: ['jungle', 'swamp'], minLvl: 13 },
  frostworm:  { name: 'Frost Wyrm', model: 'frostworm', hp: 5200, dmg: 26, speed: 6.0, r: 1.8, scale: 2.4, xp: 700, faction: 'mutant', biome: ['tundra'], minLvl: 14 },
  overseer:   { name: 'THE OVERSEER', model: 'sentinel', hp: 16000, dmg: 23, speed: 1.9, r: 2.4, scale: 2.3, xp: 2600, faction: 'machine', biome: ['bunker'], minLvl: 26, final: true, vault: true },
  radiant:    { name: 'THE RADIANT', model: 'radiant', hp: 26000, dmg: 30, speed: 1.6, r: 3.2, scale: 1.6, xp: 3000, faction: 'ghoul', biome: ['crater'], minLvl: 28, final: true },
};

// Biome tints for model palette variants
export const BIOME_PALETTE = {
  tundra: { a: 0x9aa8b8, b: 0xb8c4d0 }, desert: { a: 0xa08a62, b: 0xb89a72 }, jungle: { a: 0x4a6a3a, b: 0x5a7a4a },
  swamp: { a: 0x5a6a3a, b: 0x6a7a4a }, crater: { a: 0x6a8a4a, b: 0x8aaa5a },
};

export const DIFFICULTY = {
  // iso: isotope payout
  survivor:    { name: 'Survivor', iso: 0.8, desc: 'Forgiving. Enemies hit softer, you heal faster.', hp: 0.75, dmg: 0.6, xp: 1.15, loot: 1.0, elite: 0.6, regen: 1.0 },
  wastelander: { name: 'Wastelander', iso: 1, desc: 'The intended experience.', hp: 1.0, dmg: 1.0, xp: 1.0, loot: 1.0, elite: 1.0, regen: 0 },
  hardcore:    { name: 'Hardcore', iso: 1.4, desc: 'Deadlier and denser. Better loot.', hp: 1.3, dmg: 1.45, xp: 1.0, loot: 1.3, elite: 1.6, regen: 0 },
  nightmare:   { name: 'Nightmare', iso: 2, desc: 'For a well-stocked Shelter. Merciless.', unlock: 'Win a run', hp: 2.4, dmg: 2.0, xp: 1.0, loot: 1.5, elite: 2.2, regen: 0 },
};

export const hpScale = (lvl) => Math.pow(1.13, lvl - 1) * (1 + (lvl - 1) * 0.04);
export const dmgScale = (lvl) => Math.pow(1.085, lvl - 1);
export const xpScale = (lvl) => Math.pow(1.11, lvl - 1);
