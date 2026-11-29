const CACHE_NAME = 'coaster-tracker-v3-phase7-parks-v2';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './css/tokens.css',
  './css/styles.css',
  './js/main.js',
  './js/state.js',
  './js/storage.js',
  './js/render.js',
  './js/modals.js',
  './js/charts.js',
  './js/exporter.js',
  './js/parks.js',
  './master_coasters.json',
  './parks_metadata.json',
  './thomas_tracker_profile.json',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(cachedResponse => {
      const fetchPromise = fetch(event.request).then(networkResponse => {
        if (networkResponse && (networkResponse.status === 200 || networkResponse.status === 0)) {
          caches.open(CACHE_NAME).then(cache => {
            const cleanUrl = event.request.url.split('?')[0];
            cache.put(cleanUrl, networkResponse.clone());
          });
        }
        return networkResponse;
      }).catch(() => cachedResponse);
      return cachedResponse || fetchPromise;
    })
  );
});
