// Copia de la app para abrirla sin internet. En github.io varias apps comparten dominio:
// sólo se tocan las copias que empiezan con "cabina-".
const CACHE = 'cabina-__VERSION__';
const FILES = ['./', /*__FILES__*/];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('cabina-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return; // Spotify y la nube van directo
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => (r.ok ? r : Promise.reject(r))).catch(async () => (await caches.match(self.registration.scope, { ignoreVary: true })) ?? Response.error()));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreVary: true }).then((r) => r ?? fetch(e.request)));
});
