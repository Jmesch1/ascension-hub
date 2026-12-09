// Today tab: the day at a glance. Today's lifts (target vs last), tonight's mobility, morning weight.
import * as store from '../store.js';
import * as L from '../logic/lift.js';
import * as M from '../logic/mobility.js';
import { PHASE } from '../data/program.js';
import { finishRest } from './lift.js';
import { tonightKey, doneTonight, runRoutine, markDone, showRoutine } from './mobility.js';
import { toast } from '../ui/toast.js';
import { meters } from './body.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
const days = (a, b) => Math.round((L.parseD(b) - L.parseD(a)) / 864e5);
let root = null, editWeight = false;

function state() {
  const targets = {}, swaps = {};
  for (const t of store.all('targets')) targets[t.lift_id] = +t.weight;
  for (const s of store.all('swaps')) swaps[s.slot_id] = s.swap_to;
  return { sessions: store.all('sessions'), targets, swaps };
}
const weights = () => store.all('weights').filter(w => !w.deleted).sort((a, b) => b.date.localeCompare(a.date));

export function renderToday(v) {
  root = v;
  const st = state(), t = L.today(), ti = L.todayInfo(st.sessions), D = L.dayDef(ti.day);
  const rot = L.rot(), isRest = ti.day === 'rest';
  const chips = [0, 1, 2, 3].map(i => {
    const k = rot[(ti.slot + i) % rot.length];
    return `<li class="rot ${i === 0 ? 'cur' : ''}">${i === 0 ? '<span class="sr-only">Today: </span>' : i === 1 ? '<span class="rot-k">Next</span> ' : ''}${esc(L.dayLabel(k))}</li>`;
  }).join('');
  const pd = days(PHASE.start, t) + 1, plen = days(PHASE.start, PHASE.end) + 1;
  const next = PHASE.milestones.find(m => m[0] >= t);
  const phase = pd >= 1 && pd <= plen ? `Phase 1, day ${pd} of ${plen}${next ? (next[0] === t ? ` · ${esc(next[1])} today` : ` · ${esc(next[1].split(',')[0])} ${L.shortDate(next[0])}`) : ''}` : '';

  // lifting
  const lifts = isRest ? [] : D.lifts.slice(0, 3).map(b => L.effLift(b, st.swaps));
  const more = isRest ? 0 : D.lifts.length - lifts.length;
  const liftPrimary = !ti.done;
  let liftBody;
  if (ti.done) liftBody = `<p>${esc(L.dayLabel(ti.day))} is logged. <span class="muted">Next up: ${esc(L.dayLabel(L.nextDayAfter(ti.slot)))}.</span></p>
      <button class="btn quiet block" type="button" data-t="lift">View the log</button>`;
  else if (isRest) liftBody = `<p class="small">Rest day. Tonight's mobility includes neck training.</p>
      <button class="btn primary block" type="button" data-t="rest">Mark rest day done</button>`;
  else liftBody = `<ul class="tlifts">${lifts.map(l => liftRow(l, st)).join('')}</ul>
      <p class="small">${more > 0 ? `<span class="muted">+ ${more} more lifts.</span> ` : ''}${['push', 'upper', 'shoulders'].includes(ti.day) ? `Warm-up first, 5 min. <button class="btn text inline" type="button" data-t="warm">Show it</button>` : ''}</p>
      <button class="btn primary block" type="button" data-t="lift">Start ${esc(D.label)}</button>`;

  // mobility
  const mk = tonightKey(), r = M.routineById(mk), mdone = doneTonight();
  const mob = `<section class="card" aria-labelledby="t-mob">
      <div class="between"><h2 class="label" id="t-mob">Tonight · mobility</h2>${mdone ? '<span class="tag done">✓ Done</span>' : ''}</div>
      <p><b>${esc(r.label)}</b> <span class="muted">· ${r.items.length} moves · ${M.fmtMin(M.totalMin(r))}</span></p>
      <div class="row2">
        <button class="btn ${liftPrimary || mdone ? '' : 'primary'}" type="button" data-t="mobstart">Start timer</button>
        <button class="btn quiet" type="button" data-t="mobdone">${mdone ? 'Mark not done' : 'Mark done'}</button>
      </div></section>`;

  v.innerHTML = `
    <section class="card" aria-labelledby="t-day">
      <span class="label">${ti.done ? 'Done today' : 'Today'} · ${esc(L.niceDate(t))}</span>
      <h2 class="display-xl" id="t-day">${esc(L.dayLabel(ti.day))}</h2>
      ${phase ? `<p class="small muted">${phase}</p>` : ''}
      <ol class="rotation" aria-label="Coming up">${chips}</ol>
    </section>
    <section class="card" aria-labelledby="t-lifts">
      <h2 class="label" id="t-lifts">Lifts</h2>
      ${liftBody}
    </section>
    ${new Date().getDay() === 0 ? `<div class="card note"><p class="small"><b>Sunday.</b> Weekly check-in is due. <button class="btn text inline" type="button" data-t="check">Open check-in</button></p></div>` : ''}
    ${mob}
    ${foodCard(t)}
    ${weightCard(t)}`;
}

function liftRow(l, st) {
  const tg = st.targets[l.id], last = L.lastOf(l.id, st.sessions), lastTop = last ? L.topW(last.sets) : null;
  const up = l.type === 'load' && tg != null && lastTop != null && tg > lastTop;
  const big = l.type === 'bw' ? L.goalReps(l) : tg != null ? tg : '—';
  return `<li class="tlift">
      <div class="tl-main"><b>${esc(l.name)}</b>
        <span class="small muted num">Last${last ? ' ' + L.shortDate(last.date) + ': ' + esc(L.setsStr(last.sets)) : ': not logged yet'}</span></div>
      <div class="tl-side">${up ? `<span class="tag up">↑ ${r1(tg - lastTop)}</span>` : ''}<span><span class="tl-target num">${big}</span> <span class="small muted">${L.unitOf(l, tg)}</span></span></div></li>`;
}

function foodCard(t) {
  const f = store.get('app_state', 'food:' + t)?.value;
  return `<section class="card" aria-labelledby="t-food">
      <div class="between"><h2 class="label" id="t-food">Food today</h2><button class="btn text inline" type="button" data-t="food">${f ? 'Edit' : 'Enter totals'}</button></div>
      ${f ? meters(f) : '<p class="small muted">Log in Cronometer, then enter tonight\'s totals.</p>'}
    </section>`;
}

function weightCard(t) {
  const ws = weights(), w = ws.find(x => x.date === t), prev = ws.find(x => x.date < t);
  const recent = ws.slice(0, 5);
  const goal = `<p class="small muted">Started at ${PHASE.startLb} lb. Goal ${PHASE.goalLo}–${PHASE.goalHi} lb by ${L.shortDate(PHASE.end)}.</p>`;
  let body;
  if (w && !editWeight) {
    const d = prev ? r1(w.lb - prev.lb) : null;
    body = `<div class="between"><div><span class="big-num num">${r1(w.lb)}</span> <span class="small muted">lb today</span></div>
        <button class="btn quiet" type="button" data-t="wedit">Edit</button></div>
      ${d != null ? `<p class="small">${d === 0 ? 'Same as' : (d > 0 ? '+' : '−') + Math.abs(d) + ' lb since'} ${L.shortDate(prev.date)}.</p>` : ''}`;
  } else {
    const start = w ? w.lb : prev ? prev.lb : PHASE.startLb;
    body = `<div class="stepper"><span class="label">lb</span>
        <button class="btn" type="button" data-wstep="-0.1" aria-label="0.1 lb less">−.1</button>
        <input class="input num" id="t-w" type="text" inputmode="decimal" value="${r1(start)}" aria-label="Morning weight in lb">
        <button class="btn" type="button" data-wstep="0.1" aria-label="0.1 lb more">+.1</button></div>
      <p class="small muted">After the bathroom, before eating.${prev && !w ? ` Prefilled from ${L.shortDate(prev.date)}.` : ''}</p>
      <p class="msg err" id="t-wmsg" role="alert"></p>
      <button class="btn block" type="button" data-t="wsave">Log ${w ? 'new weight' : 'weight'}</button>`;
  }
  return `<section class="card" aria-labelledby="t-wt">
      <h2 class="label" id="t-wt">Morning weight</h2>
      ${body}
      ${recent.length ? `<ul class="kv small">${recent.map(x => `<li><span class="muted">${esc(L.niceDate(x.date))}</span><span class="num">${r1(x.lb)} lb</span></li>`).join('')}</ul>` : ''}
      ${goal}
    </section>`;
}

function saveWeight() {
  const inp = root.querySelector('#t-w'), msg = root.querySelector('#t-wmsg');
  const lb = parseFloat(String(inp.value).replace(',', '.'));
  if (!(lb > 60 && lb < 400)) { msg.textContent = 'Enter your weight in lb, like 147.6.'; inp.focus(); return; }
  const t = L.today(), before = store.get('weights', t);
  store.put('weights', { date: t, lb: r1(lb), logged_at: new Date().toISOString() });
  editWeight = false; renderToday(root);
  toast(`Logged ${r1(lb)} lb.`, { undo: () => { before ? store.put('weights', before) : store.remove('weights', t); renderToday(root); } });
}

document.addEventListener('click', e => {
  if (!root || !root.isConnected || !root.contains(e.target) || !root.querySelector('#t-day')) return;
  const s = e.target.closest('[data-wstep]');
  if (s) { const i = root.querySelector('#t-w'); const n = parseFloat(i.value) || 0; i.value = r1(n + +s.dataset.wstep); return; }
  const b = e.target.closest('[data-t]'); if (!b) return;
  const a = b.dataset.t;
  if (a === 'lift') location.hash = '#lift';
  else if (a === 'food') location.hash = '#food';
  else if (a === 'check') location.hash = '#check';
  else if (a === 'rest') finishRest(() => renderToday(root));
  else if (a === 'warm') { showRoutine('warm'); location.hash = '#mob'; }
  else if (a === 'mobstart') runRoutine(tonightKey(), () => renderToday(root));
  else if (a === 'mobdone') {
    const was = doneTonight();
    if (was) { store.remove('mobility', L.today()); toast('Marked not done.', { undo: () => { store.restore('mobility', was); renderToday(root); } }); }
    else { markDone(tonightKey()); toast('Mobility done for tonight.', { undo: () => { store.remove('mobility', L.today()); renderToday(root); } }); }
    renderToday(root);
  }
  else if (a === 'wedit') { editWeight = true; renderToday(root); root.querySelector('#t-w')?.focus(); }
  else if (a === 'wsave') saveWeight();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 't-w') saveWeight();
});
