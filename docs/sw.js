// Subir VERSION en cada publicación. Agregar a ARCHIVOS cualquier archivo nuevo.
const VERSION = 'finanzas-v3';
const ARCHIVOS = [
  './',
  'index.html',
  'styles.css',
  'manifest.json',
  'fonts/manrope.woff2',
  'icons/icono-192.png',
  'icons/icono-512.png',
  'vendor/xlsx.mini.min.js',
  'js/app.js',
  'js/api.js',
  'js/config.js',
  'js/excel.js',
  'js/formato.js',
  'js/resumen.js',
  'js/store.js',
  'js/sync.js',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then((cache) =>
    cache.addAll(ARCHIVOS.map((ruta) => new Request(ruta, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Solo las de esta app: en GitHub Pages el dominio se comparte con otros proyectos.
    const viejas = (await caches.keys()).filter((n) => n.startsWith('finanzas-') && n !== VERSION);
    await Promise.all(viejas.map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Abre desde la copia local. Las llamadas a la API (POST, otro dominio) van siempre a la red.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    return (await cache.match(e.request, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
