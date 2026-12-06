// Player stat model. All sources (base, perks, gear, buffs) add into one flat object.
export const BASE_STATS = {
  maxHp: 100, maxHpPct: 0, armor: 0, regen: 0.8, speedPct: 0,
  dmgPct: 0, gunPct: 0, sniperPct: 0, meleePct: 0, demoPct: 0,
  fireRatePct: 0, reloadPct: 0, magPct: 0, rangePct: 0,
  critChance: 0.05, critDmg: 0.6, projectiles: 0, pierce: 0, blastPct: 0, knockPct: 0,
  lifesteal: 0, lifeOnKill: 0, pickupR: 2.6, xpPct: 0, lootPct: 0,
  dashCdPct: 0, dashCharges: 1, radResist: 0, grenadeDmgPct: 0, grenadeCdPct: 0, grenadeCount: 0,
  thorns: 0, burnChance: 0, shockChance: 0, bleedChance: 0, elemDmgPct: 0,
  turret: 0, drone: 0, dodge: 0, ammoSave: 0, frenzy: 0, execute: 0, meleeArcPct: 0, reachPct: 0,
  firstShot: 0, closeDmg: 0, farDmg: 0, eliteDmgPct: 0, medkitPct: 0, stunChance: 0, moveShoot: 0, shockwave: 0,
  akimbo: 0, dualRate: 0, dualCrit: 0, twinRate: 0, quickDraw: 0,
};

export const STAT_LABELS = {
  maxHp: ['Max health', 'flat'], maxHpPct: ['Max health', 'pct'], armor: ['Armor', 'flat'], regen: ['Health regen', 'regen'], speedPct: ['Move speed', 'pct'],
  dmgPct: ['Damage', 'pct'], gunPct: ['Gun damage', 'pct'], sniperPct: ['Rifle damage', 'pct'], meleePct: ['Melee damage', 'pct'], demoPct: ['Demolition damage', 'pct'],
  fireRatePct: ['Attack speed', 'pct'], reloadPct: ['Reload speed', 'pct'], magPct: ['Magazine size', 'pct'], rangePct: ['Range', 'pct'],
  critChance: ['Crit chance', 'pct'], critDmg: ['Crit damage', 'pct'], projectiles: ['Extra projectiles', 'flat'], pierce: ['Pierce', 'flat'], blastPct: ['Blast radius', 'pct'], knockPct: ['Knockback', 'pct'],
  lifesteal: ['Lifesteal', 'pct'], lifeOnKill: ['Health on kill', 'flat'], pickupR: ['Pickup radius', 'flat'], xpPct: ['XP gain', 'pct'], lootPct: ['Loot find', 'pct'],
  dashCdPct: ['Dash cooldown', 'pctneg'], dashCharges: ['Dash charges', 'flat'], radResist: ['Radiation resist', 'pct'], grenadeDmgPct: ['Grenade damage', 'pct'], grenadeCdPct: ['Grenade cooldown', 'pctneg'], grenadeCount: ['Grenade capacity', 'flat'],
  thorns: ['Thorns', 'flat'], burnChance: ['Burn chance', 'pct'], shockChance: ['Shock chance', 'pct'], bleedChance: ['Bleed chance', 'pct'], elemDmgPct: ['Elemental damage', 'pct'],
  turret: ['Auto-turret', 'flat'], drone: ['Combat drone', 'flat'], dodge: ['Dodge chance', 'pct'], ammoSave: ['Ammo save chance', 'pct'], frenzy: ['Kill frenzy', 'pct'], execute: ['Execute threshold', 'pct'],
  meleeArcPct: ['Swing arc', 'pct'], reachPct: ['Melee reach', 'pct'], firstShot: ['First-shot damage', 'pct'], closeDmg: ['Close-range damage', 'pct'], farDmg: ['Long-range damage', 'pct'], eliteDmgPct: ['Damage vs elites/bosses', 'pct'],
  akimbo: ['Akimbo training', 'flat'], dualRate: ['Dual-wield fire rate', 'pct'], dualCrit: ['Dual-wield crit chance', 'pct'], twinRate: ['Twin-blade attack speed', 'pct'], quickDraw: ['Quick draw', 'flat'],
  medkitPct: ['Medkit healing', 'pct'], stunChance: ['Stun chance', 'pct'], moveShoot: ['Accuracy while moving', 'pct'], shockwave: ['Melee shockwave', 'flat'],
};

export function fmtStat(k, v) {
  const [label, kind] = STAT_LABELS[k] || [k, 'flat'];
  if (kind === 'pct') return `+${Math.round(v * 100)}% ${label}`;
  if (kind === 'pctneg') return `-${Math.round(v * 100)}% ${label}`;
  if (kind === 'regen') return `+${v.toFixed(1)}/s ${label}`;
  return `+${Math.round(v * 10) / 10} ${label}`;
}

export function computeStats(sources) {
  const s = { ...BASE_STATS };
  for (const src of sources) if (src) for (const k in src) s[k] = (s[k] ?? 0) + src[k];
  s.maxHpTotal = Math.round(s.maxHp * (1 + s.maxHpPct));
  return s;
}
