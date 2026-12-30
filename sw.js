const CACHE_NAME = 'coaster-tracker-v3-eoy-v5';
const PRECACHE_ASSETS = [
    './', './index.html', './manifest.json', './css/tokens.css', './css/styles.css',
    './js/state.js', './js/storage.js', './js/render.js', './js/charts.js',
    './js/modals.js', './js/exporter.js', './js/parks.js', './js/main.js'
];
self.addEventListener('install', (e) => {
    self.skipWaiting();
    e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(PRECACHE_ASSETS.map((u) => new Request(u, { cache: 'reload' })))).catch(() => {}));
});
self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
    const req = e.request.mode === 'navigate'
        ? e.request
        : new Request(e.request.url, { cache: 'no-cache' });
    e.respondWith(
        fetch(req).then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((c) => c.put(e.request, copy)).catch(() => {});
            }
            return res;
        }).catch(() => caches.match(e.request))
    );
});
