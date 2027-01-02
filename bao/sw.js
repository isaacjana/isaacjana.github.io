/* Bao Bao service worker: keeps every file on the device so the app works offline.
   Bump VERSION whenever any file changes, so installed copies pick up the update. */
const VERSION = 'baobao-v1';
const FILES = [
  './', './index.html', './manifest.json', './css/style.css', './lib/three.min.js',
  './js/core.js', './js/sound.js', './js/words.js', './js/ear-worklet.js', './js/stage.js', './js/bao.js',
  './js/props.js', './js/bits.js', './js/touch.js', './js/grown.js', './js/main.js',
  './js/scenes/start.js', './js/scenes/home.js', './js/scenes/eat.js', './js/scenes/bath.js',
  './js/scenes/hide.js', './js/scenes/sing.js', './js/scenes/sleep.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

// 'reload' skips the browser's own cache, so an update never installs stale files
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('baobao-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(r, { ignoreSearch: true })).then(hit => hit || fetch(r).catch(() => {
    if (r.mode === 'navigate') return caches.open(VERSION).then(c => c.match('./index.html'));
    return Response.error();
  })));
});
