// Clips and stills live in the private Supabase bucket "media".
// We ask Supabase for signed links (valid 7 days), batch them, and remember them.
// The service worker caches each file by its path, so it plays offline after the first time.
import { sb } from './auth.js';
import { CLIPS } from './data/clips.js';
import { icon } from './ui/icons.js';

const TTL = 7 * 24 * 3600;
const LS = 'asc-media-urls-2';   // renamed so phones fetch fresh links
try { localStorage.removeItem('asc-media-urls'); } catch {}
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
// Lazy: a signed link is only requested and set once the element is within ~200px of the screen.
let lazy = null;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const onScreen = el => { const r = el.getBoundingClientRect(), h = innerHeight; return r.height > 0 && Math.min(r.bottom, h) - Math.max(r.top, 0) >= r.height * .4 && r.right > 0 && r.left < innerWidth; };
async function load(el) {
  el.closest('.clip')?.classList.remove('clip-missing');
  const [src, poster] = await Promise.all([el.dataset.src && mediaUrl(el.dataset.src), el.dataset.poster && mediaUrl(el.dataset.poster)]);
  if (!el.isConnected) return;
  if (poster && el.poster !== poster) el.poster = poster;
  if (el.tagName === 'VIDEO' && !el.dataset.wired) {
    el.dataset.wired = '1';
    // a clip that fails to load shows the "unavailable" note instead of a broken player
    el.addEventListener('error', () => { if (el.getAttribute('src')) el.closest('.clip')?.classList.add('clip-missing'); });
    // the screen watcher may have fired before the file existed, so start it once it is ready
    el.addEventListener('loadedmetadata', () => { if (!calm() && onScreen(el)) el.play().catch(() => {}); });
    // fade the video in (over the blurred placeholder) once the poster or the first frame is there
    el.addEventListener('loadeddata', () => el.classList.add('loaded'));
  }
  if (el.tagName === 'VIDEO' && poster && !el.classList.contains('loaded')) { const im = new Image(); im.onload = () => el.classList.add('loaded'); im.src = poster; }
  if (el.tagName === 'IMG' && !el.dataset.wired) {
    // thumbnails: stay hidden (icon placeholder shows) until the picture really loads
    el.dataset.wired = '1';
    el.addEventListener('load', () => el.classList.add('loaded'));
  }
  if (src) {
    if (el.getAttribute('src') !== src) {
      if (el.tagName === 'VIDEO') el.preload = 'metadata';
      el.src = src;
      // already in the browser's memory cache: show it at once instead of fading in again on every re-render
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) el.classList.add('loaded', 'instant');
    }
    // iOS may ignore preload=metadata, so start playback here too
    if (el.tagName === 'VIDEO' && !calm() && onScreen(el)) el.play().catch(() => {});
  } else if (el.dataset.src) el.closest('.clip')?.classList.add('clip-missing');
}
export async function hydrate(root) {
  const els = [...root.querySelectorAll('[data-src]:not([data-ready]), [data-poster]:not([data-ready])')];
  if (!els.length) return;
  if (!('IntersectionObserver' in window)) { els.forEach(el => { el.setAttribute('data-ready', ''); load(el); }); return; }
  lazy = lazy || new IntersectionObserver(es => es.forEach(e => {
    if (!e.target.isConnected) { lazy.unobserve(e.target); return; }
    if (!e.isIntersecting) return;
    lazy.unobserve(e.target);
    load(e.target);
  }), { rootMargin: '200px' });
  els.forEach(el => { el.setAttribute('data-ready', ''); lazy.observe(el); });
}

// "@creator · 55s · Original reel ↗" when we have credit info for this id, else the old "From: src" line.
const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function creditLine(id, src) {
  const c = CLIPS[id];
  if (!c) return src ? `<span class="small muted">From: ${escH(src)}</span>` : '';
  const secs = c.duration ? ` · ${Math.round(c.duration)}s` : '';
  const link = /^https:\/\//.test(c.reel || '') ? ` · <a href="${escH(c.reel)}" target="_blank" rel="noopener">Original reel${icon('external-link')}<span class="sr-only"> (opens in new tab)</span></a>` : '';
  return `<span class="small muted credit">${escH(c.creator)}${secs}${link}</span>`;
}

// Ask the service worker to save these files in the background (skips ones already saved).
export async function prefetch(paths) {
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  paths = [...new Set(paths.filter(Boolean))];
  if (!sw || !sb || !paths.length) return;
  const urls = (await Promise.all(paths.map(mediaUrl))).filter(Boolean);
  sw.postMessage({ prefetch: urls });
}
