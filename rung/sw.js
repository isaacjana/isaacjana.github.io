const CACHE = 'rung-v2';
const ASSETS = ['./', 'index.html', 'manifest.json', 'css/app.css', 'fonts/archivo.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
  'js/app.js', 'js/audio.js', 'js/demo.js', 'js/figure.js', 'js/food.js', 'js/cloud.js', 'js/merge.js', 'js/moves.js', 'js/plan.js', 'js/player.js', 'js/store.js', 'js/sync.js', 'js/ui.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Other apps share this origin, so only clear this app's old caches.
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('rung-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
// Network first so updates land quickly, falling back to the saved copy when offline.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy))); }
    return res;
  }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
