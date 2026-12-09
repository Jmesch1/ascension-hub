// Clips and stills live in the private Supabase bucket "media".
// We ask Supabase for signed links (valid 7 days), batch them, and remember them.
// The service worker caches each file by its path, so it plays offline after the first time.
import { sb } from './auth.js';

const TTL = 7 * 24 * 3600;
const LS = 'asc-media-urls';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(LS)) || {}; } catch {}
const fresh = e => e && e.exp > Date.now() + 3600e3;
let queue = new Map(), timer = 0;

export function mediaUrl(path) {
  if (fresh(cache[path])) return Promise.resolve(cache[path].url);
  if (!sb) return Promise.resolve(null);
  return new Promise(res => {
    if (!queue.has(path)) queue.set(path, []);
    queue.get(path).push(res);
    clearTimeout(timer);
    timer = setTimeout(flush, 30);
  });
}

async function flush() {
  const batch = queue; queue = new Map();
  const paths = [...batch.keys()];
  try {
    const { data, error } = await sb.storage.from('media').createSignedUrls(paths, TTL);
    if (error) throw error;
    for (const d of data) {
      if (d.signedUrl) cache[d.path] = { url: d.signedUrl, exp: Date.now() + TTL * 1000 };
      (batch.get(d.path) || []).forEach(r => r(d.signedUrl || null));
    }
    try { localStorage.setItem(LS, JSON.stringify(cache)); } catch {}
  } catch {
    // offline: the service worker can still answer from its cache if we have an old link
    for (const [p, rs] of batch) rs.forEach(r => r(cache[p] ? cache[p].url : null));
  }
}

// Fill <video data-src="lclips/x.mp4" data-poster="lstills/x.jpg"> and <img data-src> inside root.
export async function hydrate(root) {
  const els = [...root.querySelectorAll('[data-src]:not([data-ready]), [data-poster]:not([data-ready])')];
  await Promise.all(els.map(async el => {
    el.setAttribute('data-ready', '');
    const [src, poster] = await Promise.all([el.dataset.src && mediaUrl(el.dataset.src), el.dataset.poster && mediaUrl(el.dataset.poster)]);
    if (poster) el.poster = poster;
    if (src) { if (el.tagName === 'VIDEO') el.preload = 'metadata'; el.src = src; }
    if (!src && el.dataset.src) el.closest('.clip')?.classList.add('clip-missing');
  }));
}

// Ask the service worker to save these files in the background (skips ones already saved).
export async function prefetch(paths) {
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  paths = [...new Set(paths.filter(Boolean))];
  if (!sw || !sb || !paths.length) return;
  const urls = (await Promise.all(paths.map(mediaUrl))).filter(Boolean);
  sw.postMessage({ prefetch: urls });
}
