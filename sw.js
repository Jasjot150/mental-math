// Offline support.
// The page itself is network-first (always the newest version when online,
// saved copy when offline or the network is slow). Other files are served
// from the cache and refreshed in the background.
const CACHE = 'mmt-v2';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg'];
const NET_TIMEOUT_MS = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function fresh(request) {
  // 'no-cache' = revalidate with the server, so a new deploy shows up right away
  return fetch(request, { cache: 'no-cache' }).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(request, copy)); }
    return res;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isPage = req.mode === 'navigate' || /\/(index\.html)?$/.test(new URL(req.url).pathname);
  if (isPage) {
    e.respondWith((async () => {
      const cached = await caches.match(req, { ignoreSearch: true }) || await caches.match('./index.html');
      const net = fresh(req);
      if (!cached) return net;
      const timeout = new Promise(resolve => setTimeout(() => resolve(cached), NET_TIMEOUT_MS));
      return Promise.race([net.catch(() => cached), timeout]);
    })());
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fresh(req).catch(() => hit);
    return hit || net;
  }));
});
