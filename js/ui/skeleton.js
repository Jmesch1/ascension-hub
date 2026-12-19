// Skeleton screens: the same shapes and spacing as the real layout, shown while the first data load is running.
// The container is marked aria-busy="true"; the next real render calls ready(). Shimmer is CSS and respects reduced motion.
import * as store from '../store.js';

// Loading = signed in, nothing on this device yet, and the first pull has not finished (not offline, not failed).
// After 12 s the skeleton gives up (treated as loaded, the view redraws), so a sync that never answers can't leave it on screen forever.
const GIVE_UP = 12000;
let since = 0, gaveUp = false;
export function isLoading() {
  const st = store.syncStatus();
  const waiting = !store.all('sessions').length && !st.lastSync && !['local', 'offline', 'error'].includes(st.state);
  if (!waiting) { since = 0; gaveUp = false; return false; }
  if (gaveUp) return false;
  if (!since) { since = Date.now(); setTimeout(() => { if (since) { gaveUp = true; window.dispatchEvent(new Event('asc-loading-timeout')); } }, GIVE_UP); }
  return true;
}

const bar = (cls = '') => `<span class="skel bar ${cls}"></span>`;
export const skelRow = () => `<div class="skel-row"><span class="skel thumb"></span><span class="skel-lines">${bar()}${bar('short')}</span></div>`;
export const skelRows = n => `<div class="skel-rows">${skelRow().repeat(n)}</div>`;
const tile = () => `<div class="card tile"><span class="skel bar short"></span><span class="skel num"></span><span class="skel bar"></span></div>`;
export const skelCard = (rows = 2) => `<div class="card">${bar('short')}${skelRows(rows)}</div>`;

export const skeletons = {
  today: () => `<div class="card hero">${bar('short')}<span class="skel title"></span>${skelRows(3)}<span class="skel btn-skel"></span></div>
    <div class="tiles">${tile().repeat(4)}</div>${skelCard(2)}`,
  lift: () => `<div class="card"><span class="skel bar short"></span><span class="skel title"></span></div>${skelCard(1)}${skelCard(1)}`,
  list: () => skelCard(4) + skelCard(3),
  cards: () => `<div class="card">${bar('short')}<span class="skel title"></span><span class="skel block"></span></div>${skelCard(2)}`,
};

// Paint a skeleton into `el` and mark it busy; returns true so a renderer can `if (isLoading()) return busy(el, 'today')`.
export function busy(el, kind) {
  el.innerHTML = skeletons[kind]();
  el.setAttribute('aria-busy', 'true');
  el.setAttribute('aria-label', 'Loading');
  return true;
}
export function ready(el) { el.removeAttribute('aria-busy'); el.removeAttribute('aria-label'); }
