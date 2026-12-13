// Run conditions (optional modifiers that raise the isotope payout), the daily expedition and
// shareable seed codes. A run's conditions live in `g.conds` ({ id: true }); systems check them directly.
import { hash2 } from '../core/rng.js';
import { KITS } from '../core/save.js';

export const CONDITIONS = [
  { id: 'night', name: 'Long Night', bonus: 0.3, desc: 'The sun never rises: night danger and night loot, all run long.' },
  { id: 'acid', name: 'Acid Season', bonus: 0.2, desc: 'Acid rain never stops: thick fog and a steady trickle of radiation.' },
  { id: 'scarce', name: 'Scarcity', bonus: 0.35, desc: 'Half the medkits, ammo, scrap and caps; traders charge 50% more.' },
  { id: 'horde', name: 'Horde', bonus: 0.4, desc: '60% more creatures roam the wastes.' },
  { id: 'glass', name: 'Glass Cannon', bonus: 0.3, desc: '+50% damage, but half your max health.' },
  { id: 'ironman', name: 'Ironman', bonus: 0.35, desc: 'No outposts beyond Last Light: no more traders or safe havens.' },
  { id: 'hot', name: 'Hot Zone', bonus: 0.3, desc: 'Double radiation everywhere, and your body clears it half as fast.' },
  { id: 'elite', name: 'Elite Hunt', bonus: 0.3, desc: 'Elites are three times as common.' },
];
export const COND_BY_ID = Object.fromEntries(CONDITIONS.map((c) => [c.id, c]));
export const condSet = (ids = []) => Object.fromEntries(ids.filter((id) => COND_BY_ID[id]).map((id) => [id, true]));
export const condIds = (set) => CONDITIONS.filter((c) => set?.[c.id]).map((c) => c.id);
export const condMult = (ids = []) => 1 + ids.reduce((a, id) => a + (COND_BY_ID[id]?.bonus || 0), 0);
export const condNames = (ids = []) => ids.map((id) => COND_BY_ID[id]?.name).filter(Boolean).join(', ');

// --- seed codes: seed (32 bits) + mode (1 bit) + conditions (8 bits), Crockford base32, "XXX-XXX-XXX" ---
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
// ending sits above the seed (2 bits), so codes made before endings existed still decode (as Epicenter)
const ENDS = ['epicenter', 'evac', 'vault0'];
export function encodeSeed(seed, mode, ids = [], ending = 'epicenter') {
  let mask = 0; CONDITIONS.forEach((c, i) => { if (ids.includes(c.id)) mask |= 1 << i; });
  let n = Math.max(0, ENDS.indexOf(ending)) * 2 ** 41 + (seed >>> 0) * 512 + (mode === 'expedition' ? 256 : 0) + mask, s = '';
  for (let i = 0; i < 9; i++) { s = B32[n % 32] + s; n = Math.floor(n / 32); }
  return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
}
export function decodeSeed(code) {
  const s = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 9) return null;
  let n = 0;
  for (const ch of s) { const v = B32.indexOf(ch); if (v < 0) return null; n = n * 32 + v; }
  const mask = n % 256, mode = Math.floor(n / 256) % 2 ? 'expedition' : 'full', seed = Math.floor(n / 512) % 2 ** 32, ending = ENDS[Math.floor(n / 2 ** 41)] || 'epicenter';
  return { seed, mode, ending, conds: CONDITIONS.filter((c, i) => mask & (1 << i)).map((c) => c.id) };
}

// --- daily expedition: same seed, kit and two conditions for everyone on a given (local) date; no Shelter upgrades ---
const DAY0 = Date.UTC(2026, 11, 1);
export function dailyKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function daily(d = new Date()) {
  const key = dailyKey(d), [y, m, dd] = key.split('-').map(Number), num = Math.round((Date.UTC(y, m - 1, dd) - DAY0) / 864e5) + 1;
  const h = hash2(0xda11, y * 400 + m * 31 + dd, 7) >>> 0;
  const c1 = h % CONDITIONS.length; let c2 = (h >>> 8) % (CONDITIONS.length - 1); if (c2 >= c1) c2++;
  return { key, num, seed: hash2(0x5eedda, y, m * 32 + dd) >>> 0, kit: KITS[(h >>> 16) % KITS.length].id, conds: [CONDITIONS[c1].id, CONDITIONS[c2].id], diff: 'wastelander', mode: 'expedition' };
}
export function dailyScore(rec) {
  const prog = Math.min(3600, rec.prog ?? 0);
  return Math.round(prog / 5 + rec.kills * 2 + (rec.bosses || 0) * 150 + (rec.vaults || 0) * 60 + rec.level * 10 + (rec.won ? 2000 + Math.max(0, 1800 - rec.time) : 0));
}
const DKEY = 'rad.daily';
export const Daily = {
  all() { try { return JSON.parse(localStorage.getItem(DKEY) || '{}'); } catch { return {}; } },
  get(key) { return this.all()[key] || { best: 0, attempts: 0, rec: null }; },
  start(key) { const a = this.all(), e = a[key] || { best: 0, attempts: 0, rec: null }; e.attempts++; a[key] = e; this.save(a); },
  // returns true for a new best
  submit(key, score, rec) {
    const a = this.all(), e = a[key] || { best: 0, attempts: 1, rec: null }, nb = score > e.best;
    if (nb) { e.best = score; e.rec = { level: rec.level, kills: rec.kills, maxDist: rec.maxDist, won: rec.won, time: rec.time, bosses: rec.bosses }; }
    a[key] = e; this.save(a); return nb;
  },
  save(a) { const keys = Object.keys(a).sort().slice(-14); try { localStorage.setItem(DKEY, JSON.stringify(Object.fromEntries(keys.map((k) => [k, a[k]])))); } catch { /* full */ } },
};
export function shareText(D, e) {
  const r = e.rec || {};
  return `RADIATION Daily #${D.num} (${D.key})\nScore ${e.best} · ${r.won ? 'Epicenter cleared' : Math.round(r.maxDist || 0) + ' m'} · ${r.kills || 0} kills · Lv ${r.level || 1}\nConditions: ${condNames(D.conds)}\nhttps://gstipi.github.io/radiation/`;
}
