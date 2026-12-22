// Base weapon table. family: gun | sniper | melee | demo
// Ranged: dmg per projectile, rate (shots/s), range (m), speed (m/s), spread (rad), pellets, pierce, mag, reload (s), ammo
// proj: bullet | pellet | bolt | rail | laser | flame | grenade | rocket | arc
// Melee: dmg, rate (swings/s), reach (m), arc (rad), knock
export const FAMILIES = {
  gun: { name: 'Gunslinger', color: '#e0b050' },
  sniper: { name: 'Marksman', color: '#60b0e0' },
  melee: { name: 'Brawler', color: '#e06050' },
  demo: { name: 'Demolitionist', color: '#e08a30' },
};
// Ammo icons are drawn, not font characters: phones render those at odd sizes or as colour emoji. Use as HTML.
const ammoSvg = (d) => `<svg class="ammoic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
export const AMMO = {
  light: { name: 'Light rounds', icon: ammoSvg('<path d="M5.2 7V5.6a2.8 3.4 0 0 1 5.6 0V7z"/><path d="M5.2 7.9h5.6v5H5.2zM4.6 13.6h6.8v1.5H4.6z"/>'), start: 240, max: 360, drop: [12, 30] },
  heavy: { name: 'Heavy rounds', icon: ammoSvg('<path d="M8 .4c1.7 1.9 2.3 3.5 2.3 5H5.7c0-1.5.6-3.1 2.3-5z"/><path d="M5.7 6.2h4.6l.7 1.7v5.2H5V7.9zM4.6 13.8h6.8v1.6H4.6z"/>'), start: 30, max: 90, drop: [4, 9] },
  shell: { name: 'Shells', icon: ammoSvg('<path d="M4.2 2.2 5.4.8h5.2l1.2 1.4v7.3H4.2z"/><path d="M4.2 10.4h7.6v3.2H4.2zM3.5 14.2h9v1.4h-9z"/>'), start: 30, max: 96, drop: [6, 12] },
  explosive: { name: 'Explosives', icon: ammoSvg('<circle cx="7" cy="10" r="5.2"/><path d="m9.3 5 1.6-1.7 2 1.9-1.7 1.7z"/><path d="M12.2 3.6c.3-1.4 1-2 2.3-2.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'), start: 8, max: 24, drop: [2, 4] },
  fuel: { name: 'Fuel', icon: ammoSvg('<path d="M8.8.6c.4 2.6 4.4 4.6 4.4 9a5.2 5.2 0 0 1-10.4 0c0-2 1-3.4 2.1-4.4.1 1.2.6 1.9 1.3 2.3C6 4.9 7 2.3 8.8.6z"/>'), start: 120, max: 300, drop: [25, 50] },
  cell: { name: 'Energy cells', icon: ammoSvg('<path d="M9.8.5 3 9.2h4L5.9 15.5 13 6.5H8.8z"/>'), start: 60, max: 180, drop: [12, 25] },
};

export const WEAPONS = {
  // --- Gunslinger ---
  pipePistol: { name: 'Pipe Pistol', family: 'gun', hands: 1, dmg: 11, rate: 2.6, range: 11, speed: 30, spread: 0.06, mag: 10, reload: 1.2, ammo: 'light', proj: 'bullet', minLvl: 1, model: { kind: 'pistol', len: 0.45, color: 0x5a4a3a }, sfx: 'pistol' },
  revolver: { name: 'Revolver', family: 'gun', hands: 1, dmg: 22, rate: 1.4, range: 13, speed: 34, spread: 0.03, mag: 6, reload: 1.8, ammo: 'light', proj: 'bullet', crit: 0.08, knock: 1.5, minLvl: 2, model: { kind: 'pistol', len: 0.55, color: 0x8a8a8a, color2: 0x6a4a2a }, sfx: 'revolver' },
  smg: { name: 'Rattler SMG', family: 'gun', hands: 1, dmg: 6, rate: 9, range: 10, speed: 30, spread: 0.12, mag: 30, reload: 1.6, ammo: 'light', proj: 'bullet', minLvl: 3, model: { kind: 'rifle', len: 0.55, color: 0x2a2a2a }, sfx: 'smg' },
  ar: { name: 'Assault Rifle', family: 'gun', hands: 2, dmg: 11, rate: 6, range: 14, speed: 36, spread: 0.06, mag: 30, reload: 1.8, ammo: 'light', proj: 'bullet', minLvl: 6, model: { kind: 'rifle', len: 0.85, color: 0x3a3a32 }, sfx: 'rifle' },
  battleRifle: { name: 'Battle Rifle', family: 'gun', hands: 2, dmg: 24, rate: 3, range: 16, speed: 40, spread: 0.03, pierce: 1, mag: 20, reload: 2.0, ammo: 'light', proj: 'bullet', knock: 1, minLvl: 9, model: { kind: 'rifle', len: 0.95, color: 0x4a4030, scope: true }, sfx: 'rifle' },
  lmg: { name: 'Light Machine Gun', family: 'gun', hands: 2, dmg: 12, rate: 10, range: 14, speed: 36, spread: 0.1, mag: 100, reload: 4, ammo: 'light', proj: 'bullet', moveSlow: 0.15, minLvl: 12, model: { kind: 'rifle', len: 1.0, color: 0x2a2a2a, box: true }, sfx: 'rifle' },
  minigun: { name: 'Minigun', family: 'gun', hands: 2, dmg: 9, rate: 20, range: 13, speed: 38, spread: 0.14, mag: 200, reload: 5, ammo: 'light', proj: 'bullet', spinup: 1.0, moveSlow: 0.25, minLvl: 18, model: { kind: 'heavy', len: 1.0, color: 0x3a3a3a }, sfx: 'smg' },
  machinePistol: { name: 'Machine Pistol', family: 'gun', hands: 1, dmg: 5, rate: 11, range: 9, speed: 30, spread: 0.14, mag: 24, reload: 1.4, ammo: 'light', proj: 'bullet', minLvl: 4, model: { kind: 'pistol', len: 0.5, color: 0x2a2a2a, mag: true }, sfx: 'smg' },
  handCannon: { name: 'Hand Cannon', family: 'gun', hands: 1, dmg: 42, rate: 0.9, range: 14, speed: 40, spread: 0.02, mag: 5, reload: 2.0, ammo: 'heavy', proj: 'bullet', crit: 0.1, knock: 3, minLvl: 7, model: { kind: 'pistol', len: 0.7, color: 0x9a9aa0, color2: 0x3a2a1a }, sfx: 'revolver' },
  // --- Marksman ---
  huntingRifle: { name: 'Hunting Rifle', family: 'sniper', hands: 2, dmg: 48, rate: 0.9, range: 22, speed: 60, spread: 0.01, pierce: 1, mag: 5, reload: 2.2, ammo: 'heavy', proj: 'bullet', crit: 0.1, knock: 2, minLvl: 1, model: { kind: 'rifle', len: 1.1, color: 0x2a2a2a, color2: 0x6a4a2a, scope: true }, sfx: 'sniper' },
  crossbow: { name: 'Crossbow', family: 'sniper', hands: 2, dmg: 62, rate: 0.8, range: 20, speed: 40, spread: 0.01, pierce: 3, mag: 1, reload: 0.9, ammo: 'heavy', proj: 'bolt', crit: 0.12, minLvl: 3, model: { kind: 'crossbow', len: 0.8, color: 0x3a3a3a, color2: 0x5a4030 }, sfx: 'bow' },
  dmr: { name: 'Marksman DMR', family: 'sniper', hands: 2, dmg: 34, rate: 2, range: 20, speed: 60, spread: 0.015, pierce: 1, mag: 10, reload: 2.0, ammo: 'heavy', proj: 'bullet', crit: 0.08, minLvl: 7, model: { kind: 'rifle', len: 1.05, color: 0x3a3a3a, scope: true }, sfx: 'sniper' },
  laserRifle: { name: 'Laser Rifle', family: 'sniper', hands: 2, dmg: 24, rate: 3.5, range: 20, speed: 0, spread: 0.0, pierce: 2, mag: 24, reload: 2.0, ammo: 'cell', proj: 'laser', minLvl: 10, model: { kind: 'rifle', len: 0.95, color: 0x8a8a90, color2: 0xa03020, scope: true }, sfx: 'laser' },
  antiMateriel: { name: 'Anti-Materiel Rifle', family: 'sniper', hands: 2, dmg: 165, rate: 0.45, range: 26, speed: 80, spread: 0.0, pierce: 6, mag: 5, reload: 3, ammo: 'heavy', proj: 'bullet', crit: 0.1, knock: 4, minLvl: 12, model: { kind: 'rifle', len: 1.4, color: 0x2a2a2a, scope: true }, sfx: 'amr' },
  gauss: { name: 'Gauss Rifle', family: 'sniper', hands: 2, dmg: 130, rate: 0.7, range: 28, speed: 0, spread: 0, pierce: 99, mag: 4, reload: 2.5, ammo: 'cell', proj: 'rail', crit: 0.1, knock: 3, minLvl: 16, model: { kind: 'rifle', len: 1.25, color: 0x5a6a7a, color2: 0x30a0c0, scope: true }, sfx: 'rail' },
  handCrossbow: { name: 'Hand Crossbow', family: 'sniper', hands: 1, dmg: 30, rate: 1.3, range: 15, speed: 36, spread: 0.015, pierce: 2, mag: 1, reload: 0.6, ammo: 'heavy', proj: 'bolt', crit: 0.12, minLvl: 3, model: { kind: 'crossbow', len: 0.45, color: 0x3a3a3a, color2: 0x5a4030, small: true }, sfx: 'bow' },
  // --- Brawler ---
  leadPipe: { name: 'Lead Pipe', family: 'melee', hands: 1, dmg: 18, rate: 1.8, reach: 1.7, arc: 1.7, knock: 2.5, minLvl: 1, model: { kind: 'blunt', len: 0.8, color: 0x6a6a6a, color2: 0x6a6a6a, head: 0.12 }, sfx: 'swing' },
  machete: { name: 'Machete', family: 'melee', hands: 1, dmg: 14, rate: 2.8, reach: 1.6, arc: 1.9, knock: 1, bleed: 0.35, minLvl: 2, model: { kind: 'blade', len: 0.7, color: 0xb0b0b0, color2: 0x3a2a1a }, sfx: 'slash' },
  spear: { name: 'Rebar Spear', family: 'melee', hands: 2, dmg: 30, rate: 1.6, reach: 3.0, arc: 0.7, knock: 2, pierce: 1, minLvl: 4, model: { kind: 'spear', len: 1.6, color: 0x8a6a4a, color2: 0x6a4a3a }, sfx: 'swing' },
  spikedBat: { name: 'Spiked Bat', family: 'melee', hands: 2, dmg: 28, rate: 1.5, reach: 1.8, arc: 2.1, knock: 4.5, bleed: 0.2, minLvl: 5, model: { kind: 'blunt', len: 0.9, color: 0x6a4a2a, color2: 0x6a4a2a, head: 0.2 }, sfx: 'swing' },
  fireAxe: { name: 'Fire Axe', family: 'melee', hands: 2, dmg: 44, rate: 1.1, reach: 1.9, arc: 1.9, knock: 3, crit: 0.1, minLvl: 7, model: { kind: 'blunt', len: 0.9, color: 0xa02a20, color2: 0x5a4030, head: 0.3 }, sfx: 'slash' },
  sledge: { name: 'Sledgehammer', family: 'melee', hands: 2, dmg: 75, rate: 0.7, reach: 2.1, arc: 2.5, knock: 8, shockwave: 2.5, minLvl: 9, model: { kind: 'blunt', len: 1.1, color: 0x4a4a4a, color2: 0x5a4030, head: 0.4 }, sfx: 'heavy' },
  chainsaw: { name: 'Chainsaw', family: 'melee', hands: 2, dmg: 9, rate: 10, reach: 1.7, arc: 1.3, knock: 0.3, bleed: 0.3, minLvl: 11, model: { kind: 'chainsaw', len: 0.8, color: 0x8a8a8a }, sfx: 'saw' },
  powerFist: { name: 'Power Fist', family: 'melee', hands: 1, dmg: 60, rate: 1.4, reach: 1.5, arc: 1.4, knock: 10, stun: 0.6, minLvl: 14, model: { kind: 'fist', len: 0.4, color: 0x5a5a62, color2: 0x8a3a20 }, sfx: 'heavy' },
  combatKnife: { name: 'Combat Knife', family: 'melee', hands: 1, dmg: 9, rate: 3.6, reach: 1.35, arc: 1.4, knock: 0.5, bleed: 0.3, crit: 0.1, minLvl: 1, model: { kind: 'blade', len: 0.32, color: 0xc0c0c8, color2: 0x2a2a2a }, sfx: 'slash' },
  hatchet: { name: 'Hatchet', family: 'melee', hands: 1, dmg: 22, rate: 1.9, reach: 1.5, arc: 1.6, knock: 1.5, crit: 0.15, minLvl: 3, model: { kind: 'hatchet', len: 0.55, color: 0x9a9aa0, color2: 0x6a4a2a }, sfx: 'slash' },
  fists: { name: 'Bare Fists', family: 'melee', hands: 1, dmg: 7, rate: 2.2, reach: 1.4, arc: 1.6, knock: 1.5, minLvl: 999, hidden: true, model: { kind: 'none' }, sfx: 'swing' },
  // --- Demolitionist ---
  sawedOff: { name: 'Sawed-off', family: 'demo', hands: 1, dmg: 8, pellets: 7, rate: 1.6, range: 7, speed: 26, spread: 0.45, mag: 2, reload: 1.6, ammo: 'shell', proj: 'pellet', knock: 1.2, minLvl: 1, model: { kind: 'shotgun', len: 0.55, color: 0x2a2a2a }, sfx: 'shotgun' },
  pumpShotgun: { name: 'Pump Shotgun', family: 'demo', hands: 2, dmg: 10, pellets: 8, rate: 1.1, range: 9, speed: 28, spread: 0.32, mag: 6, reload: 2.4, ammo: 'shell', proj: 'pellet', knock: 1.5, minLvl: 3, model: { kind: 'shotgun', len: 0.85, color: 0x2a2a2a }, sfx: 'shotgun' },
  flamethrower: { name: 'Flamethrower', family: 'demo', hands: 2, dmg: 5, rate: 14, range: 6.5, speed: 13, spread: 0.25, pierce: 99, mag: 100, reload: 2.6, ammo: 'fuel', proj: 'flame', burn: 0.5, minLvl: 5, model: { kind: 'flamer', len: 0.8, color: 0x4a4a42 }, sfx: 'flame' },
  grenadeLauncher: { name: 'Grenade Launcher', family: 'demo', hands: 2, dmg: 42, blast: 3.0, rate: 1.0, range: 13, speed: 16, spread: 0.04, mag: 6, reload: 3, ammo: 'explosive', proj: 'grenade', minLvl: 6, model: { kind: 'launcher', len: 0.5, color: 0x3a4a3a }, sfx: 'thump' },
  arcThrower: { name: 'Arc Thrower', family: 'demo', hands: 2, dmg: 16, chain: 4, rate: 3, range: 9, speed: 0, spread: 0, mag: 30, reload: 2.2, ammo: 'cell', proj: 'arc', shock: 0.3, minLvl: 8, model: { kind: 'tesla', len: 0.6, color: 0x4a4a52 }, sfx: 'zap' },
  autoShotgun: { name: 'Auto Shotgun', family: 'demo', hands: 2, dmg: 8, pellets: 6, rate: 3.2, range: 8, speed: 28, spread: 0.38, mag: 12, reload: 2.6, ammo: 'shell', proj: 'pellet', knock: 1, minLvl: 10, model: { kind: 'shotgun', len: 0.9, color: 0x3a3a3a, color2: 0x2a2a2a }, sfx: 'shotgun' },
  handFlamer: { name: 'Hand Flamer', family: 'demo', hands: 1, dmg: 3.5, rate: 12, range: 4.8, speed: 11, spread: 0.3, pierce: 99, mag: 60, reload: 2.2, ammo: 'fuel', proj: 'flame', burn: 0.4, minLvl: 4, model: { kind: 'flamer', len: 0.45, color: 0x4a4a42, small: true }, sfx: 'flame' },
  arcPistol: { name: 'Arc Pistol', family: 'demo', hands: 1, dmg: 9, chain: 2, rate: 2.6, range: 7, speed: 0, spread: 0, mag: 16, reload: 1.8, ammo: 'cell', proj: 'arc', shock: 0.2, minLvl: 6, model: { kind: 'tesla', len: 0.35, color: 0x4a4a52, small: true }, sfx: 'zap' },
  rocketLauncher: { name: 'Rocket Launcher', family: 'demo', hands: 2, dmg: 115, blast: 3.6, rate: 0.6, range: 18, speed: 20, spread: 0.02, mag: 1, reload: 2.2, ammo: 'explosive', proj: 'rocket', minLvl: 12, model: { kind: 'launcher', len: 0.9, color: 0x4a5a3a }, sfx: 'rocket' },
};
for (const [id, w] of Object.entries(WEAPONS)) w.id = id;

export const weaponDmgScale = (ilvl) => Math.pow(1.125, ilvl - 1) * (1 + (ilvl - 1) * 0.035);
