// Detail-view video: muted, looping, playsinline, preload=metadata, still as poster, blurred placeholder behind it.
// Only ever used inside detail sheets. Lists show thumbnails (see exrow.js). media.js hydrate() fills in the signed links lazily.
import { phSvg, hasPh } from './ph.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Goes inside a <div class="clip [wide]"> (that wrapper also receives the "unavailable" state). `src` null = still image only.
export function clipFrame({ src, poster, label = 'Demo clip. Tap for sound' }) {
  const media = src
    ? `<video class="clip-video" data-src="${esc(src)}" ${poster ? `data-poster="${esc(poster)}"` : ''} muted loop playsinline preload="metadata" aria-label="${esc(label)}"></video>`
    : poster ? `<img class="clip-video" alt="" decoding="async" data-src="${esc(poster)}">` : '';
  return `<div class="clip-frame${hasPh(poster) ? '' : ' no-ph'}">${phSvg(poster || '', 'ph ph-lg')}${media}</div>
    <p class="clip-missing-msg small muted">The clip isn't available right now. It loads when you're signed in and online.</p>`;
}

// Play a video only while it is on screen (and motion is allowed).
let io = null;
export function watchVideos(scope) {
  if (!('IntersectionObserver' in window)) return;
  io = io || new IntersectionObserver(es => es.forEach(e => {
    const x = e.target;
    if (e.isIntersecting && !matchMedia('(prefers-reduced-motion: reduce)').matches) x.play().catch(() => {}); else x.pause();
  }), { threshold: .4 });
  scope.querySelectorAll('video.clip-video').forEach(x => io.observe(x));
}

// Stop everything a sheet was doing with video: unobserve, pause, drop the source so nothing keeps downloading.
export function releaseVideos(scope) {
  scope.querySelectorAll('video').forEach(v => { try { io && io.unobserve(v); v.pause(); v.removeAttribute('src'); v.load(); } catch {} });
}

// Tap a clip for sound (tap again to mute). One listener for every detail sheet.
document.addEventListener('click', e => {
  const vd = e.target.closest && e.target.closest('video.clip-video');
  if (vd) { vd.muted = !vd.muted; if (!vd.muted) vd.currentTime = 0; vd.play().catch(() => {}); }
});
