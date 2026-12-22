// Meta progression: isotopes earned by every run (kept on death) and permanent Shelter upgrades
// bought with them. Upgrades are snapshotted into `g.runMeta` when a run starts (and saved with it).
import { condMult } from './conditions.js';
import { DIFFICULTY } from './enemyTypes.js';

const KEY = 'rad.meta';

// cost of the next rank: costs[rank]
export const UPGRADES = [
  // Vitals
  { id: 'hp', branch: 'vitals', name: 'Reinforced Body', costs: [40, 70, 110, 160, 230], desc: (n) => `+${12 * n} max health`, mods: (n) => ({ maxHp: 12 * n }) },
  { id: 'plate', branch: 'vitals', name: 'Plated Vest', costs: [50, 90, 140, 200], desc: (n) => `+${5 * n} armor`, mods: (n) => ({ armor: 5 * n }) },
  { id: 'regen', branch: 'vitals', name: 'Stim Implant', costs: [60, 110, 180], desc: (n) => `+${(0.3 * n).toFixed(1)}/s health regen`, mods: (n) => ({ regen: 0.3 * n }) },
  { id: 'meds', branch: 'vitals', name: 'Field Medic', costs: [50, 100], desc: (n) => `Start with ${n} extra medkit${n > 1 ? 's' : ''}, +${15 * n}% medkit healing`, mods: (n) => ({ medkitPct: 0.15 * n }) },
  // Arsenal
  { id: 'armory', branch: 'arsenal', name: 'Armory', costs: [80, 200, 400], desc: (n) => `Starting weapons are ${['', 'uncommon', 'rare', 'epic'][n]}` },
  { id: 'dmg', branch: 'arsenal', name: 'Gunsmith', costs: [60, 100, 150, 220, 300], desc: (n) => `+${5 * n}% damage`, mods: (n) => ({ dmgPct: 0.05 * n }) },
  { id: 'ammo', branch: 'arsenal', name: 'Ammo Cache', costs: [40, 90], desc: (n) => `+${50 * n}% starting ammo, +${n} grenade${n > 1 ? 's' : ''}` },
  { id: 'gren', branch: 'arsenal', name: 'Grenadier', costs: [70, 140], desc: (n) => `+${n} grenade capacity, +${10 * n}% grenade damage`, mods: (n) => ({ grenadeCount: n, grenadeDmgPct: 0.1 * n }) },
  // Survival
  { id: 'rad', branch: 'survival', name: 'Lead Lining', costs: [50, 90, 140], desc: (n) => `+${8 * n}% radiation resist`, mods: (n) => ({ radResist: 0.08 * n }) },
  { id: 'speed', branch: 'survival', name: 'Trail Legs', costs: [60, 110, 170], desc: (n) => `+${4 * n}% move speed`, mods: (n) => ({ speedPct: 0.04 * n }) },
  { id: 'dash', branch: 'survival', name: 'Light Pack', costs: [250], desc: () => '+1 dash charge', mods: () => ({ dashCharges: 1 }) },
  { id: 'lab', branch: 'survival', name: 'Mutagen Lab', costs: [120, 260], desc: (n) => ['', 'Mutations offer 4 choices', 'Mutations offer 4 choices and one reroll'][n] },
  { id: 'gear', branch: 'survival', name: 'Quartermaster', costs: [70, 140, 260], desc: (n) => ['', 'Start with uncommon armor', 'Start with uncommon armor and helmet', 'Start with rare armor and helmet'][n] },
  // Trade
  { id: 'barter', branch: 'trade', name: 'Haggler', costs: [40, 80, 130], desc: (n) => `-${8 * n}% trader prices` },
  { id: 'stash', branch: 'trade', name: 'Hidden Stash', costs: [30, 60, 100], desc: (n) => `Start with ${40 * n} caps and ${25 * n} scrap` },
  { id: 'loot', branch: 'trade', name: "Scavenger's Eye", costs: [70, 120, 190], desc: (n) => `+${8 * n}% loot find`, mods: (n) => ({ lootPct: 0.08 * n }) },
  { id: 'bag', branch: 'trade', name: 'Bigger Pack', costs: [60, 130], desc: (n) => `+${4 * n} backpack slots` },
  // Recon
  { id: 'xp', branch: 'recon', name: 'Field Training', costs: [60, 110, 170], desc: (n) => `+${8 * n}% XP`, mods: (n) => ({ xpPct: 0.08 * n }) },
  { id: 'perk', branch: 'recon', name: 'Head Start', costs: [150, 350], desc: (n) => `Pick ${n} free perk${n > 1 ? 's' : ''} at the start of a run` },
  { id: 'magnet', branch: 'recon', name: 'Magnet Rig', costs: [30, 60], desc: (n) => `+${(0.8 * n).toFixed(1)} m pickup radius`, mods: (n) => ({ pickupR: 0.8 * n }) },
  { id: 'crit', branch: 'recon', name: 'Spotter', costs: [60, 110, 170], desc: (n) => `+${3 * n}% crit chance`, mods: (n) => ({ critChance: 0.03 * n }) },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const BRANCHES = [['vitals', 'Vitals'], ['arsenal', 'Arsenal'], ['survival', 'Survival'], ['trade', 'Trade'], ['recon', 'Recon']];

export const Meta = {
  load() {
    let m;
    try { m = { iso: 0, total: 0, up: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { m = { iso: 0, total: 0, up: {} }; }
    if (!m.fix1) { // one-time: vault visits used to count as ~283 km and paid tens of thousands of isotopes; wipe Shelters built on that
      if (m.total > 5000) {
        m = { iso: 0, total: 0, up: {} };
        try { const run = JSON.parse(localStorage.getItem('rad.run') || 'null'); if (run?.meta) { run.meta = null; localStorage.setItem('rad.run', JSON.stringify(run)); } } catch { /* no run */ }
      }
      m.fix1 = true; this.save(m);
    }
    return m;
  },
  save(m) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* storage full */ } },
  rank(m, id) { return m.up[id] || 0; },
  nextCost(m, id) { const u = UPGRADE_BY_ID[id], r = this.rank(m, id); return r < u.costs.length ? u.costs[r] : null; },
  buy(m, id) { const c = this.nextCost(m, id); if (c == null || m.iso < c) return false; m.iso -= c; m.up[id] = this.rank(m, id) + 1; this.save(m); return true; },
  add(m, n) { m.iso += n; m.total += n; this.save(m); },
};

// The run's snapshot of the Shelter: stat mods plus starting resources (applied in Game.newRun).
export function runMeta(m) {
  const r = (id) => m.up[id] || 0, mods = {};
  for (const u of UPGRADES) if (u.mods && r(u.id)) for (const [k, v] of Object.entries(u.mods(r(u.id)))) mods[k] = (mods[k] || 0) + v;
  return {
    mods, rarity: r('armory'), meds: r('meds'), ammo: 1 + 0.5 * r('ammo'), grenades: r('ammo'), gear: r('gear'),
    mutChoices: 3 + (r('lab') >= 1 ? 1 : 0), mutRerolls: r('lab') >= 2 ? 1 : 0, barter: 1 - 0.08 * r('barter'), caps: 40 * r('stash'), scrap: 25 * r('stash'), bag: 4 * r('bag'), perks: r('perk'),
  };
}

// Isotopes for a finished run (death or victory). Expeditions pay half (they are about a third as long).
export function isotopesFor(rec) {
  const prog = Math.min(3600, rec.prog ?? rec.maxDist ?? 0); // capped: a run is 2.8 km (as if) to the Epicenter
  const base = prog / 20 + rec.kills / 12 + (rec.bosses || 0) * 30 + (rec.vaults || 0) * 15 + rec.level * 3 + (rec.won ? 150 : 0);
  const diff = DIFFICULTY[rec.diff]?.iso ?? 1;
  return Math.max(1, Math.round(base * diff * condMult(rec.conds) * (rec.mode === 'expedition' ? 0.5 : 1)));
}
