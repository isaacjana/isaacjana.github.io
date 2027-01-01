const CACHE = 'mandarin-v3';
const ASSETS = ['./', 'index.html', 'manifest.json', 'css/app.css', 'assets/icon-192.png', 'assets/icon-180.png',
  'fonts/lexend.woff2', 'fonts/lexend-pinyin.woff2', 'fonts/wenkai.woff2', 'data/strokes.json', 'lib/hanzi-writer.min.js',
  'js/app.js', 'js/course.js', 'js/course-text.js', 'js/pinyin.js', 'js/pitch.js', 'js/plan.js', 'js/session.js', 'js/sounds.js', 'js/speech.js', 'js/srs.js', 'js/steps.js', 'js/store.js', 'js/syllables.js', 'js/ui.js', 'js/writer.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Other apps share this address, so only clear this app's old caches.
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('mandarin-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

// Newest version first, falling back to the saved copy when offline or when the connection stalls.
// Once one file has stalled, the rest come straight from the saved copy for a while.
let stalled = 0;
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const saved = async () => (await caches.match(req, { ignoreSearch: true, cacheName: CACHE })) || (req.mode === 'navigate' ? caches.match('index.html', { cacheName: CACHE }) : undefined);
  const fresh = fetch(req);
  e.waitUntil(fresh.then((res) => { if (!res.ok) return; const copy = res.clone(); return caches.open(CACHE).then((c) => c.put(req, copy)); }).catch(() => {}));
  e.respondWith(new Promise((done) => {
    const late = setTimeout(async () => { const s = await saved(); if (s) { stalled = Date.now(); done(s); } }, Date.now() - stalled < 30000 ? 0 : 3000);
    fresh.then((res) => { clearTimeout(late); done(res); }, async () => { clearTimeout(late); done((await saved()) || Response.error()); });
  }));
});
