// Service worker (build e4a2bb79cb). Strategy:
//  - hashed build files (app-<hash>.js/.css, *-<hash>.webp): cache-first, their names change whenever the content changes;
//  - everything else (index.html, content/*.txt): network-first, bypassing the browser and GitHub Pages CDN cache, with the cached copy as offline fallback.
// The browser re-checks this file on every visit, and each build has a different one, so old caches are dropped on update.
const CACHE = 'pp-e4a2bb79cb';
const HASHED = /\/[\w.-]+-[A-Za-z0-9]{8,}\.(js|css|webp)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (HASHED.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith(
    fetch(req, { cache: 'no-store' })
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || Response.error()))
  );
});
