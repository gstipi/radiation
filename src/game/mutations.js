// Radiation mutations: crossing a radiation threshold (MUT_AT) offers a choice of mutations, each
// with an upside and a drawback, that last for the rest of the run. Stat parts go through `mods`
// (added in Player.recalc); special behaviour uses `flag` (Player.mutFlags).
export const MUT_AT = [300, 550, 800];

export const MUTATIONS = [
  { id: 'heart', name: 'Second Heart', up: 'Once per run, cheat death and get back up at half health', down: '-15% max health', mods: { maxHpPct: -0.15 }, flag: 'revive' },
  { id: 'glow', name: 'Glow Skin', up: 'Your skin burns nearby creatures (radiation damage every half second)', down: '-25% radiation resist', mods: { radResist: -0.25 }, flag: 'aura' },
  { id: 'hide', name: 'Thick Hide', up: '+25 armor', down: '-10% move speed', mods: { armor: 25, speedPct: -0.1 } },
  { id: 'eyes', name: 'Extra Eyes', up: '+8% crit chance, +15% range', down: '-1.0 m pickup radius', mods: { critChance: 0.08, rangePct: 0.15, pickupR: -1 } },
  { id: 'adrenal', name: 'Adrenal Gland', up: '+20% attack speed', down: '-0.4/s health regen', mods: { fireRatePct: 0.2, regen: -0.4 } },
  { id: 'ferro', name: 'Ferro Blood', up: '+30% max health', down: '-15% damage', mods: { maxHpPct: 0.3, dmgPct: -0.15 } },
  { id: 'battery', name: 'Rad Battery', up: '+22% damage', down: 'Your body clears radiation 40% slower', mods: { dmgPct: 0.22 }, flag: 'slowClear' },
  { id: 'leech', name: 'Leech Mouth', up: '+4% lifesteal', down: '-25% medkit healing', mods: { lifesteal: 0.04, medkitPct: -0.25 } },
  { id: 'spines', name: 'Spined Back', up: 'Reflect 18 damage to attackers', down: '-8% move speed', mods: { thorns: 18, speedPct: -0.08 } },
  { id: 'twitch', name: 'Twitch Fibers', up: '+15% move speed, -25% dash cooldown', down: '-10 armor', mods: { speedPct: 0.15, dashCdPct: 0.25, armor: -10 } },
  { id: 'hollow', name: 'Hollow Bones', up: '+12% dodge chance', down: '-15% max health', mods: { dodge: 0.12, maxHpPct: -0.15 } },
  { id: 'hive', name: 'Hive Mind', up: 'A combat drone (a buzzing tumour) fights at your side', down: '-10% damage', mods: { drone: 1, dmgPct: -0.1 } },
  { id: 'blades', name: 'Bone Blades', up: '+30% melee damage, +15% melee reach', down: '-20% gun damage', mods: { meleePct: 0.3, reachPct: 0.15, gunPct: -0.2 } },
  { id: 'lens', name: 'Eagle Lens', up: '+25% rifle damage, +10% range', down: '-10% attack speed', mods: { sniperPct: 0.25, rangePct: 0.1, fireRatePct: -0.1 } },
  { id: 'fever', name: 'Burning Blood', up: '+15% burn chance on hits', down: 'Fire burns you 50% harder', mods: { burnChance: 0.15 }, flag: 'fireWeak' },
  { id: 'gills', name: 'Rad Gills', up: 'Toxic pools heal you instead of irradiating you', down: '-10% XP gain', mods: { xpPct: -0.1 }, flag: 'gills' },
];
export const MUT_BY_ID = Object.fromEntries(MUTATIONS.map((m) => [m.id, m]));

export function rollMutations(rng, owned, n = 3) {
  const pool = MUTATIONS.filter((m) => !owned.includes(m.id));
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]);
  return out;
}
export function mutMods(ids) { const s = {}; for (const id of ids) { const m = MUT_BY_ID[id]; if (m) for (const k in m.mods) s[k] = (s[k] || 0) + m.mods[k]; } return s; }
export function mutFlags(ids) { const f = {}; for (const id of ids) { const m = MUT_BY_ID[id]; if (m?.flag) f[m.flag] = true; } return f; }
