// Network-first service worker: always fetch fresh files (bypassing the browser cache and the GitHub Pages CDN cache),
// keep a copy only as an offline fallback. The browser re-checks this file itself on every visit, so updates always arrive.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = url.pathname.endsWith('/sw.js') ? req.url : req.url + (url.search ? '&' : '?') + 'nocache=' + Date.now();
  e.respondWith(
    fetch(fresh, { cache: 'no-store' })
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open('pp').then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || Response.error()))
  );
});
