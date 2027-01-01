const CACHE_NAME = 'vibegsm-cache-v3';

// Next.js serves stylesheets from hashed /_next/static/css/* URLs, so there is no
// /globals.css to fetch. Precaching it made cache.addAll() reject — and because
// addAll is all-or-nothing, the whole install failed and the service worker never
// activated, silently disabling offline support.
const ASSETS_TO_CACHE = [
  '/',
  '/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // Cache each asset independently so one unreachable URL can never abort
      // the install the way addAll() does.
      Promise.all(
        ASSETS_TO_CACHE.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[sw] precache atlandi:', url, err);
          })
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Yalnızca içeriği hiç değişmeyen dosyalar önbellekten verilir. Sayfalar her
// zaman sunucudan gelir: önbellekteki panel, oturum bittikten sonra da açılıyor
// ama hiçbir işlem yapılamıyordu.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('/')) || Response.error()));
    return;
  }

  if (!url.pathname.startsWith('/_next/static/')) return;

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.status === 200) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
          }
          return response;
        })
    )
  );
});
