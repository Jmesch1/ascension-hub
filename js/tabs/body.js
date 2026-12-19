// Food (totals copied from Cronometer), weekly Check-in, and Groceries. Ported from the old hub.
// Stored as app_state rows: food:YYYY-MM-DD, checkin:YYYY-MM-DD, groceries.
import * as store from '../store.js';
import * as L from '../logic/lift.js';
import { PHASE } from '../data/program.js';
import { lineChart } from '../ui/chart.js';
import { toast, dismissToast } from '../ui/toast.js';
import { icon } from '../ui/icons.js';
import { isLoading, busy, ready } from '../ui/skeleton.js';
// Undo closures only repaint when their own screen is still the one showing (the view container is shared by all tabs).
const here = (v, sel) => !!v && v.isConnected && !!v.querySelector(sel);
const loadingView = v => isLoading() ? (busy(v, 'cards'), true) : (ready(v), false);

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
export const PLAN = { kcal: 3000, protein: 155, carbs: 425, fat: 75, fiber: 35 };
const st = k => store.get('app_state', k)?.value ?? null;
const put = (k, value) => store.put('app_state', { key: k, value });
const shift = (d, n) => { const x = L.parseD(d); x.setDate(x.getDate() + n); return L.ymd(x); };
const days = (a, b) => Math.round((L.parseD(b) - L.parseD(a)) / 864e5);
const food = d => st('food:' + d);
const num = v => { v = String(v ?? '').trim().replace(',', '.'); return v === '' || isNaN(+v) ? null : +v; };
let foodDay = null;

/* ---------- FOOD ---------- */
function meter(label, v, goal, unit) {
  const pct = Math.min(100, goal ? v / goal * 100 : 0), hit = v >= goal;
  return `<div class="meter"><div class="top"><span class="label">${label}</span><span class="v">${Math.round(v)}<small>/ ${goal}${unit}${hit ? ' · hit' : ''}</small></span></div>
    <div class="track ${hit ? 'hit' : ''}" role="img" aria-label="${label} ${Math.round(v)} of ${goal}${unit}"><i style="width:${pct}%"></i></div></div>`;
}
export const meters = f => `<div class="meters">${meter('Calories', f.kcal || 0, PLAN.kcal, '')}${meter('Protein', f.protein || 0, PLAN.protein, ' g')}${f.carbs != null ? meter('Carbs', f.carbs, PLAN.carbs, ' g') : ''}${f.fat != null ? meter('Fat', f.fat, PLAN.fat, ' g') : ''}${f.fiber != null ? meter('Fiber', f.fiber, PLAN.fiber, ' g') : ''}</div>`;
function proteinDays(end) {
  let n = 0, any = false;
  for (let i = 0; i < 7; i++) { const f = food(shift(end, -i)); if (f) { any = true; if ((f.protein || 0) >= 150) n++; } }
  return any ? n : null;
}

export function renderFood(v) {
  if (loadingView(v)) return;
  const t = L.today(), sel = foodDay || t, f = food(sel) || {};
  const week = [...Array(7)].map((_, i) => shift(t, -i));
  const logged = week.map(food).filter(Boolean);
  const avg = k => logged.length ? Math.round(logged.reduce((s, x) => s + (x[k] || 0), 0) / logged.length) : null;
  const pd = proteinDays(t);
  const field = (id, label, val, ph, wide) => `<label class="field ${wide ? 'wide' : ''}"><span class="label">${label}</span><input class="input num" id="${id}" type="text" inputmode="decimal" value="${val ?? ''}" placeholder="${ph}"></label>`;
  v.innerHTML = `
    <section class="card" aria-labelledby="f-day">
      <div class="between"><span class="label">Totals from Cronometer</span>${f.kcal != null || f.protein != null ? `<span class="tag done">${icon('check')}Saved</span>` : ''}</div>
      <h2 class="display" id="f-day">${sel === t ? 'Today' : esc(L.niceDate(sel))}</h2>
      ${f.kcal != null || f.protein != null ? meters(f) : ''}
      <div class="grid2">
        ${field('fk', 'Calories', f.kcal, PLAN.kcal)}${field('fp', 'Protein g', f.protein, PLAN.protein)}
        ${field('fc', 'Carbs g', f.carbs, PLAN.carbs)}${field('fa', 'Fat g', f.fat, PLAN.fat)}
        ${field('ff', 'Fiber g (optional)', f.fiber, PLAN.fiber, true)}
      </div>
      <p class="msg err" id="f-msg" role="alert"></p>
      <button class="btn primary block" type="button" data-f="save">Save ${sel === t ? "today's" : esc(L.shortDate(sel))} totals</button>
      ${sel !== t ? '<button class="btn text" type="button" data-f="back">Back to today</button>' : ''}
      <p class="small muted">Targets: ${PLAN.kcal} kcal, 155 g protein (150+ counts as a hit), about ${PLAN.carbs} g carbs, about ${PLAN.fat} g fat, 30 to 38 g fiber. Copy the numbers from Cronometer's daily summary at night.</p>
    </section>
    <section class="card" aria-labelledby="f-week">
      <h2 class="label" id="f-week">Last 7 days · tap a day to edit</h2>
      <div class="stats">
        <div class="stat"><span class="label">Protein days</span><span class="v">${pd ?? '–'}<span class="small muted">/7</span></span></div>
        <div class="stat"><span class="label">Avg kcal</span><span class="v">${avg('kcal') ?? '–'}</span></div>
        <div class="stat"><span class="label">Avg protein</span><span class="v">${avg('protein') ?? '–'}</span></div>
      </div>
      <ul class="day-rows">${week.map(d => { const x = food(d); return `<li><button class="day-row" type="button" data-fday="${d}" aria-current="${d === sel}">
          <span class="between"><b>${d === t ? 'Today' : esc(L.niceDate(d))}</b><span class="small num muted">${x ? `${x.kcal ?? '–'} kcal · <span class="${(x.protein || 0) >= 150 ? 'ok-text' : ''}">${x.protein ?? '–'} P${(x.protein || 0) >= 150 ? icon('check') + '<span class="sr-only"> goal met</span>' : ''}</span> · ${x.carbs ?? '–'} C · ${x.fat ?? '–'} F` : 'Not entered'}</span></span>
          ${x ? `<span class="track ${(x.protein || 0) >= 150 ? 'hit' : ''}" aria-hidden="true"><i style="width:${Math.min(100, (x.protein || 0) / PLAN.protein * 100)}%"></i></span>` : ''}</button></li>`; }).join('')}</ul>
    </section>`;
}

function saveFood(v) {
  const t = L.today(), sel = foodDay || t, g = id => num(v.querySelector(id).value);
  const rec = { kcal: g('#fk'), protein: g('#fp'), carbs: g('#fc'), fat: g('#fa'), fiber: g('#ff'), at: new Date().toISOString() };
  if (rec.kcal == null && rec.protein == null) { v.querySelector('#f-msg').textContent = 'Enter at least calories or protein.'; return; }
  const before = food(sel);
  put('food:' + sel, rec); foodDay = null; renderFood(v); window.scrollTo(0, 0);
  toast(`Saved ${sel === t ? "today's" : L.shortDate(sel)} totals.`, { undo: () => { before ? put('food:' + sel, before) : store.remove('app_state', 'food:' + sel); if (here(v, '#f-day')) renderFood(v); } });
}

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
  const nf = (name, label, value, mode = 'numeric') => `<label class="field"><span class="label">${label}</span><input class="input num" name="${name}" type="text" inputmode="${mode}" value="${esc(value ?? '')}"></label>`;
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
        ${nf('proteinDays', 'Protein days /7', val('proteinDays', proteinDays(t)))}
        ${nf('vegDays', 'Veg or fruit 2+ meals /7', val('vegDays', ''))}
        ${nf('sleep', 'Avg sleep (hrs)', val('sleep', ''), 'decimal')}
        ${nf('mobNights', 'Mobility nights /7', val('mobNights', countMob(t)))}
        ${nf('skinDays', 'Skincare days /7', val('skinDays', ''))}
        ${nf('neck', 'Neck sessions /2', val('neck', countMob(t, m => m.routine === 'rest')))}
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
        <span class="muted">Protein ${c.proteinDays ?? '–'}/7 · mobility ${c.mobNights ?? '–'}/7 · sleep ${c.sleep ?? '–'} h · neck ${c.neck ?? '–'}/2 · bench ${esc(c.bench || '–')}</span>${c.notes ? `<span>${esc(c.notes)}</span>` : ''}</div>`).join('')}</section>` : ''}`;
}

function saveCheck(v) {
  const t = L.today(), f = v.querySelector('#c-form'), o = {};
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

/* ---------- GROCERIES ---------- */
const GROC_SEED = [
  ['walmart', 'Proteins', ['Ground beef', 'Steak', 'Chicken', 'Eggs', 'Cheese', 'Protein powder']],
  ['walmart', 'Carbs', ['Rice', 'Pasta', 'Oats', 'Flour (pizza dough)', 'Frozen waffles', 'Sweet potatoes', 'Canned black beans (low sodium)']],
  ['walmart', 'Frozen', ['Frozen berries', 'Frozen broccoli or mixed veg']],
  ['walmart', 'Dairy and extras', ['Whole milk', 'Vanilla yogurt (regular)', 'Raw honey', 'Nuts', 'Raisins', 'Sugar-free ketchup', 'Pizza sauce', 'Low-moisture mozzarella']],
  ['market', 'Produce', ['Bananas', 'Other fruit', 'Baby spinach or arugula', 'Bell peppers', 'Onions']]];
function seed() { let n = 0; const items = []; for (const [where, sec, arr] of GROC_SEED) for (const name of arr) items.push({ id: 'g' + (n++), name, where, sec, need: false }); return { items }; }
const groc = () => structuredClone(st('groceries') || st('legacy_state_groc') || seed());
let addWhere = 'walmart';

export function renderGroc(v) {
  if (loadingView(v)) return;
  const G = groc();
  const sec = (w, label, hint) => {
    const its = G.items.filter(i => i.where === w), need = its.filter(i => i.need).length, secs = [...new Set(its.map(i => i.sec))];
    return `<section class="card" aria-labelledby="g-${w}">
      <div class="between"><h2 class="h2" id="g-${w}">${label}</h2><span class="tag ${need ? 'neutral' : ''}">${need} on the list</span></div>
      <p class="small muted">${hint}</p>
      ${secs.map(s => `<div class="gsec"><span class="label">${esc(s)}</span>${its.filter(i => i.sec === s).map(i => `
        <div class="gitem ${i.need ? '' : 'off'}"><input type="checkbox" id="gi-${i.id}" data-g="${i.id}" ${i.need ? 'checked' : ''}><label for="gi-${i.id}">${esc(i.name)}</label>
          <button class="x" type="button" data-gx="${i.id}" aria-label="Remove ${esc(i.name)}">${icon('x')}</button></div>`).join('')}</div>`).join('')}
    </section>`;
  };
  const anyNeed = G.items.some(i => i.need);
  v.innerHTML = `<p class="small muted">Check what you need. Unchecked items stay as your staples list. After you shop, clear the checks.</p>
    <section class="card" aria-labelledby="g-add"><h2 class="label" id="g-add">Add an item</h2>
      <div class="addrow"><input class="input" id="g-name" type="text" placeholder="Item" aria-label="Item name" enterkeyhint="done">
        <button class="btn" type="button" data-ga="1">Add</button>
        <div class="seg" role="group" aria-label="Where">${[['walmart', 'Walmart'], ['market', 'Market']].map(([k, l]) => `<button type="button" data-gw="${k}" aria-pressed="${addWhere === k}">${l}</button>`).join('')}</div></div>
    </section>
    ${sec('walmart', 'Walmart (online)', 'Staples and frozen. Scan with Yuka.')}
    ${sec('market', 'Market (in person)', 'Fresh produce and fruit.')}
    ${anyNeed ? '<button class="btn block" type="button" data-gclear="1">Done shopping, clear checks</button>' : ''}`;
}
// Writes the list. `undo` (optional) = { msg, run(list) -> list }: run gets a fresh copy of the CURRENT list and returns the
// repaired one, so Undo only touches what its own action changed (items added or ticked since stay as they are).
// If no grocery record existed before this action and Undo brings back exactly the default list, the record is dropped again.
function saveGroc(G, v, undo) {
  const hadRecord = !!(st('groceries') || st('legacy_state_groc'));
  put('groceries', G); renderGroc(v);
  if (!undo) { dismissToast(); return; }                   // any other grocery change closes a live Undo toast
  toast(undo.msg, { undo: () => {
    const list = undo.run(groc());
    if (!hadRecord && JSON.stringify(list) === JSON.stringify(seed())) store.remove('app_state', 'groceries'); else put('groceries', list);
    if (here(v, '#g-add')) renderGroc(v);
  } });
}
function addItem(v) {
  const inp = v.querySelector('#g-name'), n = inp.value.trim(); if (!n) { inp.focus(); return; }
  const G = groc();
  G.items.push({ id: 'g' + Date.now(), name: n, where: addWhere, sec: addWhere === 'market' ? 'Produce' : 'Added', need: true });
  saveGroc(G, v);
  v.querySelector('#g-name').focus();
}

/* ---------- events ---------- */
let roots = { food: null, check: null, groc: null };
export const bindFood = v => (roots.food = v, renderFood(v));
export const bindCheck = v => (roots.check = v, renderCheck(v));
export const bindGroc = v => (roots.groc = v, renderGroc(v));
const live = (k, e) => roots[k] && roots[k].isConnected && roots[k].contains(e.target);
const which = () => roots.food?.querySelector('#f-day') ? 'food' : roots.check?.querySelector('#c-form') ? 'check' : roots.groc?.querySelector('#g-add') ? 'groc' : null;

document.addEventListener('click', e => {
  const k = which(); if (!k || !live(k, e)) return;
  const v = roots[k], t = e.target;
  if (k === 'food') {
    const d = t.closest('[data-fday]'); if (d) { foodDay = d.dataset.fday === L.today() ? null : d.dataset.fday; renderFood(v); window.scrollTo(0, 0); return; }
    const a = t.closest('[data-f]'); if (!a) return;
    if (a.dataset.f === 'save') saveFood(v); else { foodDay = null; renderFood(v); }
  } else if (k === 'check') {
    if (t.closest('[data-c="save"]')) saveCheck(v);
  } else if (k === 'groc') {
    const w = t.closest('[data-gw]'); if (w) { addWhere = w.dataset.gw; v.querySelectorAll('[data-gw]').forEach(b => b.setAttribute('aria-pressed', b === w)); return; }
    if (t.closest('[data-ga]')) return addItem(v);
    const x = t.closest('[data-gx]');
    if (x) {
      const G = groc(), at = G.items.findIndex(i => i.id === x.dataset.gx); if (at < 0) return;
      const [it] = G.items.splice(at, 1);
      return saveGroc(G, v, { msg: `Removed ${it.name}.`, run: L2 => { if (!L2.items.some(i => i.id === it.id)) L2.items.splice(Math.min(at, L2.items.length), 0, it); return L2; } });   // back at its old index
    }
    if (t.closest('[data-gclear]')) {
      const G = groc(), ids = G.items.filter(i => i.need).map(i => i.id);
      G.items.forEach(i => i.need = false);
      return saveGroc(G, v, { msg: 'Checks cleared.', run: L2 => { L2.items.forEach(i => { if (ids.includes(i.id)) i.need = true; }); return L2; } });   // only the ones it cleared
    }
  }
});
document.addEventListener('change', e => {
  if (which() !== 'groc' || !live('groc', e)) return;
  const c = e.target.closest('[data-g]'); if (!c) return;
  const G = groc(), it = G.items.find(i => i.id === c.dataset.g); it.need = c.checked; saveGroc(G, roots.groc);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'g-name') { e.preventDefault(); addItem(roots.groc); }
  else if (['fk', 'fp', 'fc', 'fa', 'ff'].includes(e.target.id) && e.target.id === 'ff') saveFood(roots.food);
});
