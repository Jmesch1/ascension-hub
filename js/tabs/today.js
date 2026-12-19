// Today tab: the day at a glance. Today's lifts (target vs last), tonight's mobility, morning weight.
import * as store from '../store.js';
import * as L from '../logic/lift.js';
import * as M from '../logic/mobility.js';
import { PHASE } from '../data/program.js';
import { finishRest, showLogView } from './lift.js';
import { PLAN } from './body.js';
import { tonightKey, doneTonight, runRoutine, markDone, showRoutine } from './mobility.js';
import { toast } from '../ui/toast.js';
import { hydrate } from '../media.js';
import { stillOf } from '../data/library.js';
import { openSheet, closeSheet } from '../ui/sheet.js';
import { exRow } from '../ui/exrow.js';
import { emptyState } from '../ui/empty.js';
import { icon } from '../ui/icons.js';
import { isLoading, busy, ready } from '../ui/skeleton.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
const days = (a, b) => Math.round((L.parseD(b) - L.parseD(a)) / 864e5);
let root = null;
// Repaint only if Today is still what's on screen (an Undo may fire after you changed tab: then it just writes data).
const redraw = () => { if (root && root.isConnected && root.querySelector('#t-hero')) renderToday(root); };
const sheetEl = () => document.querySelector('.sheet:not([inert])');

function state() {
  const targets = {}, swaps = {};
  for (const t of store.all('targets')) targets[t.lift_id] = +t.weight;
  for (const s of store.all('swaps')) swaps[s.slot_id] = s.swap_to;
  return { sessions: store.all('sessions'), targets, swaps };
}
const weights = () => store.all('weights').filter(w => !w.deleted).sort((a, b) => b.date.localeCompare(a.date));

export function renderToday(v) {
  root = v;
  if (isLoading()) { busy(v, 'today'); return; }
  ready(v);
  const st = state(), t = L.today(), ti = L.todayInfo(st.sessions), D = L.dayDef(ti.day);
  const rot = L.rot(), isRest = ti.day === 'rest';
  const chips = [1, 2, 3].map(i => {
    const k = rot[(ti.slot + i) % rot.length];
    return `<li class="rot">${i === 1 ? '<span class="muted">Next:</span> ' : ''}${esc(L.dayLabel(k))}</li>`;
  }).join('');
  const pd = days(PHASE.start, t) + 1, plen = days(PHASE.start, PHASE.end) + 1;
  const next = PHASE.milestones.find(m => m[0] >= t);
  const phase = pd >= 1 && pd <= plen ? `Phase 1, day ${pd} of ${plen}${next ? (next[0] === t ? ` · ${esc(next[1])} today` : ` · ${esc(next[1].split(',')[0])} ${L.shortDate(next[0])}`) : ''}` : '';
  const phaseHtml = phase ? `<p class="small muted">${phase}</p>` : '';
  const chipsHtml = `<ol class="rotation" aria-label="Coming up">${chips}</ol>`;

  // hero: the one filled (accent) button on this screen is always inside it
  let hero;
  if (isRest && !ti.done) {
    hero = `<span class="label">Today</span>
      ${emptyState({ flush: true, title: 'Rest day', line: 'Recover today — mobility tonight is still on.', extra: phaseHtml + chipsHtml, action: { label: 'Mark rest day done', attrs: 'data-t="rest"', primary: true } })}`;
  } else {
    const lifts = isRest ? [] : D.lifts.slice(0, 3).map(b => L.effLift(b, st.swaps));
    const more = isRest ? 0 : D.lifts.length - lifts.length;
    let body;
    if (ti.done) body = `<p>${esc(L.dayLabel(ti.day))} is logged. <span class="muted">Next up: ${esc(L.dayLabel(L.nextDayAfter(ti.slot)))}.</span></p>
      <button class="btn primary block" type="button" data-t="golog">View the log</button>`;
    else body = `<ul class="tlifts xrows">${lifts.map(l => liftRow(l, st)).join('')}</ul>
      <p class="small">${more > 0 ? `<span class="muted">+${more} more lifts.</span> ` : ''}${['push', 'upper', 'shoulders'].includes(ti.day) ? `Warm-up first, 5 min. <button class="btn text inline" type="button" data-t="warm">Show it</button>` : ''}</p>
      <button class="btn primary block" type="button" data-t="lift">Start ${esc(D.label)}</button>`;
    hero = `<span class="label">${ti.done ? 'Done today' : 'Today'}</span>
      <h2 class="display">${esc(L.dayLabel(ti.day))}</h2>
      ${phaseHtml}${chipsHtml}${body}`;
  }

  // tiles
  const mk = tonightKey(), r = M.routineById(mk), mdone = doneTonight();
  const f = store.get('app_state', 'food:' + t)?.value;
  const ws = weights(), lastW = ws[0], wToday = !!lastW && lastW.date === t;
  const lastSess = L.sortedSessions(st.sessions).find(s => s.day !== 'rest');
  const tiles = `<div class="tiles">
      <section class="card tile" aria-labelledby="t-mob"><h2 class="label" id="t-mob">Mobility</h2>
        <div class="tile-v num"${mdone ? ' data-ok' : ''}>${mdone ? 'Done' : M.fmtMin(M.totalMin(r))}</div>
        <p class="small muted">Tonight · ${r.items.length} moves</p>
        <div class="tile-acts"><button class="btn text" type="button" data-t="mobstart">Start timer</button>
          <button class="btn text" type="button" data-t="mobdone">${mdone ? 'Mark not done' : 'Mark done'}</button></div></section>
      <section class="card tile" aria-labelledby="t-food"><h2 class="label" id="t-food">Food today</h2>
        ${f && f.kcal != null ? `<div class="tile-v num">${Math.round(f.kcal).toLocaleString()} <span class="tile-unit">kcal</span></div>` : '<div class="tile-v none">Not entered yet</div>'}
        <p class="small muted num">${f && f.protein != null ? `${Math.round(f.protein)} / ${PLAN.protein} g protein` : 'Log in Cronometer first.'}</p>
        <div class="tile-acts"><button class="btn text" type="button" data-t="food"${f ? ' aria-label="Edit food"' : ''}>${f ? 'Edit' : 'Enter totals'}</button></div></section>
      <section class="card tile" aria-labelledby="t-wt"><h2 class="label" id="t-wt">Morning weight</h2>
        ${wToday ? `<div class="tile-v num">${r1(lastW.lb)} <span class="tile-unit">lb</span></div>` : '<div class="tile-v none">Not logged yet</div>'}
        <p class="small muted num">${!wToday && lastW ? `Last ${r1(lastW.lb)} lb · ${L.shortDate(lastW.date).replace(' ', '\u00a0')}` : `Goal ${PHASE.goalLo}–${PHASE.goalHi} lb by ${L.shortDate(PHASE.end)}`}</p>
        <div class="tile-acts"><button class="btn text" type="button" data-t="wedit"${wToday ? ' aria-label="Edit weight"' : ''}>${wToday ? 'Edit' : 'Log weight'}</button></div></section>
      <section class="card tile" aria-labelledby="t-last"><h2 class="label" id="t-last">Last workout</h2>
        ${lastSess ? `<div class="tile-v text">${esc(lastSess.day_label || L.dayLabel(lastSess.day))}</div>` : '<div class="tile-v none">No workouts yet</div>'}
        <p class="small muted num">${lastSess ? esc(L.niceDate(lastSess.date)) : 'Your first one shows up here.'}</p>
        <div class="tile-acts"><button class="btn text" type="button" data-t="golog">Open Lift log</button></div></section>
    </div>`;

  const recent = L.sortedSessions(st.sessions).slice(0, 5);
  const activity = `<section class="card" aria-labelledby="t-recent"><h2 class="label" id="t-recent">Recent activity</h2>
      ${recent.length ? `<div class="xrows">${recent.map(s => { const ls = Object.values(s.lifts || {});
        return exRow({ name: s.day_label || L.dayLabel(s.day), kind: s.day === 'rest' ? 'sun' : 'lift',
          meta: `${L.shortDate(s.date)} · ${ls.length ? ls.filter(x => x.hit).length + ' of ' + ls.length + ' hit' : 'Rest'}` }); }).join('')}</div>`
      : emptyState({ title: 'No history yet', line: 'Log your first set and it shows up here.', action: { label: "Go to today's workout", attrs: 'data-t="golog"' }, level: 3 })}
    </section>`;

  v.innerHTML = `
    <section class="card hero" id="t-hero" aria-label="Today's workout">${hero}</section>
    ${new Date().getDay() === 0 ? `<div class="card note"><p class="small"><b>Sunday.</b> Weekly check-in is due. <button class="btn text inline" type="button" data-t="check">Open check-in</button></p></div>` : ''}
    ${tiles}
    ${activity}`;
  hydrate(v);
}

function liftRow(l, st) {
  const tg = st.targets[l.id], last = L.lastOf(l.id, st.sessions), lastTop = last ? L.topW(last.sets) : null;
  const up = l.type === 'load' && tg != null && lastTop != null && tg > lastTop;
  // the target sits in its own right-hand slot with its unit, so it is never cut off
  const tgt = l.type === 'bw' ? `${L.goalReps(l)} reps` : tg != null ? `${tg} ${L.unitOf(l, tg)}` : 'No target yet';
  const side = `${up ? `${icon('arrow-up', 'inline')}<span class="sr-only">Up </span>` : ''}${esc(tgt)}`;
  return exRow({ tag: 'li', name: l.name, meta: last ? `Last ${L.shortDate(last.date)}: ${L.setsStr(last.sets)}` : 'Not logged yet', path: stillOf(l.id), kind: 'lift', side });
}

function openWeight() {
  const t = L.today(), ws = weights(), w = ws.find(x => x.date === t), prev = ws.find(x => x.date < t);
  const recent = ws.slice(0, 5), start = w ? w.lb : prev ? prev.lb : PHASE.startLb;
  const d = w && prev ? r1(w.lb - prev.lb) : null;
  openSheet('Morning weight', body => {
    body.innerHTML = `<div class="stepper"><span class="label">lb</span>
        <button class="btn quiet" type="button" data-wstep="-0.1" aria-label="0.1 lb less">−.1</button>
        <input class="input quiet num" id="t-w" type="text" inputmode="decimal" value="${r1(start)}" aria-label="Morning weight in lb">
        <button class="btn quiet" type="button" data-wstep="0.1" aria-label="0.1 lb more">+.1</button></div>
      <p class="small muted">After the bathroom, before eating.${prev && !w ? ` Prefilled from ${L.shortDate(prev.date)}.` : ''}</p>
      ${d != null ? `<p class="small">${d === 0 ? 'Same as' : (d > 0 ? '+' : '−') + Math.abs(d) + ' lb since'} ${L.shortDate(prev.date)}.</p>` : ''}
      <p class="msg err" id="t-wmsg" role="alert"></p>
      <button class="btn quiet block" type="button" data-t="wsave">Log ${w ? 'new weight' : 'weight'}</button>
      ${recent.length ? `<ul class="kv small">${recent.map(x => `<li><span class="muted">${esc(L.niceDate(x.date))}</span><span class="num">${r1(x.lb)} lb</span></li>`).join('')}</ul>` : ''}
      <p class="small muted">Started at ${PHASE.startLb} lb. Goal ${PHASE.goalLo}–${PHASE.goalHi} lb by ${L.shortDate(PHASE.end)}.</p>`;
    body.onclick = e => {
      const s = e.target.closest('[data-wstep]');
      if (s) { const i = body.querySelector('#t-w'); const n = parseFloat(i.value) || 0; i.value = r1(n + +s.dataset.wstep); return; }
      if (e.target.closest('[data-t="wsave"]')) saveWeight();
    };
  });
  setTimeout(() => sheetEl()?.querySelector('#t-w')?.focus(), 0);
}

function saveWeight() {
  const sh = sheetEl(); if (!sh) return;
  const inp = sh.querySelector('#t-w'), msg = sh.querySelector('#t-wmsg');
  const lb = parseFloat(String(inp.value).replace(',', '.'));
  if (!(lb > 60 && lb < 400)) { msg.textContent = 'Enter your weight in lb, like 147.6.'; inp.focus(); return; }
  const t = L.today(), before = store.get('weights', t);
  store.put('weights', { date: t, lb: r1(lb), logged_at: new Date().toISOString() });
  closeSheet(); redraw(); root.querySelector('[data-t="wedit"]')?.focus();
  toast(`Logged ${r1(lb)} lb.`, { undo: () => { before ? store.put('weights', before) : store.remove('weights', t); redraw(); } });
}

document.addEventListener('click', e => {
  if (!root || !root.isConnected || !root.contains(e.target) || !root.querySelector('#t-hero')) return;
  const b = e.target.closest('[data-t]'); if (!b) return;
  const a = b.dataset.t;
  if (a === 'lift') location.hash = '#lift';
  else if (a === 'food') location.hash = '#food';
  else if (a === 'check') location.hash = '#check';
  else if (a === 'rest') finishRest(() => redraw());
  else if (a === 'warm') { showRoutine('warm'); location.hash = '#mob'; }
  else if (a === 'mobstart') runRoutine(tonightKey(), () => redraw());
  else if (a === 'mobdone') {
    const was = doneTonight();
    if (was) { store.remove('mobility', L.today()); toast('Marked not done.', { undo: () => { store.restore('mobility', was); redraw(); } }); }
    else { markDone(tonightKey()); toast('Mobility done for tonight.', { undo: () => { store.remove('mobility', L.today()); redraw(); } }); }
    redraw();
  }
  else if (a === 'wedit') openWeight();
  else if (a === 'golog') { showLogView(); location.hash = '#lift'; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 't-w') saveWeight();
});
