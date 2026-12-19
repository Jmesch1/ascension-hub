// Mobility tab: tonight's routine (matched to the day), the other routines, and the pre-lift warm-up.
import * as store from '../store.js';
import * as L from '../logic/lift.js';
import * as M from '../logic/mobility.js';
import { startTimer } from '../ui/timer.js';
import { toast, dismissToast } from '../ui/toast.js';
import { hydrate, creditLine } from '../media.js';
import { icon } from '../ui/icons.js';
import { exRow } from '../ui/exrow.js';
import { openSheet } from '../ui/sheet.js';
import { clipFrame, watchVideos, releaseVideos } from '../ui/clip.js';
import { isLoading, busy, ready } from '../ui/skeleton.js';
import { transition } from '../ui/vt.js';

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
const redraw = () => { if (root && root.isConnected && root.querySelector('.chips-row')) renderMob(root); };   // an Undo after leaving this tab just writes data
export function showRoutine(id) { pick = id; }

export function renderMob(v) {
  root = v;
  if (isLoading()) { busy(v, 'list'); return; }
  ready(v);
  const tonight = tonightKey(), id = pick || tonight, done = doneTonight();
  const chips = [...M.ROUTINES.map(r => [r.id, r.label]), ['warm', 'Warm-up']];
  let body;
  if (id === 'warm') {
    body = `<section class="card"><span class="label">Before Push, Upper and Shoulder days · about 5 min</span>
        <h2 class="display">Warm-up</h2><p class="small muted">Shoulder-blade strength work. One set of each before lifting, not at night.</p></section>
      <section class="card"><div class="xrows">${M.WARM.map(k => moveRow(k)).join('')}</div></section>`;
  } else {
    const r = M.routineById(id), tot = M.totalMin(r), isTonight = id === tonight;
    body = `<section class="card">
        <div class="between"><span class="label">${r.items.length} moves · ${M.fmtMin(tot)}${isTonight ? ' · tonight' : ''}</span>${done && isTonight ? `<span class="tag done">${icon('check')}Done tonight</span>` : ''}</div>
        <h2 class="display">${esc(r.label)}</h2><p class="small muted">${esc(r.note)}</p>
        <button class="btn primary block" type="button" data-m="start">Start timer</button>
        ${isTonight ? `<button class="btn text" type="button" data-m="toggle">${done ? 'Mark not done' : 'Mark done without the timer'}</button>` : ''}
      </section>
      <section class="card"><div class="xrows">${r.items.map(it => moveRow(it.m, it.min)).join('')}</div></section>`;
  }
  v.innerHTML = `<nav class="chips-row" aria-label="Routines">${chips.map(([k, l]) =>
      `<button class="chip" type="button" data-r="${k}" aria-pressed="${k === id}">${esc(l)}${k === tonight ? ' · tonight' : ''}</button>`).join('')}</nav>
    ${body}
    <p class="small muted">Stretch to mild tension, never pain. Tap a move for its clip and cues.</p>`;
  v.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  hydrate(v);
}

// One list row per move: thumbnail, name, one muted line. The hip series is a single row; its steps live in the detail sheet.
const posterOf = m => m.series ? M.poster(m.steps[0][0]) : M.poster((m.imgs || [])[0]);
function moveRow(key, min) {
  const m = M.MOVES[key];
  const meta = [m.series ? `${m.steps.length} steps` : m.area, min ? M.fmtMin(min) : ''].filter(Boolean).join(' · ');
  return exRow({ tag: 'button', name: m.name, meta, path: posterOf(m), kind: m.area === 'Finisher' ? 'lift' : 'mob', attrs: `data-mv="${esc(key)}" data-min="${min || ''}"` });
}

// Detail sheet: muted looping clip (still as poster), cues, source credit. The hip series shows one clip at a time and lets
// you pick the step, so only the visible step's video is ever requested.
function moveSheet(key, min) {
  const m = M.MOVES[key];
  openSheet(m.name, body => {
    if (!m.series) {
      body.innerHTML = `<div class="clip ${m.wide ? 'wide' : ''}">${clipFrame({ src: m.clip || null, poster: posterOf(m), label: 'Demo clip. Tap for sound' })}
        <ol class="cues small">${m.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ol>${creditLine(key, m.src)}</div>`;
      hydrate(body); watchVideos(body);
      return;
    }
    const tonight = min && min < 5 ? 4 : m.steps.length;
    let cur = 0;
    const draw = () => {
      releaseVideos(body);                          // the step we are leaving stops loading and playing
      const [id, name, cue] = m.steps[cur];
      body.innerHTML = `<p class="small">${esc(m.cues[0])}${tonight < m.steps.length ? ' Tonight, do the first 4.' : ''}</p>
        <div class="clip">${clipFrame({ src: 'clips/' + id + '.mp4', poster: M.poster(id), label: `Step ${cur + 1}: ${name}. Tap for sound` })}
          <p class="small"><b>${esc(name)}.</b> ${esc(cue)} Do both sides.</p></div>
        <div class="xrows">${m.steps.map((s, i) => exRow({ tag: 'button', chev: false, name: `${String(i + 1).padStart(2, '0')} · ${s[1]}`, meta: s[2], path: M.poster(s[0]), kind: 'mob',
          side: i < tonight && tonight < m.steps.length ? 'Tonight' : '', cls: i === cur ? 'is-current' : '', attrs: `data-step="${i}" aria-pressed="${i === cur}"` })).join('')}</div>
        ${creditLine(key, m.src)}`;
      hydrate(body); watchVideos(body);
    };
    body.onclick = e => {
      const b = e.target.closest('[data-step]'); if (!b) return;
      cur = +b.dataset.step; draw();
      body.querySelector(`[data-step="${cur}"]`)?.focus({ preventScroll: true });
    };
    draw();
  });
}

document.addEventListener('click', e => {
  if (!root || !root.isConnected || !root.contains(e.target)) return;
  const mv = e.target.closest('[data-mv]');
  if (mv) return moveSheet(mv.dataset.mv, +mv.dataset.min || 0);
  const c = e.target.closest('[data-r]');
  if (c) { dismissToast(); pick = c.dataset.r; transition(() => redraw()); return; }
  const a = e.target.closest('[data-m]');
  if (!a) return;
  const id = pick || tonightKey();
  if (a.dataset.m === 'start') return runRoutine(id, () => redraw());
  if (a.dataset.m === 'toggle') {
    const was = doneTonight();
    if (was) { store.remove('mobility', L.today()); redraw(); toast('Marked not done.', { undo: () => { store.restore('mobility', was); redraw(); } }); }
    else { markDone(id); redraw(); toast('Mobility done for tonight.', { undo: () => { store.remove('mobility', L.today()); redraw(); } }); }
  }
});
