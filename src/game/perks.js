// Level-up perks. Each rank adds `mods` to stats. tags drive build-weighted offers.
export const PERKS = [
  // General survival
  { id: 'tough', name: 'Thick Skin', tags: ['general'], max: 5, mods: { maxHp: 20 }, desc: '+20 max health' },
  { id: 'armor', name: 'Scrap Plating', tags: ['general'], max: 5, mods: { armor: 6 }, desc: '+6 armor' },
  { id: 'regen', name: 'Stim Habit', tags: ['general'], max: 5, mods: { regen: 0.8 }, desc: '+0.8 health regen/s' },
  { id: 'fast', name: 'Light Feet', tags: ['general'], max: 4, mods: { speedPct: 0.07 }, desc: '+7% move speed' },
  { id: 'scav', name: 'Scavenger', tags: ['general'], max: 4, mods: { lootPct: 0.15, pickupR: 0.6 }, desc: '+15% loot find, +0.6 m pickup radius' },
  { id: 'learn', name: 'Quick Learner', tags: ['general'], max: 3, mods: { xpPct: 0.1 }, desc: '+10% XP' },
  { id: 'rad', name: 'Rad Sponge', tags: ['general'], max: 3, mods: { radResist: 0.2 }, desc: '+20% radiation resistance' },
  { id: 'dash', name: 'Evasive', tags: ['general'], max: 3, mods: { dashCdPct: 0.15, dodge: 0.03 }, desc: '-15% dash cooldown, +3% dodge' },
  { id: 'dash2', name: 'Double Dash', tags: ['general'], max: 1, minLvl: 6, mods: { dashCharges: 1 }, desc: '+1 dash charge' },
  { id: 'brutal', name: 'Brutality', tags: ['general'], max: 5, mods: { dmgPct: 0.08 }, desc: '+8% all damage' },
  { id: 'crit', name: 'Weak Spots', tags: ['general', 'sniper', 'gun'], max: 5, mods: { critChance: 0.04 }, desc: '+4% crit chance' },
  { id: 'critd', name: 'Deadeye', tags: ['sniper', 'gun'], max: 4, mods: { critDmg: 0.25 }, desc: '+25% crit damage' },
  { id: 'vamp', name: 'Bloodthirst', tags: ['general', 'melee'], max: 3, mods: { lifesteal: 0.015 }, desc: '+1.5% lifesteal' },
  { id: 'kill', name: 'Second Wind', tags: ['general'], max: 3, mods: { lifeOnKill: 1.5 }, desc: '+1.5 health per kill' },
  { id: 'medic', name: 'Field Medic', tags: ['general'], max: 2, mods: { medkitPct: 0.3 }, desc: '+30% medkit healing' },
  { id: 'hunter', name: 'Big Game Hunter', tags: ['general', 'sniper'], max: 3, minLvl: 5, mods: { eliteDmgPct: 0.15 }, desc: '+15% damage vs elites & bosses' },
  // Gunslinger
  { id: 'trigger', name: 'Hair Trigger', tags: ['gun'], max: 5, mods: { fireRatePct: 0.08 }, desc: '+8% fire rate' },
  { id: 'gunner', name: 'Gun Nut', tags: ['gun'], max: 5, mods: { gunPct: 0.12 }, desc: '+12% gun damage' },
  { id: 'mag', name: 'Extended Mags', tags: ['gun', 'demo', 'sniper'], max: 3, mods: { magPct: 0.25 }, desc: '+25% magazine size' },
  { id: 'reload', name: 'Speed Loader', tags: ['gun', 'sniper', 'demo'], max: 3, mods: { reloadPct: 0.15 }, desc: '+15% reload speed' },
  { id: 'multi', name: 'Split Shot', tags: ['gun'], max: 2, minLvl: 5, mods: { projectiles: 1, dmgPct: -0.08 }, desc: '+1 projectile, -8% damage' },
  { id: 'frenzy', name: 'Kill Frenzy', tags: ['gun', 'melee'], max: 3, minLvl: 4, mods: { frenzy: 0.1 }, desc: 'Kills grant +10% attack speed for 3s (stacks 5x)' },
  { id: 'runngun', name: 'Run & Gun', tags: ['gun'], max: 2, mods: { moveShoot: 0.5, speedPct: 0.04 }, desc: 'Tighter spread while moving, +4% speed' },
  { id: 'thrift', name: 'Thrifty', tags: ['gun', 'demo', 'sniper'], max: 3, mods: { ammoSave: 0.12 }, desc: '12% chance to not use ammo' },
  { id: 'shock', name: 'Tesla Rounds', tags: ['gun', 'demo'], max: 3, minLvl: 6, mods: { shockChance: 0.08 }, desc: '8% chance to chain lightning' },
  // Dual wielding & weapon handling
  { id: 'akimbo', name: 'Akimbo', tags: ['dual'], max: 3, mods: { akimbo: 1, dualRate: 0.08 }, desc: 'Removes the dual-wield penalty, +8% fire rate while dual wielding' },
  { id: 'gunkata', name: 'Gun Kata', tags: ['dual'], max: 3, minLvl: 4, mods: { dualCrit: 0.05, moveShoot: 0.2 }, desc: '+5% crit while dual wielding, tighter spread on the move' },
  { id: 'twinblades', name: 'Twin Blades', tags: ['dualmelee'], max: 3, mods: { twinRate: 0.12 }, desc: '+12% attack speed and more bleed with two blades' },
  { id: 'quickdraw', name: 'Quick Draw', tags: ['general'], max: 2, minLvl: 3, mods: { quickDraw: 1 }, desc: 'Instant melee/ranged switching; the first hit after a switch deals +40% damage' },
  // Marksman
  { id: 'sniper', name: 'Marksman', tags: ['sniper'], max: 5, mods: { sniperPct: 0.14 }, desc: '+14% rifle damage' },
  { id: 'pierce', name: 'Penetrator', tags: ['sniper', 'gun'], max: 3, mods: { pierce: 1 }, desc: '+1 pierce' },
  { id: 'range', name: 'Long Sight', tags: ['sniper'], max: 3, mods: { rangePct: 0.12, farDmg: 0.08 }, desc: '+12% range, +8% damage at long range' },
  { id: 'first', name: 'Opening Shot', tags: ['sniper'], max: 3, mods: { firstShot: 0.4 }, desc: '+40% damage vs full-health enemies' },
  { id: 'exec', name: 'Executioner', tags: ['sniper', 'melee'], max: 3, minLvl: 6, mods: { execute: 0.05 }, desc: 'Instantly kill non-boss enemies below 5% health' },
  { id: 'steady', name: 'Steady Aim', tags: ['sniper'], max: 3, mods: { fireRatePct: 0.06, critChance: 0.02 }, desc: '+6% fire rate, +2% crit' },
  // Brawler
  { id: 'melee', name: 'Heavy Hitter', tags: ['melee'], max: 5, mods: { meleePct: 0.15 }, desc: '+15% melee damage' },
  { id: 'reach', name: 'Long Arms', tags: ['melee'], max: 3, mods: { reachPct: 0.12, meleeArcPct: 0.1 }, desc: '+12% reach, +10% swing arc' },
  { id: 'thorns', name: 'Barbed Armor', tags: ['melee', 'general'], max: 4, mods: { thorns: 6, armor: 3 }, desc: 'Reflect 6 damage to attackers, +3 armor' },
  { id: 'bleed', name: 'Serrated', tags: ['melee'], max: 3, mods: { bleedChance: 0.15 }, desc: '+15% bleed chance' },
  { id: 'knock', name: 'Haymaker', tags: ['melee', 'demo'], max: 3, mods: { knockPct: 0.3, stunChance: 0.05 }, desc: '+30% knockback, +5% stun' },
  { id: 'jugg', name: 'Juggernaut', tags: ['melee'], max: 3, mods: { maxHpPct: 0.08, armor: 5 }, desc: '+8% max health, +5 armor' },
  { id: 'swing', name: 'Flurry', tags: ['melee'], max: 4, mods: { fireRatePct: 0.08 }, desc: '+8% attack speed' },
  { id: 'quake', name: 'Earthshaker', tags: ['melee'], max: 2, minLvl: 7, mods: { shockwave: 1 }, desc: 'Melee hits release a damaging shockwave' },
  { id: 'close', name: 'Point Blank', tags: ['melee', 'demo'], max: 3, mods: { closeDmg: 0.12 }, desc: '+12% damage within 4 m' },
  // Demolitionist / Engineer
  { id: 'demo', name: 'Demolition Expert', tags: ['demo'], max: 5, mods: { demoPct: 0.13 }, desc: '+13% demolition damage' },
  { id: 'blast', name: 'Bigger Booms', tags: ['demo'], max: 3, mods: { blastPct: 0.15 }, desc: '+15% blast radius' },
  { id: 'nade', name: 'Grenadier', tags: ['demo', 'general'], max: 3, mods: { grenadeDmgPct: 0.25, grenadeCdPct: 0.12 }, desc: '+25% grenade damage, -12% grenade cooldown' },
  { id: 'nade2', name: 'Bandolier', tags: ['demo'], max: 2, mods: { grenadeCount: 1 }, desc: '+1 grenade capacity' },
  { id: 'burn', name: 'Pyromaniac', tags: ['demo'], max: 3, mods: { burnChance: 0.12, elemDmgPct: 0.15 }, desc: '+12% burn chance, +15% elemental damage' },
  { id: 'turret', name: 'Auto-Turret', tags: ['demo', 'engineer'], max: 4, minLvl: 3, mods: { turret: 1 }, desc: 'Periodically deploy a turret (rank = turret level)' },
  { id: 'drone', name: 'Combat Drone', tags: ['demo', 'engineer'], max: 4, minLvl: 5, mods: { drone: 1 }, desc: 'A drone orbits you and fires at enemies' },
];
export const PERK_BY_ID = Object.fromEntries(PERKS.map((p) => [p.id, p]));

export function perkMods(perkRanks) {
  const out = {};
  for (const id in perkRanks) {
    const p = PERK_BY_ID[id], r = perkRanks[id];
    for (const k in p.mods) out[k] = (out[k] ?? 0) + p.mods[k] * r;
  }
  return out;
}

// Offer 3 perks weighted by the families of equipped weapons.
export function rollPerks(rng, perkRanks, level, familyWeights, n = 3) {
  const avail = PERKS.filter((p) => (perkRanks[p.id] || 0) < p.max && (p.minLvl || 0) <= level);
  const w = (p) => {
    let best = 0.5;
    for (const t of p.tags) best = Math.max(best, t === 'general' ? 1.6 : t === 'engineer' ? (familyWeights.demo || 0) * 2 + 0.5 : (familyWeights[t] || 0) * 3 + 0.35);
    if (perkRanks[p.id]) best *= 1.25; // slight bias to deepen builds
    return best;
  };
  const out = [];
  const pool = avail.slice();
  while (out.length < n && pool.length) {
    const p = rng.weighted(pool, w);
    out.push(p); pool.splice(pool.indexOf(p), 1);
  }
  return out;
}
