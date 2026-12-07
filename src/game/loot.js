// Item generation: rarities, affixes, weapons, armor, helmets, trinkets.
import { WEAPONS, weaponDmgScale } from './weapons.js';

export const RARITY = [
  { id: 'common', name: 'Common', color: '#b8b4a8', affixes: 0, mult: 1.0, weight: 60 },
  { id: 'uncommon', name: 'Uncommon', color: '#6ad05a', affixes: 1, mult: 1.1, weight: 28 },
  { id: 'rare', name: 'Rare', color: '#4aa0ff', affixes: 2, mult: 1.22, weight: 10 },
  { id: 'epic', name: 'Epic', color: '#c060ff', affixes: 3, mult: 1.36, weight: 3.2 },
  { id: 'legendary', name: 'Legendary', color: '#ff9a2a', affixes: 3, mult: 1.55, weight: 0.7 },
];
export const RARITY_IDX = Object.fromEntries(RARITY.map((r, i) => [r.id, i]));

// affix: stat, min..max at ilvl 1, growth per ilvl (multiplicative on range), kinds it can roll on
const A = (stat, min, max, kinds, grow = 0) => ({ stat, min, max, kinds, grow });
export const AFFIXES = [
  A('dmgPct', 0.05, 0.14, 'wt', 0.004), A('fireRatePct', 0.05, 0.14, 'wt'), A('critChance', 0.02, 0.06, 'wht'), A('critDmg', 0.1, 0.3, 'wt'),
  A('reloadPct', 0.08, 0.2, 'w'), A('magPct', 0.15, 0.4, 'w'), A('rangePct', 0.06, 0.15, 'w'), A('pierce', 1, 1, 'w'),
  A('burnChance', 0.06, 0.14, 'wt'), A('shockChance', 0.05, 0.12, 'wt'), A('bleedChance', 0.06, 0.15, 'wt'), A('lifesteal', 0.006, 0.02, 'wt'),
  A('knockPct', 0.15, 0.4, 'w'), A('blastPct', 0.08, 0.2, 'wt'), A('eliteDmgPct', 0.08, 0.2, 'wt'), A('ammoSave', 0.05, 0.12, 'wt'),
  A('maxHp', 8, 20, 'aht', 0.06), A('armor', 3, 8, 'ah', 0.06), A('regen', 0.3, 1.0, 'aht', 0.04), A('speedPct', 0.03, 0.07, 'at'),
  A('radResist', 0.08, 0.2, 'aht'), A('dodge', 0.02, 0.05, 'at'), A('thorns', 3, 9, 'a', 0.08), A('pickupR', 0.4, 1.0, 'ht'),
  A('xpPct', 0.04, 0.1, 'ht'), A('lootPct', 0.06, 0.15, 'ht'), A('lifeOnKill', 0.5, 2, 'ht', 0.05), A('dashCdPct', 0.06, 0.14, 'at'),
  A('grenadeDmgPct', 0.1, 0.3, 'ht'), A('grenadeCdPct', 0.06, 0.15, 't'), A('gunPct', 0.08, 0.2, 't'), A('sniperPct', 0.08, 0.2, 't'),
  A('meleePct', 0.08, 0.2, 't'), A('demoPct', 0.08, 0.2, 't'), A('maxHpPct', 0.03, 0.07, 'a'), A('medkitPct', 0.1, 0.25, 't'),
];
const KIND_CODE = { weapon: 'w', armor: 'a', helmet: 'h', trinket: 't' };

// Legendary unique effects (handled in combat via flags)
export const LEGENDARY = {
  weapon: [
    { id: 'explosive', name: 'of Ruin', desc: 'Hits explode for 35% damage', flag: 'explodeHits' },
    { id: 'twin', name: 'of the Hydra', desc: '+2 projectiles / extra swing', flag: 'twin' },
    { id: 'vampire', name: 'of the Leech', desc: '5% lifesteal', mods: { lifesteal: 0.05 } },
    { id: 'storm', name: 'of Storms', desc: 'Every 4th hit chains lightning', flag: 'storm' },
    { id: 'reaper', name: 'of the Reaper', desc: 'Kills fire 3 homing shards', flag: 'reaper' },
  ],
  armor: [
    { id: 'bulwark', name: 'Bulwark', desc: '+25% max health, -5% speed', mods: { maxHpPct: 0.25, speedPct: -0.05 } },
    { id: 'phase', name: 'Phase Weave', desc: '+12% dodge', mods: { dodge: 0.12 } },
    { id: 'leadlined', name: 'Lead-Lined', desc: '+60% radiation resist', mods: { radResist: 0.6 } },
  ],
  helmet: [
    { id: 'hunter', name: "Hunter's Visor", desc: '+12% crit chance', mods: { critChance: 0.12 } },
    { id: 'scrapper', name: "Scrapper's Hood", desc: '+40% loot find', mods: { lootPct: 0.4 } },
  ],
  trinket: [
    { id: 'clover', name: 'Rad Clover', desc: '+20% XP, +20% loot', mods: { xpPct: 0.2, lootPct: 0.2 } },
    { id: 'heart', name: 'Mutant Heart', desc: '+3 health regen', mods: { regen: 3 } },
    { id: 'fuse', name: 'Dead Man\'s Fuse', desc: '+1 grenade, +50% grenade damage', mods: { grenadeCount: 1, grenadeDmgPct: 0.5 } },
  ],
};

export const ARMORS = [
  { id: 'rags', name: 'Padded Rags', armor: 4, minLvl: 1 }, { id: 'leather', name: 'Leather Duster', armor: 7, minLvl: 3 },
  { id: 'scrap', name: 'Scrap Armor', armor: 11, minLvl: 7, speed: -0.03 }, { id: 'kevlar', name: 'Kevlar Vest', armor: 14, minLvl: 12 },
  { id: 'hazmat', name: 'Hazmat Suit', armor: 9, minLvl: 5, rad: 0.35 }, { id: 'combat', name: 'Combat Plate', armor: 19, minLvl: 18, speed: -0.04 },
  { id: 'exo', name: 'Exo Frame', armor: 24, minLvl: 24 },
];
export const HELMETS = [
  { id: 'cap', name: 'Work Cap', armor: 2, minLvl: 1 }, { id: 'mask', name: 'Gas Mask', armor: 2, minLvl: 2, rad: 0.15 },
  { id: 'hardhat', name: 'Hard Hat', armor: 4, minLvl: 4 }, { id: 'goggles', name: 'Scav Goggles', armor: 3, minLvl: 6, crit: 0.03 },
  { id: 'riot', name: 'Riot Helmet', armor: 7, minLvl: 10 }, { id: 'nv', name: 'Night-Vision Helm', armor: 8, minLvl: 16, crit: 0.04 },
];
export const TRINKETS = [
  { id: 'dogtag', name: 'Dog Tags' }, { id: 'lighter', name: 'Zippo Lighter' }, { id: 'watch', name: 'Cracked Watch' }, { id: 'photo', name: 'Faded Photo' },
  { id: 'rabbit', name: "Rabbit's Foot" }, { id: 'tooth', name: 'Mutant Fang' }, { id: 'chip', name: 'Pre-War Chip' }, { id: 'medal', name: 'Rusted Medal' },
];

let uidC = 1;
export const nextUid = () => uidC++;
export const setUid = (n) => (uidC = Math.max(uidC, n));

export function rollRarity(rng, luck = 0, minIdx = 0) {
  const w = RARITY.map((r, i) => (i < minIdx ? 0 : r.weight * (i > 0 ? 1 + luck * i * 0.6 : 1)));
  let tot = w.reduce((a, b) => a + b, 0), x = rng.next() * tot;
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; }
  return 0;
}

function rollAffixes(rng, kind, n, ilvl, exclude = []) {
  const code = KIND_CODE[kind];
  const pool = AFFIXES.filter((a) => a.kinds.includes(code) && !exclude.includes(a.stat));
  const out = [];
  for (let i = 0; i < n && pool.length; i++) {
    const a = pool.splice(Math.floor(rng.next() * pool.length), 1)[0];
    const g = 1 + a.grow * (ilvl - 1) * 10;
    let v = (a.min + (a.max - a.min) * rng.next()) * g;
    v = a.stat === 'pierce' ? 1 : Math.round(v * 1000) / 1000;
    out.push({ stat: a.stat, value: v });
  }
  return out;
}

export function makeWeapon(rng, baseId, ilvl, rarityIdx = 0) {
  const base = WEAPONS[baseId], rar = RARITY[rarityIdx];
  const it = { uid: nextUid(), kind: 'weapon', base: baseId, ilvl, rarity: rarityIdx, affixes: rollAffixes(rng, 'weapon', rar.affixes, ilvl), name: base.name };
  if (rar.id === 'legendary') { const L = rng.pick(LEGENDARY.weapon); it.legendary = L.id; it.name = base.name + ' ' + L.name; }
  return it;
}
export function makeArmor(rng, kind, ilvl, rarityIdx = 0) {
  const list = kind === 'armor' ? ARMORS : HELMETS;
  const elig = list.filter((b) => b.minLvl <= ilvl + 2);
  const base = elig[Math.min(elig.length - 1, Math.floor(rng.next() * Math.min(elig.length, 3)) + Math.max(0, elig.length - 3))];
  const rar = RARITY[rarityIdx];
  const it = { uid: nextUid(), kind, base: base.id, ilvl, rarity: rarityIdx, affixes: rollAffixes(rng, kind, rar.affixes, ilvl), name: base.name };
  if (rar.id === 'legendary') { const L = rng.pick(LEGENDARY[kind]); it.legendary = L.id; it.name = L.name; }
  return it;
}
export function makeTrinket(rng, ilvl, rarityIdx = 0) {
  const base = rng.pick(TRINKETS), rar = RARITY[rarityIdx];
  const it = { uid: nextUid(), kind: 'trinket', base: base.id, ilvl, rarity: rarityIdx, affixes: rollAffixes(rng, 'trinket', rar.affixes + 1, ilvl), name: base.name };
  if (rar.id === 'legendary') { const L = rng.pick(LEGENDARY.trinket); it.legendary = L.id; it.name = L.name; }
  return it;
}

export function randomItem(rng, ilvl, luck = 0, opts = {}) {
  const r = rollRarity(rng, luck, opts.minRarity || 0);
  const kindRoll = opts.kind || rng.weighted(['weapon', 'armor', 'helmet', 'trinket'], (k) => ({ weapon: 5, armor: 2, helmet: 2, trinket: 1.5 }[k]));
  if (kindRoll === 'weapon') {
    const elig = Object.values(WEAPONS).filter((w) => w.minLvl <= ilvl + 1 && (!opts.family || w.family === opts.family));
    // prefer weapons near the area's tier
    const w = rng.weighted(elig, (x) => 1 + Math.max(0, 6 - Math.abs(ilvl - x.minLvl - 3)) * 0.4);
    return makeWeapon(rng, w.id, ilvl, r);
  }
  if (kindRoll === 'trinket') return makeTrinket(rng, ilvl, r);
  return makeArmor(rng, kindRoll, ilvl, r);
}

// Item → stat mods contributed when equipped (non-weapon-specific)
export function itemMods(it) {
  const m = {};
  const add = (k, v) => (m[k] = (m[k] ?? 0) + v);
  if (it.kind === 'armor' || it.kind === 'helmet') {
    const base = (it.kind === 'armor' ? ARMORS : HELMETS).find((b) => b.id === it.base);
    add('armor', Math.round(base.armor * (1 + (it.ilvl - 1) * 0.09) * RARITY[it.rarity].mult));
    if (base.rad) add('radResist', base.rad);
    if (base.speed) add('speedPct', base.speed);
    if (base.crit) add('critChance', base.crit);
  }
  // weapon affixes that are weapon-local are applied in weaponRuntime; global ones here
  const local = new Set(['dmgPct', 'fireRatePct', 'reloadPct', 'magPct', 'rangePct', 'pierce', 'knockPct', 'critChance', 'critDmg', 'burnChance', 'shockChance', 'bleedChance', 'blastPct', 'ammoSave', 'eliteDmgPct', 'lifesteal']);
  for (const a of it.affixes) if (!(it.kind === 'weapon' && local.has(a.stat))) add(a.stat, a.value);
  if (it.legendary) {
    const L = (LEGENDARY[it.kind] || []).find((l) => l.id === it.legendary);
    if (L?.mods) for (const k in L.mods) add(k, L.mods[k]);
  }
  return m;
}

export function itemPower(it) {
  // rough comparable score for auto-equip suggestions
  if (it.kind === 'weapon') { const w = WEAPONS[it.base]; const dps = w.dmg * (w.pellets || 1) * w.rate; return dps * weaponDmgScale(it.ilvl) * RARITY[it.rarity].mult * (1 + it.affixes.length * 0.08); }
  return (it.ilvl + 3) * RARITY[it.rarity].mult * (1 + it.affixes.length * 0.15);
}
export function itemValue(it) { return Math.round((5 + it.ilvl * 2) * Math.pow(2, it.rarity)); }
// Scrap sink: raise an item's level by one (base stats scale with ilvl), up to the player's level.
export function upgradeCost(it) { return Math.round((4 + it.ilvl * 1.5) * Math.pow(1.6, it.rarity)); }
export function upgradeItem(it) { it.ilvl++; }
// Caps sink (traders): reroll an item's affixes at its current level, keeping their number.
export function reforgeCost(it) { return Math.round(itemValue(it) * 1.5 + 20); }
export function reforgeItem(rng, it) { if (it.affixes.length) it.affixes = rollAffixes(rng, it.kind, it.affixes.length, it.ilvl); }
export function scrapValue(it) { return Math.round((1 + it.ilvl * 0.3) * Math.pow(1.8, it.rarity)); }

// Build combat-ready weapon stats from item + player stats
export function weaponRuntime(it, S) {
  const b = WEAPONS[it.base], rar = RARITY[it.rarity];
  const loc = {};
  for (const a of it.affixes) loc[a.stat] = (loc[a.stat] ?? 0) + a.value;
  const L = it.legendary && (LEGENDARY.weapon.find((l) => l.id === it.legendary));
  if (L?.mods) for (const k in L.mods) loc[k] = (loc[k] ?? 0) + L.mods[k];
  const famPct = { gun: S.gunPct, sniper: S.sniperPct, melee: S.meleePct, demo: S.demoPct }[b.family] || 0;
  const g = (k) => (S[k] ?? 0) + (loc[k] ?? 0);
  const w = {
    item: it, base: b, id: b.id, family: b.family, name: it.name, proj: b.proj, melee: b.family === 'melee', ammo: b.ammo,
    dmg: b.dmg * weaponDmgScale(it.ilvl) * rar.mult * (1 + g('dmgPct') + famPct),
    rate: b.rate * (1 + g('fireRatePct')),
    range: (b.range || 0) * (1 + g('rangePct')),
    reach: (b.reach || 0) * (1 + S.reachPct), arc: (b.arc || 0) * (1 + S.meleeArcPct),
    speed: b.speed, spread: b.spread || 0, pellets: (b.pellets || 1),
    projectiles: 1 + (b.family === 'melee' ? 0 : S.projectiles) + (L?.flag === 'twin' ? 2 : 0),
    pierce: (b.pierce || 0) + g('pierce'),
    mag: Math.max(1, Math.round((b.mag || 0) * (1 + g('magPct')))), reload: (b.reload || 0) / (1 + g('reloadPct')),
    crit: g('critChance') + (b.crit || 0), critDmg: 1.5 + g('critDmg'),
    knock: (b.knock || 0) * (1 + g('knockPct')), blast: (b.blast || 0) * (1 + g('blastPct')),
    burn: (b.burn || 0) + g('burnChance'), shock: (b.shock || 0) + g('shockChance'), bleed: (b.bleed || 0) + g('bleedChance'),
    lifesteal: g('lifesteal'), ammoSave: g('ammoSave'), eliteDmg: g('eliteDmgPct'), stun: (b.stun || 0) + S.stunChance,
    chain: b.chain || 0, shockwave: (b.shockwave || 0) + (S.shockwave ? 2 * S.shockwave : 0),
    spinup: b.spinup || 0, moveSlow: b.moveSlow || 0, legendary: L?.flag || null, sfx: b.sfx,
  };
  return w;
}
