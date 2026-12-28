// A4 Scanner service worker: our own files are network-first (updates show up at once, offline still works);
// the pinned text-recognition library is cache-first, because a given version never changes.
const CACHE = 'a4-scanner-v1';
const SHELL = ['./', 'style.css', 'manifest.json', 'icon.svg', 'icon-192.png', 'js/app.js', 'js/ui.js', 'js/camera.js', 'js/editor.js', 'js/imaging.js', 'js/vision.js', 'js/worker.js', 'js/output.js', 'js/store.js', 'js/ocr.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('a4-scanner-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'cdn.jsdelivr.net' && /@v?\d+\.\d+\.\d+\//.test(url.pathname)) {
    e.respondWith(caches.match(url.href).then(hit => hit || fetch(url.href).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(url.href, copy)); } return res; })));
  } else if (url.origin === location.origin) {
    e.respondWith(fetch(e.request).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(url.origin + url.pathname, copy)); } return res; })
      .catch(() => caches.match(url.origin + url.pathname).then(hit => hit || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
  }
});
