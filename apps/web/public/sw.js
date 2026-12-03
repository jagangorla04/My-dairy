/* eslint-disable no-restricted-globals */
const SHELL_CACHE = 'my-dairy-shell-v2';
const SHELL_ASSETS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Security & Data Integrity Rule:
  // NEVER cache API requests, non-GET requests, or authenticated business data.
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) {
    return;
  }

  // Only handle same-origin requests.
  if (url.origin !== self.location.origin) {
    return;
  }

  // For page navigations, require network and show safe offline fallback if unreachable.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(SHELL_CACHE);
        const offlinePage = await cache.match('/offline.html');
        return offlinePage || Response.error();
      })
    );
    return;
  }

  // Only serve explicit static shell assets (icons/manifest/offline) from cache.
  if (SHELL_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request))
    );
  }
});
