// ==========================================================================
// sw.js — Service worker
// Un pequeño programa que el navegador deja corriendo "detrás" de la app.
// Guarda una copia de la app en el teléfono, así abre aunque no haya señal
// (en la sierra de Hidalgo la señal es intermitente).
//
// Estrategia:
//   - Archivos de la app: primero la red (para que siempre tengas la versión nueva);
//     si no hay red, la copia guardada.
//   - Fuentes y SDK de Firebase: primero la copia guardada (casi nunca cambian).
//   - Firestore: no lo tocamos. Firestore tiene su propia caché sin conexión.
// ==========================================================================

const VERSION = 'v2';
const CACHE = `nuestro-finde-${VERSION}`;

const ARCHIVOS = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './firebase-config.js',
  './js/app.js',
  './js/viaje.js',
  './js/fotos.js',
  './js/datos-local.js',
  './js/datos-firebase.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

// Instalación: descarga y guarda los archivos de la app.
self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ARCHIVOS)));
  self.skipWaiting();   // la versión nueva toma el control sin esperar
});

// Activación: borra copias de versiones viejas.
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((nombres) => Promise.all(
      nombres.filter((nombre) => nombre !== CACHE).map((nombre) => caches.delete(nombre)),
    )).then(() => self.clients.claim()),
  );
});

const esDeLargaVida = (url) =>
  url.hostname === 'fonts.googleapis.com' ||
  url.hostname === 'fonts.gstatic.com' ||
  (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);

  // Fuentes y SDK: copia guardada primero.
  if (esDeLargaVida(url)) {
    evento.respondWith(
      caches.match(pedido).then((guardada) => guardada ?? fetch(pedido).then((respuesta) => {
        const copia = respuesta.clone();
        caches.open(CACHE).then((cache) => cache.put(pedido, copia));
        return respuesta;
      })),
    );
    return;
  }

  // Archivos de la app (mismo sitio): red primero, copia guardada si no hay señal.
  if (url.origin === self.location.origin) {
    evento.respondWith(
      fetch(pedido)
        .then((respuesta) => {
          const copia = respuesta.clone();
          caches.open(CACHE).then((cache) => cache.put(pedido, copia));
          return respuesta;
        })
        .catch(() => caches.match(pedido, { ignoreSearch: true })),
    );
  }
  // Todo lo demás (Firestore, Google Maps, Spotify) pasa directo, sin tocar.
});
