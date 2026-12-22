// Rules that need no browser: seed codes, isotopes, save backups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ICON_NAMES } from '../src/ui/glyphs.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { encodeSeed, decodeSeed, daily, condMult } = await import('../src/game/conditions.js');
const { isotopesFor, Meta } = await import('../src/game/meta.js');
const { makeBackup, readBackup, restoreBackup, validItem } = await import('../src/core/backup.js');
const { Save } = await import('../src/core/save.js');
const { PERKS, rollPerks } = await import('../src/game/perks.js');
const { RNG } = await import('../src/core/rng.js');
const { randomItem } = await import('../src/game/loot.js');

test('seed codes survive a round trip in every mode, ending and condition set', () => {
  for (const seed of [0, 1, 4242, 0xffffffff]) for (const mode of ['full', 'expedition']) for (const ending of ['epicenter', 'evac', 'vault0']) for (const conds of [[], ['night'], ['night', 'acid', 'hot', 'elite']]) {
    const d = decodeSeed(encodeSeed(seed, mode, conds, ending));
    assert.deepEqual({ ...d, conds: [...d.conds].sort() }, { seed, mode, ending, conds: [...conds].sort() });
  }
  assert.equal(decodeSeed('nonsense!'), null);
  assert.deepEqual(decodeSeed(encodeSeed(77, 'full').toLowerCase().replaceAll('0', 'o')), decodeSeed(encodeSeed(77, 'full')), 'o reads as 0');
});

test('the daily is the same all day and has two different conditions', () => {
  for (let i = 0; i < 60; i++) { const a = daily(new Date(2026, 11, 1 + i, 1)), b = daily(new Date(2026, 11, 1 + i, 23)); assert.deepEqual(a, b); assert.notEqual(a.conds[0], a.conds[1]); }
});

test('isotopes: difficulty, conditions and expeditions multiply, progress is capped', () => {
  const rec = { prog: 2800, kills: 1200, bosses: 3, vaults: 1, level: 30, won: true, diff: 'wastelander', mode: 'full', conds: [] }, base = isotopesFor(rec);
  assert.equal(isotopesFor({ ...rec, diff: 'nightmare' }), base * 2);
  assert.equal(isotopesFor({ ...rec, mode: 'expedition' }), Math.round(base / 2));
  assert.equal(isotopesFor({ ...rec, conds: ['night'] }), Math.round(base * condMult(['night'])));
  assert.equal(isotopesFor({ ...rec, prog: 1e9 }), isotopesFor({ ...rec, prog: 3600 }));
});

test('perk offers are distinct and never exceed their rank', () => {
  const r = new RNG(5), have = Object.fromEntries(PERKS.slice(0, 40).map((p) => [p.id, p.max]));
  for (let i = 0; i < 200; i++) { const o = rollPerks(r, have, 30, {}); assert.equal(new Set(o.map((p) => p.id)).size, o.length); assert.ok(o.every((p) => !have[p.id])); }
});

const sample = () => ({ iso: 120, total: 900, up: { hp: 2 }, fix1: true });
test('a backup restores exactly what was stored', () => {
  mem.clear(); const it = randomItem(new RNG(3), 10, 1), run = { seed: 5, diff: 'hardcore', p: { level: 9, weapons: [it, null, null, null], equip: { armor: null, helmet: null, trinket1: null, trinket2: null }, backpack: [it] }, ground: [{ k: 'item', x: 1, z: 2, i: it }] };
  Meta.save(sample()); Save.saveRun(run); Save.addHall({ name: 'Mother Rot', date: 5, won: true, thumb: undefined }); Save.setHallPhoto(5, 'data:image/jpeg;base64,AAAA');
  const text = makeBackup(), before = new Map(mem); mem.clear();
  const { data, summary } = readBackup(text); assert.deepEqual([summary.iso, summary.upgrades, summary.hall, summary.run.level], [120, 2, 1, 9]);
  assert.ok(restoreBackup(data)); for (const [k, v] of before) assert.deepEqual(JSON.parse(mem.get(k)), JSON.parse(v), k);
});

test('a tampered backup is refused or defused', () => {
  const wrap = (data, x = {}) => JSON.stringify({ app: 'radiation', v: 1, date: 'x', data, ...x });
  for (const bad of ['', 'hello', '[]', '{"app":"other","data":{}}', wrap({}), wrap({ settings: {} }), wrap({ meta: sample() }, { v: 2 }), 'x'.repeat(7e6)]) assert.throws(() => readBackup(bad), Error);
  const evil = '<img src=x onerror=alert(1)>"\'`';
  const { data } = readBackup(wrap({ other: { a: 1 }, meta: { iso: 1e99, total: -5, up: { hp: 999, nope: 3 } }, hall: [{ name: evil, thumb: 'x);background:url(evil', legacy: { kind: 'weapon', base: 'constructor', rarity: 1, name: 'x' } }, 7], nemesis: { name: evil }, run: { seed: 1, diff: 'toString', p: { weapons: [] } } }));
  assert.ok(!/[<>"`]/.test(data.hall[0].name + data.nemesis.name)); assert.equal(data.hall.length, 1); assert.equal(data.hall[0].thumb, undefined); assert.equal(data.hall[0].legacy, null);
  assert.deepEqual([data.meta.iso, data.meta.total, data.meta.up], [1e7, 0, { hp: 5 }]); assert.equal(data.other, undefined); assert.equal(data.run, undefined);
  assert.equal(validItem({ kind: 'weapon', base: 'pipePistol', rarity: 9, name: 'x' }), null);
});

test('a backup that does not fit leaves the old data in place', () => {
  mem.clear(); Meta.save(sample()); const old = mem.get('rad.meta'); let n = 0;
  const store = { getItem: localStorage.getItem, removeItem: localStorage.removeItem, setItem: (k, v) => { if (++n === 2) throw new Error('full'); mem.set(k, v); } };
  assert.equal(restoreBackup({ hall: [], life: {}, meta: { iso: 1 } }, store), false); assert.equal(mem.get('rad.meta'), old); assert.equal(mem.has('rad.hall'), false);
});

test('no font symbols: phones draw them at odd sizes, cut off or as emoji (use ui/glyphs.js)', () => {
  const ok = /[\x00-\x7f\u00a0-\u017f–—‘’“”…→−₂∞≤]/u, bad = [];
  const files = readdirSync('src', { recursive: true }).filter((f) => /\.(js|css)$/.test(f)).map((f) => 'src/' + f).concat('index.html');
  for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((l, n) => {
    const text = l.replace(/\\u\{?([0-9a-f]{4,6})\}?|&#x([0-9a-f]+);/gi, (m, a, b) => String.fromCodePoint(parseInt(a || b, 16)));
    for (const c of text) if (!ok.test(c)) bad.push(`${f}:${n + 1} ${c}`);
  });
  assert.deepEqual(bad, []);
  // every icon named in the code exists
  const names = new Set(ICON_NAMES); let used = 0;
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/\bic\('([a-z]+)'\)|\bicon: '([^']+)'|[ `'(]:([a-z]+):/g)) { used++; assert.ok(names.has(m[1] || m[2] || m[3]), `${f}: ${m[0]}`); }
  assert.ok(used > 40);
});
