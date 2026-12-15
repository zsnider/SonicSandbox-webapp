// ── Compressor Service Worker ─────────────────────────────────────────────────
// Bump CACHE_NAME whenever you deploy an updated version of the app.
// This forces old caches to be cleared and the new files to be fetched.
const CACHE_NAME = 'compressor-v5';
const NETWORK_FIRST_SINCE = 4;   // first network-first version

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  '/theme.css'
];

// ── Install: cache all core assets ───────────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })));
    })
  );
  // Activate immediately without waiting for existing tabs to close
  self.skipWaiting();
});

// ── Activate: delete old caches ───────────────────────────────────────────────
// Versions below NETWORK_FIRST_SINCE served everything cache-first, so pages
// open under them can be running months-old scripts. When upgrading from one
// of those, reload open pages once so they pick up the current code.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const prefix = CACHE_NAME.replace(/-v\d+$/, '-v');
    const old = (await caches.keys()).filter(k => k.startsWith(prefix) && k !== CACHE_NAME);
    const fromCacheFirst = old.some(k => parseInt(k.slice(prefix.length), 10) < NETWORK_FIRST_SINCE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (fromCacheFirst) {
      const pages = await self.clients.matchAll({ type: 'window' });
      pages.forEach(c => c.navigate(c.url).catch(() => {}));
    }
  })());
});

// ── Fetch ────────────────────────────────────────────────────────────────────
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Leave other sites alone (Supabase, analytics, CDNs): never serve their
  // responses from this cache, or scores and stats could come back stale.
  if (url.origin !== self.location.origin) return;

  // Pages, scripts, styles and JSON: network first, so site updates show up
  // on the next load. Falls back to the cached copy when offline.
  const fresh = req.mode === 'navigate' || /\.(html|js|css|json)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (fresh) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' }).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
    return;
  }

  // Everything else (audio, fonts, images): cache first.
  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy));
      }
      return res;
    }))
  );
});
