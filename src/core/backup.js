// Save backup: everything the game stores (all `rad.*` keys) as one JSON file, and reading it back.
// A backup may come from anywhere, so nothing in it is trusted: unknown keys are dropped, text loses the characters
// that could become markup, photos must be plain JPEG data, and items must use bases the game knows.
import { WEAPONS } from '../game/weapons.js';
import { ARMORS, HELMETS, TRINKETS } from '../game/loot.js';
import { STAT_LABELS } from '../game/stats.js';
import { UPGRADES } from '../game/meta.js';
import { DIFFICULTY } from '../game/enemyTypes.js';

const KEYS = ['settings', 'run', 'hall', 'life', 'meta', 'nemesis', 'daily', 'tips'];
const MAX = 6e6;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, d = 0) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export function makeBackup(store = localStorage) {
  const data = {};
  for (const k of KEYS) { const v = store.getItem('rad.' + k); if (v) try { data[k] = JSON.parse(v); } catch { /* skip a broken entry */ } }
  return JSON.stringify({ app: 'radiation', v: 1, date: new Date().toISOString(), data });
}

function clean(v, depth = 0) {
  if (typeof v === 'string') return v.replace(/[<>"`&\\]/g, '').slice(0, 400);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v === null || typeof v === 'boolean') return v;
  if (depth > 12) return null;
  if (Array.isArray(v)) return v.slice(0, 2000).map((x) => clean(x, depth + 1));
  if (isObj(v)) { const o = {}; for (const [k, x] of Object.entries(v)) if (/^[\w:,.-]{1,40}$/.test(k) && k !== '__proto__' && k !== 'constructor') o[k] = clean(x, depth + 1); return o; }
  return null;
}

const BASES = { weapon: (b) => Object.hasOwn(WEAPONS, b), armor: (b) => ARMORS.some((x) => x.id === b), helmet: (b) => HELMETS.some((x) => x.id === b), trinket: (b) => TRINKETS.some((x) => x.id === b) };
export function validItem(it) {
  if (!isObj(it) || !Object.hasOwn(BASES, it.kind) || !BASES[it.kind](it.base) || ![0, 1, 2, 3, 4].includes(it.rarity) || typeof it.name !== 'string') return null;
  it.ilvl = Math.round(num(it.ilvl, 1, 500, 1));
  it.affixes = (Array.isArray(it.affixes) ? it.affixes : []).filter((a) => isObj(a) && Object.hasOwn(STAT_LABELS, a.stat) && Number.isFinite(a.value)).slice(0, 12);
  return it;
}

// Returns { data, summary } or throws an Error whose message can be shown.
export function readBackup(text) {
  if (typeof text !== 'string' || text.length > MAX) throw new Error('That file is too big to be a RADIATION backup.');
  let j; try { j = JSON.parse(text); } catch { throw new Error('That file isn’t a RADIATION backup.'); }
  if (!isObj(j) || j.app !== 'radiation' || !isObj(j.data)) throw new Error('That file isn’t a RADIATION backup.');
  if (!(j.v <= 1)) throw new Error('This backup was made by a newer version of the game. Reload the game and try again.');
  const src = j.data, data = {};
  for (const k of KEYS) if (src[k] !== undefined && src[k] !== null) {
    if (k === 'hall') {
      if (!Array.isArray(src.hall)) continue;
      data.hall = src.hall.slice(0, 30).filter(isObj).map((r) => { const o = clean(r); if (typeof r.thumb === 'string' && r.thumb.length < 60000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.thumb)) o.thumb = r.thumb; else delete o.thumb; if (o.legacy) o.legacy = validItem(o.legacy); return o; });
    } else if (isObj(src[k])) data[k] = clean(src[k]);
  }
  if (data.meta) { const up = isObj(data.meta.up) ? data.meta.up : {}; data.meta = { ...data.meta, fix1: true, iso: Math.round(num(data.meta.iso, 0, 1e7)), total: Math.round(num(data.meta.total, 0, 1e8)), up: Object.fromEntries(UPGRADES.filter((u) => up[u.id] > 0).map((u) => [u.id, Math.round(num(up[u.id], 0, u.costs.length))])) }; }
  const p = data.run?.p;
  if (data.run) {
    if (!isObj(p) || !Number.isFinite(data.run.seed) || !Object.hasOwn(DIFFICULTY, data.run.diff) || !Array.isArray(p.weapons)) delete data.run;
    else {
      p.weapons = p.weapons.slice(0, 4).map((w) => validItem(w)); p.backpack = (Array.isArray(p.backpack) ? p.backpack : []).map(validItem).filter(Boolean);
      const eq = isObj(p.equip) ? p.equip : {}; p.equip = Object.fromEntries(['armor', 'helmet', 'trinket1', 'trinket2'].map((s) => [s, validItem(eq[s])]));
      data.run.ground = (Array.isArray(data.run.ground) ? data.run.ground : []).filter((q) => isObj(q) && (q.k !== 'item' || validItem(q.i)));
    }
  }
  if (!Object.keys(data).some((k) => k !== 'settings' && k !== 'tips')) throw new Error('This backup is empty.');
  const d = new Date(j.date);
  return { data, summary: { date: Number.isNaN(+d) ? null : d, iso: data.meta?.iso || 0, upgrades: Object.values(data.meta?.up || {}).reduce((a, b) => a + b, 0), hall: data.hall?.length || 0, run: data.run ? { level: Math.round(num(p.level, 1, 999, 1)) } : null } };
}

// Replace everything with the backup. If the browser can't hold it, the old data goes back and false is returned.
export function restoreBackup(data, store = localStorage) {
  const old = KEYS.map((k) => ['rad.' + k, store.getItem('rad.' + k)]);
  try {
    for (const k of KEYS) store.removeItem('rad.' + k);
    for (const k of KEYS) if (data[k]) store.setItem('rad.' + k, JSON.stringify(data[k]));
    return true;
  } catch {
    for (const [k] of old) store.removeItem(k);
    for (const [k, v] of old) if (v !== null) store.setItem(k, v);
    return false;
  }
}
