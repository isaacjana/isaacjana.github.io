/* Playroom service worker: caches every file so the app works offline.
   Bump VERSION whenever you change any file so devices pick up the update. */
const VERSION = 'playroom-v5';
const FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/core.js',
  './js/app.js',
  './js/audio.js',
  './js/physics.js',
  './js/toys/blocks.js',
  './js/toys/doodle.js',
  './js/toys/blobs.js',
  './js/toys/town.js',
  './js/toys/busyboard.js',
  './js/toys/marbles.js',
  './js/toys/bubbles.js',
  './js/toys/animals.js',
  './js/toys/twinkle.js',
  './js/toys/piano.js',
  './js/toys/wheel.js',
  './js/toys/fish.js',
  './js/toys/garden.js',
  './js/toys/kitchen.js',
  './js/toys/monster.js',
  './js/toys/shapes.js',
  './assets/art.js',
  './assets/icon.svg',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png'
];

// 'reload' skips the browser's own HTTP cache, so an update never installs stale files.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('playroom-') && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache first, then network (and remember what the network returns).
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(cache => cache.put(req, copy));
        }
        return res;
      }).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
    })
  );
});
