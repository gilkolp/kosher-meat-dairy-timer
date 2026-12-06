const CACHE_NAME = 'travel-app-shell-v3.2';
const SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './icon.svg',
  './js/main.js',
  './js/version.js',
  './js/state.js',
  './js/db.js',
  './js/cloud.js',
  './js/api.js',
  './js/utils.js',
  './js/clocks.js',
  './js/core.js',
  './js/datepicker.js',
  './js/trips.js',
  './js/archive.js',
  './js/discovery.js',
  './js/stays.js',
  './js/journal.js',
  './js/documents.js',
  './js/toolkit.js',
  './js/whatsnew.js',
  './js/settings.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-First for app shell so GitHub Pages updates appear immediately
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
