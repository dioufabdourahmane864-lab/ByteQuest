/*
  ByteQuest — service worker hors-ligne.
  L'application est mise en cache après la première visite.
  Les fichiers locaux sont servis par le réseau quand il est disponible,
  puis par le cache hors-ligne. Les ressources CDN (polices, PDF.js)
  sont conservées après leur premier chargement.
*/
const CACHE_NAME = 'bytequest-v50';
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './data.js',
  './pdf-indexer.js',
  './study-tools.js',
  './scope-utils.js',
  './script.js',
  './teacher.js',
  './lang.js',
  './lang-extra.js',
  './lang-dash.js',
  './IMG/gate-hero.webp',
  './IMG/gate-signup-poster.webp',
  './IMG/gate-signup.mp4',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function cacheResponse(request, response) {
  if (!response || !response.ok) return response;
  const copy = response.clone();
  caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }
  if (!/^https?:$/.test(url.protocol)) return;

  if (url.origin === self.location.origin) {
    // Réseau d'abord : les mises à jour de l'application apparaissent immédiatement.
    event.respondWith(
      fetch(request)
        .then((response) => cacheResponse(request, response))
        .catch(() => caches.match(request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        }))
    );
  } else {
    // CDN : cache d'abord, rafraîchi en arrière-plan.
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => cacheResponse(request, response))
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
