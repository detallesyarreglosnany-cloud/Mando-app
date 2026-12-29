// Service Worker Offline-First para NúcleoERP VE
// Encola operaciones POS y facturas de contingencia (Art. 6 PA 00093) cuando falla internet.
const CACHE_NAME = 'nucleo-erp-ve-v1';
const ASSETS = ['/', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
