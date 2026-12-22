// Offline support: network-first (so updates arrive), but a slow connection falls back to the stored copy after
// 4 s while the download carries on for next time. Only good responses from this site are stored.
const CACHE = 'radiation-v3', WAIT = 4000;
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './licenses.txt'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname; // one entry per file, whatever the query string
  const stored = () => caches.match(key).then((m) => m || (r.mode === 'navigate' ? caches.match('./index.html') : undefined));
  const net = fetch(r).then((res) => { if (res.ok && res.type === 'basic') { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); } return res; });
  e.waitUntil(net.catch(() => {}));
  const late = new Promise((ok) => setTimeout(ok, WAIT)).then(stored);
  // the network's answer if it's good and in time; else the stored copy; else whatever the network says
  e.respondWith(Promise.race([net.catch(() => null), late.then((m) => m || net)]).then((res) => (res && res.ok ? res : stored().then((m) => m || res || net))));
});
