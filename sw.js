// Service worker: makes the app open instantly and work offline.
// App files: served from the cache right away, refreshed in the background (the next open gets the update).
// Bump VERSION whenever the list of app files changes.
const VERSION = 'v2';
const SHELL = `shell-${VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/base.css', 'css/components.css',
  'js/app.js', 'js/auth.js', 'js/config.js', 'js/store.js', 'js/backup.js',
  'js/ui/toast.js', 'js/ui/sheet.js', 'js/ui/datasheet.js',
  'js/data/program.js', 'js/data/library.js', 'js/data/mobility.js',
  'vendor/supabase.js',
  'fonts/barlow-condensed-600.woff2', 'fonts/barlow-condensed-700.woff2', 'fonts/public-sans-var.woff2',
  'icons/icon-192.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Supabase calls go straight to the network
  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    const key = req.mode === 'navigate' ? 'index.html' : req;
    const cached = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
    const fresh = fetch(req).then(res => {
      if (res.ok && res.type === 'basic') cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(fresh); return cached; }
    return (await fresh) || new Response('Offline and this file is not saved yet.', { status: 503 });
  })());
});
