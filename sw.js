// Service Worker: hỗ trợ chạy ngoại tuyến cho trang chủ, góc trò chơi và trang 404.
// Khi chạy npm run build, scripts/build.mjs tự điền CACHE_VERSION và PRECACHE_URLS đầy đủ.
const CACHE_VERSION = '__CACHE_VERSION__';
const CACHE_NAME = `pd-static-${CACHE_VERSION}`;
const CORE_PRECACHE_URLS = /*__CORE_PRECACHE_URLS__*/ ['/', '/games/', '/404.html'];
const OPTIONAL_PRECACHE_URLS = /*__OPTIONAL_PRECACHE_URLS__*/ [];
const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

sw.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      for (let i = 0; i < CORE_PRECACHE_URLS.length; i += 4) {
        const results = await Promise.allSettled(CORE_PRECACHE_URLS.slice(i, i + 4).map((u) => cache.add(u)));
        if (results.some((r) => r.status === 'rejected')) {
          throw new Error('Core precache incomplete');
        }
      }
      for (let i = 0; i < OPTIONAL_PRECACHE_URLS.length; i += 6) {
        await Promise.allSettled(OPTIONAL_PRECACHE_URLS.slice(i, i + 6).map((u) => cache.add(u)));
      }
      await sw.skipWaiting();
    })(),
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME && k.startsWith('pd-static-')).map((k) => caches.delete(k)),
        ),
      )
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== sw.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  if (url.pathname.startsWith('/_a/')) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(req, copy)));
          }
          return res;
        });
      }),
    );
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            const cachePath = url.pathname === '/index.html' ? '/' : url.pathname;
            event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(cachePath, copy)));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const normalized = url.pathname === '/index.html' ? '/' : url.pathname;
          const candidates = [normalized, normalized.endsWith('/') ? normalized : normalized + '/'];
          for (const key of candidates) {
            const hit = await cache.match(key);
            if (hit) return hit;
          }
          return (await cache.match('/404.html')) || (await cache.match('/')) || Response.error();
        }),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req);
      const net = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (hit) {
        event.waitUntil(net);
        return hit;
      }
      return (await net) || Response.error();
    }),
  );
});
