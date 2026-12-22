// Screens: touch scrolling, keyboard, save backup, tips, startup problems.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { useGame, open, run, screen, state, stored } from './helper.js';

useGame();
let p; const use = async (o) => (p = await open(o));
afterEach(async () => { const e = p?.errors || []; await p?.context().close(); p = null; assert.deepEqual(e, [], 'no script errors'); });

test('every long menu scrolls by touch on a small phone', async () => {
  await use({ viewport: { width: 375, height: 560 }, touch: true });
  const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (x, y, dx, dy) => { await touch('touchStart', x, y); for (let i = 1; i < 12; i++) { await touch('touchMove', x + i * dx, y + i * dy); await p.waitForTimeout(16); } await touch('touchEnd'); await p.waitForTimeout(250); };
  const open_ = {
    setup: () => window.__game.screens.difficulty(), options: () => { window.__game.screens.difficulty(); document.querySelector('[data-a=conds]').click(); },
    shelter: () => window.__game.screens.shelter(), settings: () => window.__game.screens.settings(() => {}), guide: () => window.__game.screens.guide(() => {}),
    victory: () => { const g = window.__game; g.newRun('wastelander', 'scav', 'full'); g.screens.victory({ ...g.makeRecord('', true), iso: 5, isoBank: 5, unlocked: ['A'] }); },
    death: () => { const g = window.__game; g.screens.death({ ...g.makeRecord('x', false), iso: 5, isoBank: 5 }); },
    inventory: () => { const g = window.__game; g.state = 'play'; g.openInventory(); },
  };
  for (const [name, fn] of Object.entries(open_)) {
    await p.evaluate(fn); await p.waitForTimeout(400); for (let k = 0; k < (name === 'guide' ? 1 : 3); k++) await drag(187, 420, 0, -18);
    const [top, max] = await p.evaluate(() => { const s = document.querySelector('.screen'); return [s.scrollTop, s.scrollHeight - s.clientHeight]; });
    assert.ok(max > 0 && top >= Math.min(max, 100) - 3, `${name} scrolled ${top} of ${max}`);
  }
  await p.evaluate(() => window.__game.screens.settings(() => {})); await p.waitForTimeout(300);
  const b = await p.locator('[data-s=sfxVol]').boundingBox(); await drag(b.x + b.width * 0.8, b.y + b.height / 2, -10, 0);
  assert.ok(await p.evaluate(() => window.__game.settings.sfxVol) < 0.6, 'sliders still drag');
  await p.evaluate(() => window.__game.resume()); await touch('touchStart', 120, 400); await touch('touchMove', 120, 340); await p.waitForTimeout(250);
  assert.ok(await p.evaluate(() => window.__game.input.move.y > 0.5), 'joystick works');
});

test('keyboard: typing seeds, Escape goes back, keys open and close menus', async () => {
  await use(); await p.click('[data-a=new]'); await p.click('[data-a=conds]'); await p.click('#seedin'); await p.keyboard.type('efi mpq');
  assert.equal((await p.inputValue('#seedin')).toLowerCase(), 'efi mpq');
  await p.keyboard.press('Escape'); assert.equal(await screen(p), 'diff'); await p.keyboard.press('Escape'); assert.equal(await screen(p), 'title');
  await run(p); // keys are read once per frame: wait for the state, not for a fixed time (slow machines)
  for (const [k, want] of [['Escape', 'pause'], ['Escape', 'play'], ['KeyI', 'inventory'], ['KeyI', 'play'], ['Tab', 'inventory'], ['Escape', 'play'], ['KeyP', 'pause'], ['KeyP', 'play']]) {
    await p.keyboard.press(k); await p.waitForFunction((w) => window.__game.state === w, want, { timeout: 10000 }).catch(async () => assert.fail(`${k} should lead to ${want}, not ${await state(p)}`));
  }
});

test('backup: save a file, wipe the browser, restore it', async () => {
  await use(); await run(p); await p.evaluate(() => { const g = window.__game; g.player.level = 17; g.player.caps = 321; g.pause(); });
  await p.click('[data-a=settings]'); assert.ok(await p.isDisabled('[data-a=restore]'), 'no restore during a run');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-a=backup]')]); const file = await dl.path(), text = await readFile(file, 'utf8');
  assert.match(dl.suggestedFilename(), /^radiation-backup-\d{4}-\d\d-\d\d\.json$/); assert.equal(JSON.parse(text).data.run.p.caps, 321);
  await p.evaluate(() => { window.__game.toTitle(); localStorage.removeItem('rad.run'); localStorage.setItem('rad.meta', '{"iso":5,"total":5,"up":{},"fix1":true}'); window.__game.screens.title(); });
  await p.click('[data-a=settings]');
  await p.setInputFiles('#bakfile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') }); await p.waitForFunction(() => /isn.t a RADIATION backup/.test(document.querySelector('.bakmsg').textContent));
  await p.setInputFiles('#bakfile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForSelector('#scr-replace'); assert.match(await p.innerText('#scr-replace'), /level 17/);
  await p.click('[data-a=back]'); assert.equal((await stored(p, 'rad.meta')).iso, 5, 'backing out changes nothing');
  await p.setInputFiles('#bakfile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForSelector('[data-a=do]');
  await Promise.all([p.waitForEvent('load'), p.click('[data-a=do]')]); await p.waitForFunction(() => window.__game?.state === 'title');
  await p.click('[data-a=continue]'); await p.waitForTimeout(300); assert.deepEqual(await p.evaluate(() => [window.__game.player.level, window.__game.player.caps]), [17, 321]);
});

test('a damaged save shows a message and can be deleted', async () => {
  await use({ store: { 'rad.run': { v: 1, seed: 4, diff: 'wastelander', p: { weapons: [{ kind: 'weapon', base: 'gone' }], x: 0, z: 0 } } } });
  await p.click('[data-a=continue]'); await p.waitForTimeout(300); assert.match(await p.innerText('#screens'), /won.t open/i); assert.ok(await stored(p, 'rad.run'), 'kept until told otherwise');
  const bad = await stored(p, 'rad.run'); await p.click('[data-a=del]'); assert.equal(await screen(p), 'title'); assert.equal(await stored(p, 'rad.run'), null);
  await p.evaluate((b) => localStorage.setItem('rad.run', JSON.stringify(b)), bad); await p.click('[data-a=new]'); await p.click('[data-a=go]'); await p.click('[data-a=start]'); await p.waitForTimeout(300); assert.equal(await state(p), 'play', 'a new run can replace it');
});

test('Nightmare unlocks with a win; the field guide and credits open', async () => {
  await use(); await p.click('[data-a=new]'); assert.ok(await p.isDisabled('[data-d=nightmare]')); await p.keyboard.press('Escape');
  await p.evaluate(() => localStorage.setItem('rad.life', JSON.stringify({ wins: 1, runs: 1 }))); await p.click('[data-a=new]'); await p.click('[data-d=nightmare]'); await p.click('[data-a=go]'); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__game.diff.name), 'Nightmare'); await p.evaluate(() => window.__game.pause());
  await p.click('[data-a=guide]'); assert.match(await p.innerText('.guide'), /Radiation[\s\S]*Mutations[\s\S]*Contracts[\s\S]*Vaults/i); await p.keyboard.press('Escape'); assert.equal(await screen(p), 'pause');
  await p.click('[data-a=settings]'); await p.click('[data-a=credits]'); const t = await (await p.request.get(new URL(await p.getAttribute('a[href*=licenses]', 'href'), p.url()).href)).text();
  for (const s of ['three.js authors', 'Jonas Wagner', 'SIL OPEN FONT LICENSE', 'GNU GENERAL PUBLIC LICENSE']) assert.ok(t.includes(s), s);
});

test('without WebGL the game says so', async () => {
  await use({ init: () => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : o.call(this, t, ...a); }; } });
  assert.match(await p.innerText('body'), /WebGL 2/); p.errors.length = 0;
});
