/* Network-first service worker: works offline, but always prefers fresh files. */
const CACHE = 'chore-tiles-v5';
const ASSETS = ['./', './index.html', './css/styles.css', './js/dates.js', './js/foods.js', './js/receipt-parse.js', './js/meals-data.js', './js/store.js', './js/grocery-store.js', './js/ui.js', './js/customise.js', './js/chores.js', './js/groceries.js', './js/spending.js', './js/meals.js', './js/sync.js', './js/app.js', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-32.png', './manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
