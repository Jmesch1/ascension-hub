// Bottom sheet: slides up from the bottom (thumb reach). Closes with the Close button, a tap outside, Esc, or a drag down.
// Open/close/spring-back are one CSS transition on the .is-open class (components.css), so reversing mid-way works.
// Drag: from the grab handle or title row always; from the rest of the panel only while it is scrolled to the top.
// Touch uses touch events (a pan-y scroll would otherwise cancel pointer events); mouse and pen use pointer events.
import { releaseVideos } from './clip.js';
let open = null;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const closeFrac = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--drag-sheet-close')) || .3;
const FLICK = .5;      // px per ms
const SLOP = 8;        // px of downward movement before a drag starts

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function openSheet(title, build) {
  closeSheet(true);
  const wrap = document.createElement('div'), tid = 'sheet-title';   // only the live sheet keeps its ids; a closing one has them stripped, so there is never a duplicate
  wrap.className = 'sheet';
  wrap.innerHTML = `<div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="${tid}">
      <div class="sheet-top" data-grab><div class="sheet-grab" aria-hidden="true"><span class="sheet-handle"></span></div>
        <div class="between"><h2 class="h2" id="${tid}"></h2><button class="btn quiet" type="button" data-close>Close</button></div></div>
      <div class="sheet-body stack"></div></div>`;
  wrap.querySelector('h2').textContent = title;
  const back = document.activeElement;
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) closeSheet(); });
  const onKey = e => {
    if (e.key === 'Escape') return closeSheet();
    if (e.key !== 'Tab') return;                   // keep Tab / Shift+Tab inside the sheet
    const items = [...wrap.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null || x === document.activeElement);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1], a = document.activeElement;
    if (!wrap.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  document.body.style.overflow = 'hidden';
  open = { wrap, onKey, back };                    // registered first, so a throwing build() can still be cleaned up
  try { build(wrap.querySelector('.sheet-body')); } catch (e) { closeSheet(true); throw e; }
  wrap.querySelector('[data-close]').focus({ preventScroll: true });
  wireDrag(wrap, wrap.querySelector('.sheet-panel'));
  wrap.getBoundingClientRect();                     // commit the closed state, then open: the transition runs
  requestAnimationFrame(() => wrap.classList.add('is-open'));
}

// instant = skip the leave transition (another sheet is opening right now)
export function closeSheet(instant = false) {
  if (!open) return;
  const { wrap, onKey, back } = open;
  document.removeEventListener('keydown', onKey);
  document.body.style.overflow = '';
  back && back.focus && back.focus({ preventScroll: true });
  open = null;
  releaseVideos(wrap);                              // stop downloads and playback in the outgoing sheet
  wrap.inert = true;                                // the leaving copy is dead to focus and screen readers
  wrap.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  wrap.querySelector('.sheet-panel')?.removeAttribute('aria-labelledby');
  const panel = wrap.querySelector('.sheet-panel');
  const ms = instant || reduced() ? 0 : parseFloat(getComputedStyle(panel).transitionDuration) * 1000 || 0;
  if (!ms) return wrap.remove();
  wrap.style.pointerEvents = 'none';
  panel.style.transition = ''; panel.style.transform = '';   // a dragged panel continues from where it is
  wrap.classList.remove('is-open');
  setTimeout(() => wrap.remove(), ms + 50);
}

function wireDrag(wrap, panel) {
  let st = null;                                    // { y0, y, t, v, started, fromGrab }
  const skip = t => t.closest && t.closest('input, textarea, select, [contenteditable]');
  const begin = (y, target, touch) => {
    if (skip(target)) return false;
    const fromGrab = !!target.closest('[data-grab]');
    if (!fromGrab && panel.scrollTop > 0) return false;
    st = { y0: y, y, t: performance.now(), v: 0, started: false, fromGrab, touch };
    return true;
  };
  const move = (y, cancelable) => {
    if (!st) return;
    const dy = y - st.y0, now = performance.now();
    if (!st.started) {
      if (dy < -SLOP || (!st.fromGrab && panel.scrollTop > 0)) { st = null; return; }   // scrolling up/inside: not ours
      if (dy > 0 && !st.fromGrab && cancelable) cancelable();   // take the gesture from native overscroll right away
      if (dy < SLOP) return;
      st.started = true; st.y0 = y;                // measure from where the drag really began
      panel.style.transition = 'none';
    }
    const d = Math.max(0, y - st.y0);
    st.v = (y - st.y) / Math.max(1, now - st.t); st.y = y; st.t = now;
    panel.style.transform = `translateY(${d}px)`;
    if (cancelable) cancelable();
  };
  const end = () => {
    if (!st) return;
    const s = st; st = null;
    if (!s.started) return;
    const d = Math.max(0, s.y - s.y0), h = panel.getBoundingClientRect().height || 1;
    panel.style.transition = '';                    // back to the 200ms ease-out transition
    if (!s.touch) { const swallow = e => { e.stopPropagation(); e.preventDefault(); }; document.addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', swallow, true), 60); }   // the release is not a tap
    if (d / h > closeFrac() || (s.v > FLICK && d > SLOP * 2)) { if (open && open.wrap === wrap) closeSheet(); }
    else panel.style.transform = '';               // springs back
  };
  panel.addEventListener('touchstart', e => { if (e.touches.length === 1) begin(e.touches[0].clientY, e.target, true); else st = null; }, { passive: true });
  panel.addEventListener('touchmove', e => move(e.touches[0].clientY, () => e.cancelable && e.preventDefault()), { passive: false });
  panel.addEventListener('touchend', end);
  panel.addEventListener('touchcancel', end);
  panel.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if (begin(e.clientY, e.target, false) && e.target.closest('[data-grab]')) panel.setPointerCapture?.(e.pointerId);
  });
  panel.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') move(e.clientY); });
  panel.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') end(); });
  panel.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') end(); });
}
