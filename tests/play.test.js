// Gameplay rules, stepped by the test instead of the clock.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { useGame, open, run } from './helper.js';

useGame();
let p; const use = async (o) => { p = await open(o); await run(p, { sim: true, ...o?.run }); };
afterEach(async () => { const e = p?.errors || []; await p?.context().close(); p = null; assert.deepEqual(e, [], 'no script errors'); });

test('swapping gear neither heals nor hurts', async () => {
  await use(); const r = await p.evaluate(() => { const g = window.__game, P = g.player, I = g.inventory, t = () => ({ uid: Math.random(), kind: 'trinket', base: 'medal', ilvl: 5, rarity: 1, affixes: [{ stat: 'maxHp', value: 30 }], name: 'x' }), a = t(); P.hp = 20; for (let i = 0; i < 5; i++) { I.setSlot('trinket1', a); I.setSlot('trinket1', null); } const low = P.hp; P.hp = P.maxHp; I.setSlot('trinket1', a); P.backpack.push(t()); I.equip('trinket1', P.backpack.at(-1), P.backpack.length - 1); return [Math.round(low * 100) / 100, P.hp === P.maxHp, P.maxHp]; });
  assert.deepEqual(r, [20, true, 130]);
});

test('contracts: a vault visit or walking away never breaks them', async () => {
  await use(); const r = await p.evaluate(() => {
    const g = window.__game, P = g.player, o = {}, x = P.x, z = P.z, here = () => { P.x = x; P.z = z; g.world.ensureAround(x, z); }; P.tryShoot = P.tryMelee = () => {};
    const n = g.contracts.add('nest', x + 30, z + 10, 't', { placed: true }), c = g.contracts.add('rescue', x + 30, z - 10, 't', { placed: true }); step(30); const guards = c._g.length;
    g.activeBoss = null; g.bunkers.enter(g.bunkers.near(x, z, 3000)[0]); step(10); g.bunkers.exit(); here(); step(60); o.afterVault = [n._e?.alive, c._g?.some((e) => e.alive), c.phase];
    P.x = x - 400; g.world.ensureAround(P.x, P.z); step(60); o.leftBehind = g.enemies.list.length; here(); step(60); o.back = [n._e?.alive, c._g?.some((e) => e.alive)];
    for (const e of [n._e, ...c._g]) if (e.alive) { e.hp = 0; g.enemies.kill(e); } step(3); o.end = [n.state, c.phase, guards > 0];
    const t = g.contracts.add('tower', P.x + 1, P.z, 't', { placed: true }); t.phase = 'hold'; t.waveT = 99; step(1); o.bar = [!!g.objectiveBar]; g.contracts.abandon(t.id); step(1); o.bar.push(!!g.objectiveBar); return o; });
  assert.deepEqual(r, { afterVault: [true, true, 'idle'], leftBehind: 0, back: [true, true], end: ['done', 'free', true], bar: [true, false] });
});

test('vaults: most enemies find their way to the player', async () => {
  await use(); const [got, all] = await p.evaluate(() => {
    const g = window.__game, P = g.player; g.activeBoss = null; P.tryShoot = P.tryMelee = () => {}; let got = 0, all = 0;
    for (const E of g.bunkers.near(0, 0, 1400).slice(0, 4)) { g.bunkers.enter(E); const x = P.x, z = P.z, es = g.enemies.list.filter((e) => !e.warden && !e.def.flying && ['chase', 'charge', 'leap', 'aura'].includes(e.def.behavior)); for (const e of es) { e.aggro = true; e.dmg = 0; e.hp = e.maxHp = 1e9; }
      for (let i = 0; i < 1200; i++) { P.x = x; P.z = z; step(1); for (const e of es) if (Math.hypot(e.x - x, e.z - z) < e.r + P.r + 2.5) e.got = true; } got += es.filter((e) => e.got).length; all += es.length; g.bunkers.exit(true); } return [got, all]; });
  assert.ok(all >= 10 && got / all > 0.85, `${got} of ${all}`);
});

test('explosions and acid name the killer', async () => {
  await use(); const r = await p.evaluate(() => { const g = window.__game, P = g.player, o = []; g.godMode = false; g.time += 10; P.die = (c) => o.push(c, P.killer?.type); P.hp = 1; g.combat.explosion(P.x, P.z, 3, 1e6, 'e', { src: { type: 'mortar', name: 'Mortar Bot' } }); P.hp = 1; g.combat.land({ kind: 'acid', x: P.x, z: P.z, y: 0, dmg: 1e6, color: 1, src: { type: 'spitter', name: 'Spitter' } }); return o; });
  assert.deepEqual(r, ['Mortar Bot', 'mortar', 'Spitter', 'spitter']);
});

test('final bosses soak extreme burst but not normal damage', async () => {
  await use(); const secs = (rate) => p.evaluate((rate) => { const g = window.__game, P = g.player, e = g.enemies.spawn('radiant', P.x + 20, P.z, 28, { boss: true }); e.armorMul = 0; g.onVictory = () => {}; delete e.armorMul; const t0 = g.time; while (e.alive && g.time - t0 < 400) { g.time += 0.1; g.combat.damage(e, e.maxHp * rate * 0.1, { noCrit: true, noProc: true, quiet: true }); } return g.time - t0; }, rate);
  const normal = await secs(0.01), wild = await secs(0.15); assert.ok(normal > 90 && normal < 105, `normal ${normal}`); assert.ok(wild > 17, `wild ${wild}`);
});

test('ammo icons are drawn, never font characters', async () => {
  await use(); const r = await p.evaluate(() => { const g = window.__game, P = g.player, R = new g.debug.RNG(2), o = []; for (const id of ['sawedOff', 'crossbow', 'pipePistol']) { P.setWeapon(0, null); P.setWeapon(1, null); P.setWeapon(0, g.debug.makeWeapon(R, id, 3, 1)); P.ammo[P.wr[0].ammo] = 50; P.mode = 'ranged'; g.hud.update(0.03); const el = document.querySelector('#wh0 .wammo'), b = el.querySelector('svg')?.getBoundingClientRect(), box = el.getBoundingClientRect(); o.push(/^\d+\/50$/.test(el.textContent.trim()) && !!b && b.width > 10 && b.right <= box.right + 0.5 && b.height > 10); } return o; });
  assert.deepEqual(r, [true, true, true]);
});

test('the Rad-X button is always there, dimmed when it cannot help', async () => {
  await use({ touch: true }); const r = await p.evaluate(() => {
    const g = window.__game, P = g.player, b = document.querySelector('#btnRadx'), o = [], look = (rad, n) => { P.rad = rad; P.antirad = n; step(1); o.push([b.getBoundingClientRect().width > 30, b.classList.contains('empty'), b.querySelector('.cnt').textContent]); }, tap = () => { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); step(1); };
    look(0, 1); look(20, 1); look(400, 0); tap(); look(400, 2); tap(); o.push([Math.round(P.rad) <= 51, P.antirad]); return o; });
  assert.deepEqual(r, [[true, true, '1'], [true, false, '1'], [true, true, '0'], [true, false, '2'], [true, 1]]);
});

test('the radiation arrow shows the real change, up and down', async () => {
  await use(); const r = await p.evaluate(() => {
    const g = window.__game, P = g.player, gen = g.world.gen, read = () => { const c = document.querySelector('#radTxt').cloneNode(true); for (const [n, s] of [['up', '▲'], ['down', '▼'], ['rad', '☢']]) for (const e of c.querySelectorAll('.gi-' + n)) e.replaceWith(s); return c.textContent; }; g.pickups.reset(); g.input.update = () => {};
    const at = (rate, lvl) => { gen.radAt = () => rate; gen.areaLevel = () => lvl; P.rad = 200; P.mutTier = 1; P.radLast = null; step(120); const a = P.rad; step(60); return [read().split(' ').pop(), Math.abs((P.rad - a) / 2 - P.radNet) < 0.02]; };
    const o = { nearClean: at(0, 1), farClean: at(0, 30), farMild: at(0.32, 30), hot: at(2.35, 1), balanced: at(0.35, 1)[0].includes('/s') };
    at(0, 1); P.antirad = 1; P.rad = 600; P.radLast = 600; P.useAntirad(); step(2); o.radx = read().split(' ').pop(); P.rad = 0; P.radLast = 0; step(90); o.clean = read(); return o; });
  assert.deepEqual(r, { nearClean: ['▼0.3/s', true], farClean: ['▼0.2/s', true], farMild: ['▲0.1/s', true], hot: ['▲2.0/s', true], balanced: false, radx: '▼0.3/s', clean: '' });
});

test('tips: once each, never during fights with a boss unless urgent, silent for veterans', async () => {
  await use({ settings: { tips: true } }); const tip = () => p.evaluate(() => { const g = window.__game; return g.guide.cur?.id || null; });
  await p.evaluate(() => step(60)); assert.equal(await tip(), 'move'); await p.evaluate(() => { const g = window.__game; g.input.update = () => {}; g.input.move.x = 1; step(120); g.input.move.x = 0; }); assert.equal(await tip(), null, 'closes once you move');
  const ids = await p.evaluate(() => { const g = window.__game, P = g.player, out = []; g.player.antirad = 1; P.rad = 220; g.time = 100; g.activeBoss = null; for (let i = 0; i < 4000; i++) { P.rad = 220; step(1); const c = g.guide.cur?.id; if (c && out.at(-1) !== c) out.push(c); } return out; });
  assert.ok(['rad', 'radx', 'mut', 'goal'].every((x) => ids.includes(x)), ids.join()); assert.equal(new Set(ids).size, ids.length, 'no repeats');
  await p.context().close(); p = await open({ settings: { tips: true }, store: { 'rad.life': { runs: 12 } } }); await run(p, { sim: true }); await p.evaluate(() => step(200)); assert.equal(await tip(), null);
});

test('auto graphics: a 30 fps cap keeps its quality, slow phones drop once', async () => {
  await use(); const r = await p.evaluate(() => { const g = window.__game, R = g.renderer; g.setQuality = (n) => { R.qName = n; }; g.settings.quality = 'auto'; g.state = 'play'; const sim = (fps) => { g.aq = null; R.qName = 'medium'; let n = 0; for (let s = 0; s < 300; s++) { R.fps = fps(R.qName); const b = R.qName; g.autoQuality(); if (b !== R.qName) n++; } return [R.qName, n <= 3]; }; return [sim(() => 30), sim((q) => (q === 'low' ? 60 : 38)), sim(() => 60)]; });
  assert.deepEqual(r, [['medium', true], ['low', true], ['medium', true]]);
});
