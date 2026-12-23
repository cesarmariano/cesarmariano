// Permite usar la aplicación sin conexión una vez abierta por primera vez.
importScripts('version.js');
const CACHE = 'alveon-' + self.ALVEON_VERSION;
const FILES = [
  './', './index.html', './instalar.html', './styles.css', './app.js', './config.js', './version.js', './drive.js', './pacientes.js', './prospectos.js', './main.js',
  './manifest.webmanifest', './logo.jpg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './lib/jspdf.umd.min.js', './lib/jspdf.plugin.autotable.min.js', './lib/qrcode.js', './lib/pdfjs/pdf.min.js', './lib/pdfjs/pdf.worker.min.js'
];

self.addEventListener('install', e => {
  // "reload": al instalar una versión nueva se descargan los archivos del servidor, no de la caché del navegador.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('alveon-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Red primero, caché como respaldo: así las actualizaciones llegan apenas hay conexión.
// "no-cache" obliga a consultar al servidor en cada apertura (si el archivo no cambió, la respuesta es mínima);
// sin esto, el navegador reutilizaba la copia anterior hasta 10 minutos después de publicar una versión.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const pedido = e.request.mode === 'navigate'
    ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(
    fetch(pedido)
      .then(res => {
        if (res.ok && !url.search) { const copia = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
