// Mobility tab: tonight's routine (matched to the day), the other routines, and the pre-lift warm-up.
import * as store from '../store.js';
import * as L from '../logic/lift.js';
import * as M from '../logic/mobility.js';
import { startTimer } from '../ui/timer.js';
import { toast } from '../ui/toast.js';
import { hydrate } from '../media.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let pick = null, root = null;

// Tonight's routine follows the day: the one logged today, or the one coming up.
export const tonightKey = () => M.mobKey(L.todayInfo(store.all('sessions')).day);
export const doneTonight = () => store.get('mobility', L.today());

export function markDone(id) {
  store.put('mobility', { date: L.today(), routine: id, done_at: new Date().toISOString() });
}
export function runRoutine(id, after) {
  startTimer(M.expand(M.routineById(id)), () => {
    if (!doneTonight()) markDone(id);
    toast('Mobility done for tonight.');
    after && after();
  });
}
export function showRoutine(id) { pick = id; }

export function renderMob(v) {
  root = v;
  const tonight = tonightKey(), id = pick || tonight, done = doneTonight();
  const chips = [...M.ROUTINES.map(r => [r.id, r.label]), ['warm', 'Warm-up']];
  let body;
  if (id === 'warm') {
    body = `<section class="card"><span class="label">Before Push, Upper and Shoulder days · about 5 min</span>
        <h2 class="display">Warm-up</h2><p class="small muted">Shoulder-blade strength work. One set of each before lifting, not at night.</p></section>
      <ol class="moves">${M.WARM.map(k => moveCard(k)).join('')}</ol>`;
  } else {
    const r = M.routineById(id), tot = M.totalMin(r), isTonight = id === tonight;
    body = `<section class="card">
        <div class="between"><span class="label">${r.items.length} moves · ${M.fmtMin(tot)}${isTonight ? ' · tonight' : ''}</span>${done && isTonight ? '<span class="tag done">✓ Done tonight</span>' : ''}</div>
        <h2 class="display">${esc(r.label)}</h2><p class="small muted">${esc(r.note)}</p>
        <button class="btn primary block" type="button" data-m="start">Start timer</button>
        ${isTonight ? `<button class="btn text" type="button" data-m="toggle">${done ? 'Mark not done' : 'Mark done without the timer'}</button>` : ''}
      </section>
      <ol class="moves">${r.items.map(it => moveCard(it.m, it.min)).join('')}</ol>`;
  }
  v.innerHTML = `<nav class="chips-row" aria-label="Routines">${chips.map(([k, l]) =>
      `<button class="chip" type="button" data-r="${k}" aria-pressed="${k === id}">${esc(l)}${k === tonight ? ' · tonight' : ''}</button>`).join('')}</nav>
    ${body}
    <p class="small muted">Stretch to mild tension, never pain. Clips play on mute; tap one for sound.</p>`;
  v.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  hydrate(v); watch(v);
}

function moveCard(key, min) {
  const m = M.MOVES[key];
  const head = `<div class="move-head">${min ? `<span class="tag neutral num">${M.fmtMin(min)}</span>` : ''}<h3 class="h3">${esc(m.name)}</h3></div><span class="label">${esc(m.area)}</span>`;
  if (m.series) return `<li class="card move">${head}<p class="small">${esc(m.cues[0])}${min && min < 5 ? ' Tonight, do the first 4.' : ''}</p>
      <div class="steps">${m.steps.map((s, i) => `<div class="step">${vid('clips/' + s[0] + '.mp4', M.poster(s[0]), false)}<span class="label">${String(i + 1).padStart(2, '0')}</span><b class="small">${esc(s[1])}</b><span class="small muted">${esc(s[2])}</span></div>`).join('')}</div>
      <span class="small muted">From: ${esc(m.src)}</span></li>`;
  return `<li class="card move">${head}${m.clip ? vid(m.clip, M.poster((m.imgs || [])[0]), m.wide) : ''}
      <ol class="cues small">${m.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ol><span class="small muted">From: ${esc(m.src)}</span></li>`;
}
const vid = (src, poster, wide) => `<div class="clip ${wide ? 'wide' : ''}"><video class="clip-video" data-src="${src}" ${poster ? `data-poster="${poster}"` : ''} muted loop playsinline preload="none" aria-label="Demo clip. Tap for sound"></video>
  <p class="clip-missing-msg small muted">Clip unavailable right now.</p></div>`;

let io = null;
function watch(scope) {
  if (!('IntersectionObserver' in window)) return;
  io = io || new IntersectionObserver(es => es.forEach(e => {
    const x = e.target;
    if (e.isIntersecting && !matchMedia('(prefers-reduced-motion: reduce)').matches) x.play().catch(() => {}); else x.pause();
  }), { threshold: .4 });
  scope.querySelectorAll('video.clip-video').forEach(x => io.observe(x));
}

document.addEventListener('click', e => {
  if (!root || !root.isConnected || !root.contains(e.target)) return;
  const vd = e.target.closest('video.clip-video');
  if (vd) { vd.muted = !vd.muted; if (!vd.muted) vd.currentTime = 0; vd.play().catch(() => {}); return; }
  const c = e.target.closest('[data-r]');
  if (c) { pick = c.dataset.r; renderMob(root); return; }
  const a = e.target.closest('[data-m]');
  if (!a) return;
  const id = pick || tonightKey();
  if (a.dataset.m === 'start') return runRoutine(id, () => renderMob(root));
  if (a.dataset.m === 'toggle') {
    const was = doneTonight();
    if (was) { store.remove('mobility', L.today()); renderMob(root); toast('Marked not done.', { undo: () => { store.restore('mobility', was); renderMob(root); } }); }
    else { markDone(id); renderMob(root); toast('Mobility done for tonight.', { undo: () => { store.remove('mobility', L.today()); renderMob(root); } }); }
  }
});
