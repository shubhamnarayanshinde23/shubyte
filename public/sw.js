const CACHE_NAME = 'shubyte-public-v2';
const OFFLINE_PAGE = '/offline.html';
const MAX_DOCUMENTS = 30;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.add(OFFLINE_PAGE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('shubyte-public-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isPublicDocument(url) {
  if (url.origin !== self.location.origin || url.search) return false;
  if (url.pathname === '/') return true;
  if (/^\/products\/[^/]+\/?$/.test(url.pathname)) return true;
  return url.pathname === '/about' || url.pathname === '/terms';
}

async function trimDocuments(cache) {
  const keys = await cache.keys();
  const documents = keys.filter((request) => {
    const url = new URL(request.url);
    return isPublicDocument(url);
  });

  await Promise.all(documents.slice(0, Math.max(0, documents.length - MAX_DOCUMENTS)).map((request) => cache.delete(request)));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && url.pathname === OFFLINE_PAGE) {
    event.respondWith(caches.open(CACHE_NAME).then((cache) => cache.match(OFFLINE_PAGE)));
    return;
  }

  if (request.mode === 'navigate' && isPublicDocument(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          await cache.put(request, response.clone());
          await trimDocuments(cache);
        }
        return response;
      } catch {
        return (await cache.match(request)) || (await cache.match(url.pathname)) || cache.match(OFFLINE_PAGE);
      }
    })());
    return;
  }

  // Always check for current Next.js chunks first so fresh HTML cannot pair with stale JS.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || Response.error();
      }
    })());
    return;
  }

  // Cache public images and other same-origin assets for repeat and offline visits.
  const isPublicAsset = /\.(?:css|js|woff2?|png|jpe?g|webp|avif|svg|ico)$/i.test(url.pathname);
  if (isPublicAsset) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return Response.error();
      }
    })());
  }
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CACHE_CURRENT_PAGE' && typeof event.data.url === 'string') {
    const url = new URL(event.data.url);
    if (!isPublicDocument(url)) return;

    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(url.href, { credentials: 'same-origin' });
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          await cache.put(url.href, response);
          await trimDocuments(cache);
        }
      } catch {
        // An already cached page remains available when refreshing fails.
      }
    })());
  }
});
