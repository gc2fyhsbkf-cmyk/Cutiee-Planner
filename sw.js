/* Network-first service worker: works offline, but always prefers fresh files. */
const CACHE = 'chore-tiles-v7';
const ASSETS = ['./', './index.html', './css/styles.css', './js/dates.js', './js/foods.js', './js/receipt-parse.js', './js/meals-data.js', './js/store.js', './js/grocery-store.js', './js/ui.js', './js/customise.js', './js/chores.js', './js/groceries.js', './js/spending.js', './js/meals.js', './js/notes.js', './js/sync.js', './js/app.js', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-32.png', './manifest.webmanifest'];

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

/* ---------- notifications ---------- */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Our Home', {
      body: d.body || '', tag: d.tag || undefined, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || './' }
    });
    try { if (self.navigator && self.navigator.setAppBadge) self.navigator.setAppBadge((await self.registration.getNotifications()).length); } catch (err) { /* badges are optional */ }
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { if (c.navigate) c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
