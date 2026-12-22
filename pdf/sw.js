// PDF Tools service worker: app shell is network-first (so updates show up),
// versioned CDN libraries are cache-first (they never change).
const CACHE = 'pdf-tools-v4';
const V = '?v=20261222'; // keep in step with the ?v= in index.html
const SHELL = ['./', 'index.html', 'manifest.json', 'icon.svg', ...['style.css', 'core.js', 'ui.js', 'viewer.js', 'docx.js', 'tools.js', 'app.js'].map((f) => f + V)];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    // bypass the HTTP cache so an old copy can never be stored as the new version
    await c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    // libraries are best-effort: the app also caches them on first use
    await Promise.all(LIBS.map((u) => fetch(u, { mode: 'cors' }).then((r) => r.ok && c.put(u, r)).catch(() => {})));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pdf-tools-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const versioned = /@\d|\/\d+\.\d+\.\d+\//.test(url.pathname) || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && (versioned || url.hostname === 'fonts.googleapis.com')) {
    // cache-first for immutable third-party assets
    e.respondWith(caches.match(req.url).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req.url, copy)); }
      return res;
    })));
    return;
  }
  if (url.origin === location.origin) {
    // network-first for our own files (revalidating, never a stale HTTP-cache copy), falling back to cache offline
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html'))));
  }
});
