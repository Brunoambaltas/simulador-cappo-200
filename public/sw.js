// Service worker: cache "network-first" para o HTML e "cache-first" para os assets com hash.
const CACHE = 'cappo200-v2';
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg'])),
  );
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // version.json sempre da rede: é ele que diz se há versão nova
  if (url.pathname.endsWith('/version.json')) return;
  const isPage = req.mode === 'navigate';
  e.respondWith(
    isPage
      ? // a página sempre revalida com o servidor: nunca mostra versão antiga quando há internet
        fetch(req, { cache: 'no-cache' })
          .then((r) => (caches.open(CACHE).then((c) => c.put(req, r.clone())), r))
          .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
      : caches.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((r) => {
              if (r.ok) caches.open(CACHE).then((c) => c.put(req, r.clone()));
              return r;
            }),
        ),
  );
});
