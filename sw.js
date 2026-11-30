import { REAL_ROUTES } from '/js/stations.js';

const CACHE_NAME = 'dead-air-v5';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/guide.html',
  '/about.html',
  '/404.html',
  '/css/app.css',
  '/favicon.svg',
  '/js/app.js',
  '/js/stations.js',
  '/js/filter.js',
  '/js/generator.js',
  '/js/did-you-mean.js',
  '/js/vector-font.js',
  '/js/scope.js',
  '/js/audio.js',
  '/js/morse.js',
  '/js/station-log.js',
  '/js/i18n.js',
  '/js/page-transition.js',
  '/js/sw-register.js',
  '/fonts/share-tech-mono-latin-400.woff2',
  '/fonts/ibm-plex-mono-latin-400.woff2',
  '/fonts/ibm-plex-mono-latin-600.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey)),
      ))
      .then(() => self.clients.claim()),
  );
});

async function handleNavigation(request) {
  try {
    // Network-first: return real server status (200 or 404) untouched
    return await fetch(request);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    const url = new URL(request.url);
    const pathname = url.pathname || '/';

    if (REAL_ROUTES.includes(pathname)) {
      const cachedReal = (await cache.match(pathname))
        || (pathname === '/index.html' ? await cache.match('/') : null);
      if (cachedReal) return cachedReal;
    }

    const cached404 = await cache.match('/404.html');
    const body = cached404
      ? await cached404.arrayBuffer()
      : '404 Not Found';

    return new Response(body, {
      status: 404,
      statusText: 'Not Found',
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Dead-Air-Offline-404': '1',
      },
    });
  }
}

async function handleAsset(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.status === 200 && response.type === 'basic') {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }

  const fresh = await networkPromise;
  return fresh || new Response('', { status: 504, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  event.respondWith(handleAsset(request, event));
});
