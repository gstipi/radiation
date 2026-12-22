// Shared by the browser tests: serves dist/ and opens the game in headless Chromium (software WebGL).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, after } from 'node:test';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
export const site = { url: '', mode: 'ok' }; // mode: ok | bad (503) | slow (15 s)
let server, browser;

export function useGame() {
  before(async () => {
    server = createServer(async (q, s) => {
      const f = decodeURIComponent(q.url.split('?')[0]);
      if (site.mode === 'slow') await new Promise((r) => setTimeout(r, 15000).unref());
      if (site.mode === 'bad') { s.writeHead(503); return s.end('error page'); }
      try { const body = await readFile(join(DIST, f === '/' ? 'index.html' : f)); s.writeHead(200, { 'content-type': TYPES[extname(f)] || 'text/html' }); s.end(body); } catch { s.writeHead(404); s.end('missing'); }
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    site.url = `http://localhost:${server.address().port}/`;
    browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  });
  after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); });
}
export function stopServer() { server.closeAllConnections(); server.close(); }

// A fresh player (own storage). opts: viewport, touch, settings, store { 'rad.x': value }, init (extra page script)
export async function open({ viewport = { width: 393, height: 852 }, touch = false, settings = {}, store = {}, init } = {}) {
  const ctx = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, acceptDownloads: true });
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(([s, st]) => {
    if (sessionStorage.getItem('ready')) return; sessionStorage.setItem('ready', '1');
    localStorage.setItem('rad.settings', JSON.stringify({ seenIntro: true, quality: 'low', tips: false, ...s }));
    for (const k in st) localStorage.setItem(k, typeof st[k] === 'string' ? st[k] : JSON.stringify(st[k]));
  }, [settings, store]);
  if (init) await page.addInitScript(init);
  await page.goto(site.url);
  await page.waitForFunction(() => window.__game?.state === 'title' || document.querySelector('#boot.failed'));
  return page;
}

// Start a quiet run: fixed seed, no random spawns or level-up screens, unhurtable. sim = the test steps time itself.
export async function run(page, { mode = 'full', diff = 'wastelander', sim = false } = {}) {
  await page.evaluate(([mode, diff, sim]) => {
    const g = window.__game;
    g.newRun(diff, 'scav', mode, { seed: 4242 });
    g.godMode = true; g.simMode = sim; g.spawner.update = () => {}; g.contracts.radio = () => {}; g.bosses.alphaT = 1e9;
    g.levelUp = () => { g.player.pendingLevels = 0; };
    window.step = (n) => { for (let i = 0; i < n; i++) { g.state = 'play'; g.update(1 / 30); } };
  }, [mode, diff, sim]);
}
export const state = (p) => p.evaluate(() => window.__game.state);
export const screen = (p) => p.evaluate(() => window.__game.screens.cur);
export const stored = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k);
