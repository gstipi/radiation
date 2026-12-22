// A run's life: saving, replacing, winning, dying, and what it adds to the records.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { useGame, open, run, screen, state, stored } from './helper.js';

useGame();
let p; const use = async (o) => (p = await open(o));
afterEach(async () => { const e = p?.errors || []; await p?.context().close(); p = null; assert.deepEqual(e, [], 'no script errors'); });
const reload = async () => { await p.reload(); await p.waitForFunction(() => window.__game?.state === 'title'); };

test('starting over a saved run asks first and retires it properly', async () => {
  await use(); await run(p); await p.evaluate(() => { const g = window.__game, P = g.player; P.level = 20; P.kills = 600; g.maxDist = 1400; g.bossesKilled = 2; g.persist(); g.toTitle(); });
  await p.click('[data-a=new]'); await p.click('[data-a=go]'); await p.waitForSelector('#scr-replace'); await p.click('[data-a=back]'); assert.equal((await stored(p, 'rad.run')).p.level, 20);
  await p.keyboard.press('Escape'); await p.click('[data-a=daily]'); await p.click('[data-a=go]'); await p.waitForSelector('#scr-replace');
  const pay = await p.evaluate(() => window.__game.savedRecord().pay), had = (await stored(p, 'rad.meta')).iso; await p.click('[data-a=start]'); await p.waitForTimeout(400);
  const life = await stored(p, 'rad.life'), hall = await stored(p, 'rad.hall'); assert.ok(pay > 100); assert.equal((await stored(p, 'rad.meta')).iso - had, pay);
  assert.deepEqual([life.totalKills, life.bosses, hall[0].level, await state(p)], [600, 2, 20, 'play']);
});

test('a win is kept: quitting at once, wandering on, dying later', async () => {
  await use(); await run(p); await p.evaluate(() => { const g = window.__game; g.player.kills = 1000; g.bossesKilled = 1; g.maxDist = 2800; g.onVictory(); g.quitToTitle(); });
  await p.waitForTimeout(3900); assert.equal(await screen(p), 'title', 'no victory screen over the title'); assert.ok((await stored(p, 'rad.hall'))[0].won);
  await reload(); await p.click('[data-a=continue]'); await p.waitForSelector('#scr-victory'); await p.click('[data-a=cont]');
  await p.evaluate(() => { const g = window.__game; g.player.kills = 1200; g.maxDist = 3400; g.time += 10; g.godMode = false; g.player.hurt(1e9, 0, 0, { src: { name: 'Feral', type: 'feral' } }); }); await p.waitForSelector('#scr-death');
  const h = await stored(p, 'rad.hall'), l = await stored(p, 'rad.life'); assert.equal(h.length, 1); assert.deepEqual([h[0].won, h[0].fell, h[0].kills, l.totalKills, l.wins, l.bosses], [true, true, 1200, 1200, 1, 1]);
  await p.waitForTimeout(1300); await p.click('[data-a=title]'); await run(p); await p.evaluate(() => { const g = window.__game; g.player.kills = 50; g.bossesKilled = 2; g.persist(); }); await reload();
  await p.click('[data-a=continue]'); await p.evaluate(() => window.__game.abandon()); await p.waitForSelector('#scr-death'); const l2 = await stored(p, 'rad.life'); assert.deepEqual([l2.totalKills, l2.bosses], [1250, 3], 'counts survive a restart');
});

test('killing the Radiant wins, and it stays dead after a restart', async () => {
  await use(); await run(p, { mode: 'expedition' }); await p.evaluate(() => { const g = window.__game, P = g.player, E = g.gen.epicenter; P.x = E.x + 6; P.z = E.z + 6; g.world.ensureAround(P.x, P.z); });
  await p.waitForFunction(() => window.__game.pois.epiBoss?.alive); await p.evaluate(() => { const g = window.__game; g.persist(); g.enemies.kill(Object.assign(g.pois.epiBoss, { hp: 0 })); }); await p.waitForSelector('#scr-victory');
  await reload(); await p.click('[data-a=continue]'); await p.waitForSelector('#scr-victory'); await p.click('[data-a=cont]'); await p.waitForTimeout(1500);
  assert.deepEqual(await p.evaluate(() => { const g = window.__game; return [g.won, g.enemies.list.some((e) => e.type === 'radiant')]; }), [true, false]);
});

test('level-ups, mutations and ground loot survive closing the app', async () => {
  await use(); await p.evaluate(() => window.__game.newRun('wastelander', 'scav', 'full', { seed: 4242 })); await p.evaluate(() => { const g = window.__game, P = g.player; g.godMode = true; g.spawner.update = () => {}; g.pickups.add('item', P.x + 6, P.z, 1, { item: g.debug.makeWeapon(new g.debug.RNG(1), 'revolver', 10, 4) }); P.addXp(120); });
  await p.waitForSelector('#scr-level'); const owed = await p.evaluate(() => window.__game.player.pendingLevels); await reload(); await p.click('[data-a=continue]'); await p.waitForSelector('#scr-level');
  assert.deepEqual(await p.evaluate(() => [window.__game.player.pendingLevels, window.__game.pickups.list.filter((x) => x.item?.rarity === 4).length]), [owed, 1]);
  await p.evaluate(() => { const g = window.__game; g.spawner.update = () => {}; g.godMode = true; g.player.pendingLevels = 0; g.resume(); g.player.rad = 330; }); await p.waitForSelector('#scr-mut'); await reload(); await p.click('[data-a=continue]'); await p.waitForSelector('#scr-mut');
});

test('a full browser storage warns instead of losing saves silently', async () => {
  await use(); await run(p); await p.evaluate(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('q', 'QuotaExceededError'); }; window.__game.persist(); Storage.prototype.setItem = s; });
  assert.match(await p.innerText('.toasts'), /Can.t save/);
});
