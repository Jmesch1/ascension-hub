// Service worker: makes the app open instantly and work offline.
// App files: served from the cache right away, refreshed in the background (the next open gets the update).
// Bump VERSION whenever the list of app files changes.
const VERSION = 'v7';
const SHELL = `shell-${VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/base.css', 'css/components.css', 'css/lift.css', 'css/mobility.css', 'css/today.css', 'css/body.css',
  'js/app.js', 'js/auth.js', 'js/config.js', 'js/store.js', 'js/backup.js',
  'js/ui/toast.js', 'js/ui/sheet.js', 'js/ui/datasheet.js',
  'js/tabs/lift.js', 'js/logic/lift.js', 'js/tabs/mobility.js', 'js/logic/mobility.js', 'js/ui/timer.js', 'js/tabs/today.js', 'js/tabs/body.js', 'js/media.js', 'js/ui/chart.js', 'js/ui/resttimer.js',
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
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k); // clip cache is kept
    await self.clients.claim();
  })());
});

const MEDIA = 'media-v1';
// Clips and stills from the private bucket: cached by file path (the signed link's token changes),
// and served in pieces when Safari asks for a byte range, which it always does for video.
// One download per file even when iPhone asks for several pieces at once; recent files kept in memory.
const inflight = new Map(), mem = new Map();
const keyOf = url => 'https://media.local' + url.pathname.replace(/^.*\/object\/sign\/media\//, '/');
async function load(key, href) {
  if (mem.has(key)) return mem.get(key);
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    const cache = await caches.open(MEDIA);
    let res = await cache.match(key);
    if (!res) {
      const net = await fetch(href, { mode: 'cors', credentials: 'omit' }); // whole file, no range
      if (!net.ok) throw new Error('media ' + net.status);
      res = net.clone();
      cache.put(key, net).catch(() => {});   // save in the background, don't make playback wait for it
    }
    const item = { buf: await res.arrayBuffer(), type: res.headers.get('Content-Type') || 'video/mp4' };
    mem.set(key, item);
    if (mem.size > 24) mem.delete(mem.keys().next().value);
    return item;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
async function media(req, url) {
  const { buf, type } = await load(keyOf(url), url.href);
  const range = req.headers.get('range');
  if (!range) return new Response(buf, { headers: { 'Content-Type': type, 'Content-Length': String(buf.byteLength), 'Accept-Ranges': 'bytes' } });
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const start = m[1] ? +m[1] : 0, end = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
    'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}
// Download upcoming clips in the background so they're saved before they're needed.
async function prefetch(urls) {
  const cache = await caches.open(MEDIA);
  for (const href of urls) {
    const key = keyOf(new URL(href));
    if (await cache.match(key)) continue;
    try { const r = await fetch(href, { mode: 'cors', credentials: 'omit' }); if (r.ok) await cache.put(key, r); } catch {}
  }
}

self.addEventListener('message', e => {
  if (e.data && e.data.prefetch) { e.waitUntil(prefetch(e.data.prefetch)); return; }
  if (e.data === 'media-cached-paths') caches.open(MEDIA).then(c => c.keys()).then(ks => e.source.postMessage({ cached: ks.map(k => new URL(k.url).pathname.slice(1)) }));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'GET' && url.pathname.includes('/storage/v1/object/sign/media/')) { e.respondWith(media(req, url).catch(() => new Response('', { status: 504 }))); return; }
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
