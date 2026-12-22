// The service worker: offline, server errors, very slow networks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useGame, open, site, stopServer } from './helper.js';

useGame();
test('the game opens offline, on a server error, and on a crawling network', async () => {
  const p = await open(); await p.evaluate(async () => { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; }); await p.waitForTimeout(500);
  const loads = async (q) => { const t = Date.now(); await p.goto(site.url + q, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__game?.state === 'title', null, { timeout: 60000 }); return Date.now() - t; };
  await loads('?a=1'); site.mode = 'bad'; await loads('?a=2'); site.mode = 'slow'; const t = await loads(''); assert.ok(t < 30000, `took ${t} ms although the stored copy was there`); site.mode = 'ok'; stopServer(); await loads('');
  assert.ok((await p.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).map((r) => r.url))).every((u) => !u.includes('?')), 'one entry per file');
  await p.context().close();
});
