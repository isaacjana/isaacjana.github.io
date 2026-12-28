// RecallLab service worker: network-first, so updates show up at once and everything still works offline.
const CACHE = 'recall-lab-v1';
const SHELL = ['./', 'style.css', 'manifest.json', 'icon.svg', 'icon-192.png', 'js/app.js', 'js/logic.js', 'js/notes.js', 'js/store.js', 'js/sample.js', 'js/practise.js', 'js/ui.js', 'assets/hyperlegible-latin.woff2', 'assets/hyperlegible-latin-ext.woff2', 'assets/hyperlegible-extra.woff2'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('recall-lab-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname;
  e.respondWith(fetch(e.request).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return res; })
    .catch(() => caches.match(key).then(hit => hit || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
