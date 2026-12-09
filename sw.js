const CACHE_NAME = 'finanzas-v3';

const FILES_TO_CACHE = [
  '/Finanzas_basicas/',
  '/Finanzas_basicas/index.html',
  '/Finanzas_basicas/styles.css',
  '/Finanzas_basicas/app.js',
  '/Finanzas_basicas/manifest.json',
  '/Finanzas_basicas/icon-192.png',
  '/Finanzas_basicas/icon-512.png',
  '/Finanzas_basicas/libs/chart.umd.min.js',
  '/Finanzas_basicas/libs/jspdf.umd.min.js'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE))
  );
});

// Borra cachés de versiones anteriores para que las mejoras lleguen a quienes ya instalaron la app.
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(res => res || fetch(e.request))
  );
});
