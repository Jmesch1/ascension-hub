// Weekly Check-in (bodyweight trend, weekly numbers, milestones). Ported from the old hub.
// Stored as app_state rows: checkin:YYYY-MM-DD.
import * as store from '../store.js';
import * as L from '../logic/lift.js';
import { PHASE } from '../data/program.js';
import { lineChart } from '../ui/chart.js';
import { toast } from '../ui/toast.js';
import { icon } from '../ui/icons.js';
import { isLoading, busy, ready } from '../ui/skeleton.js';
// Undo closures only repaint when their own screen is still the one showing (the view container is shared by all tabs).
const here = (v, sel) => !!v && v.isConnected && !!v.querySelector(sel);
const loadingView = v => isLoading() ? (busy(v, 'cards'), true) : (ready(v), false);

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
const st = k => store.get('app_state', k)?.value ?? null;
const put = (k, value) => store.put('app_state', { key: k, value });
const shift = (d, n) => { const x = L.parseD(d); x.setDate(x.getDate() + n); return L.ymd(x); };
const days = (a, b) => Math.round((L.parseD(b) - L.parseD(a)) / 864e5);
const num = v => { v = String(v ?? '').trim().replace(',', '.'); return v === '' || isNaN(+v) ? null : +v; };

/* ---------- CHECK-IN ---------- */
const weights = () => { const m = {}; for (const w of store.all('weights')) if (!w.deleted) m[w.date] = +w.lb; return m; };
function weekAvg(end, W) { const a = []; for (let i = 0; i < 7; i++) { const x = W[shift(end, -i)]; if (x) a.push(x); } return a.length ? r1(a.reduce((p, c) => p + c, 0) / a.length) : null; }
function countMob(end, pred) { let n = 0; for (let i = 0; i < 7; i++) { const m = store.get('mobility', shift(end, -i)); if (m && !m.deleted && (!pred || pred(m))) n++; } return n; }
const checkins = () => store.all('app_state').filter(r => r.key.startsWith('checkin:') && !r.deleted).map(r => ({ date: r.key.slice(8), ...r.value })).sort((a, b) => b.date.localeCompare(a.date));

export function renderCheck(v) {
  if (loadingView(v)) return;
  const t = L.today(), W = weights(), pts = Object.entries(W).sort().map(([x, y]) => ({ x, y }));
  const a7 = weekAvg(t, W), prev = weekAvg(shift(t, -7), W), rate = a7 != null && prev != null ? r1(a7 - prev) : null;
  const bench = L.lastOf('bench', store.all('sessions'));
  const ex = st('checkin:' + t) || {};
  const val = (k, d) => ex[k] != null ? ex[k] : d;
  const firstSun = new Date().getDay() === 0 && new Date().getDate() <= 7;
  const nf = (name, label, value, mode = 'numeric', wide = false) => `<label class="field${wide ? ' wide' : ''}"><span class="label">${label}</span><input class="input num" name="${name}" type="text" inputmode="${mode}" value="${esc(value ?? '')}"></label>`;
  const pace = rate == null ? '' : rate < 0.25 ? '<div class="card note"><p class="small"><b>Under pace.</b> Add about 200 calories a day.</p></div>' : rate > 1 ? '<div class="card note"><p class="small"><b>Over 1 lb a week.</b> Trim a little.</p></div>' : '';
  const past = checkins().filter(c => c.date !== t || ex.savedAt);
  v.innerHTML = `
    <section class="card" aria-labelledby="c-bw">
      <h2 class="label" id="c-bw">Bodyweight · Phase 1</h2>
      <p class="small">Goal <b>${PHASE.goalLo}–${PHASE.goalHi} lb</b> by ${L.shortDate(PHASE.end)}, about 0.5–0.75 lb a week.</p>
      ${pts.length ? lineChart(pts, { band: [PHASE.goalLo, PHASE.goalHi], goalDate: PHASE.end, startDate: PHASE.start, startY: PHASE.startLb, label: 'Morning weight' }) : '<p class="empty small">Log a few mornings on Today and the trend shows up here.</p>'}
      <div class="stats">
        <div class="stat"><span class="label">7-day avg</span><span class="v">${a7 ?? '–'}</span></div>
        <div class="stat"><span class="label">vs last week</span><span class="v">${rate == null ? '–' : (rate > 0 ? '+' : '') + rate}</span></div>
        <div class="stat"><span class="label">Latest</span><span class="v">${pts.length ? pts[pts.length - 1].y : '–'}</span></div>
      </div>
      <p class="small muted">Log your morning weight on the Today tab.</p>
    </section>
    ${pace}
    <section class="card" id="c-form" aria-labelledby="c-wk">
      <div class="between"><h2 class="label" id="c-wk">Weekly check-in · ${esc(L.niceDate(t))}</h2>${ex.savedAt ? `<span class="tag done">${icon('check')}Saved</span>` : ''}</div>
      <p class="small muted">Prefilled from what the app already knows. Adjust anything that's off.</p>
      <div class="grid2">
        ${nf('avgWeight', 'Avg morning weight', val('avgWeight', a7), 'decimal')}
        <label class="field"><span class="label">Bench top set</span><input class="input" name="bench" type="text" value="${esc(val('bench', bench ? L.setsStr(bench.sets) : ''))}"></label>
        ${nf('vegDays', 'Veg or fruit 2+ meals /7', val('vegDays', ''))}
        ${nf('sleep', 'Avg sleep (hrs)', val('sleep', ''), 'decimal')}
        ${nf('mobNights', 'Mobility nights /7', val('mobNights', countMob(t)))}
        ${nf('skinDays', 'Skincare days /7', val('skinDays', ''))}
        ${nf('neck', 'Neck sessions /2', val('neck', countMob(t, m => m.routine === 'rest')), 'numeric', true)}
      </div>
      <label class="field"><span class="label">Notes: energy, clothes, digestion, face puffiness, hair</span><textarea class="input" name="notes">${esc(val('notes', ''))}</textarea></label>
      <details ${firstSun || ex.waist != null ? 'open' : ''}><summary class="label">Monthly extras (first Sunday)</summary>
        <div class="stack">
          ${nf('waist', 'Waist at belly button (in)', val('waist', ''), 'decimal')}
          <label class="check"><input type="checkbox" name="photos" ${ex.photos ? 'checked' : ''}><span>Body and face photos</span></label>
          <label class="check"><input type="checkbox" name="hairPhotos" ${ex.hairPhotos ? 'checked' : ''}><span>Hair photos (Nov 5 setup + dry)</span></label>
        </div></details>
      <p class="msg err" id="c-msg" role="alert"></p>
      <button class="btn primary block" type="button" data-c="save">${ex.savedAt ? 'Update check-in' : 'Save check-in'}</button>
    </section>
    <section class="card" aria-labelledby="c-ms">
      <h2 class="label" id="c-ms">Milestones</h2>
      <ul class="kv small">${PHASE.milestones.map(([d, l]) => `<li><span class="${d < t ? 'muted' : ''}">${L.shortDate(d)} · ${esc(l)}</span><span class="muted num">${d < t ? 'Past' : d === t ? 'Today' : days(t, d) + ' days'}</span></li>`).join('')}</ul>
    </section>
    ${past.length ? `<section class="card" aria-labelledby="c-past"><h2 class="label" id="c-past">Past check-ins</h2>
      ${past.map(c => `<div class="past-checkin small"><div class="between"><b>${esc(L.shortDate(c.date))}</b><span class="num muted">${c.avgWeight ?? '–'} lb${c.waist ? ' · waist ' + c.waist : ''}</span></div>
        <span class="muted">Mobility ${c.mobNights ?? '–'}/7 · sleep ${c.sleep ?? '–'} h · neck ${c.neck ?? '–'}/2 · bench ${esc(c.bench || '–')}</span>${c.notes ? `<span>${esc(c.notes)}</span>` : ''}</div>`).join('')}</section>` : ''}`;
}

function saveCheck(v) {
  const t = L.today(), f = v.querySelector('#c-form'), o = { ...(st('checkin:' + t) || {}) }; // keep fields the form no longer shows
  for (const i of f.querySelectorAll('[name]')) {
    if (i.type === 'checkbox') o[i.name] = i.checked;
    else if (['bench', 'notes'].includes(i.name)) o[i.name] = i.value.trim();
    else { const n = num(i.value); if (i.value.trim() !== '' && n == null) { v.querySelector('#c-msg').textContent = 'Use numbers only in the number boxes.'; i.focus(); return; } o[i.name] = n; }
  }
  o.savedAt = new Date().toISOString();
  const before = st('checkin:' + t);
  put('checkin:' + t, o); renderCheck(v);
  toast('Check-in saved.', { undo: () => { before ? put('checkin:' + t, before) : store.remove('app_state', 'checkin:' + t); if (here(v, '#c-form')) renderCheck(v); } });
}

/* ---------- events ---------- */
let root = null;
export const bindCheck = v => (root = v, renderCheck(v));
const live = e => root && root.isConnected && root.contains(e.target) && !!root.querySelector('#c-form');

document.addEventListener('click', e => {
  if (live(e) && e.target.closest('[data-c="save"]')) saveCheck(root);
});
