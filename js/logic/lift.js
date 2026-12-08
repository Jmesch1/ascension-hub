// Lifting rules, ported from the old hub. Pure functions: no screen, no storage.
// state = { sessions: [...rows], targets: {liftId: weight}, swaps: {slotId: swapTo} }
import { PROGRAM, ALTS, ALT_SCHEME, ROT_DEFAULT } from '../data/program.js';
import { LIB } from '../data/library.js';

export const rot = () => PROGRAM.rotation || ROT_DEFAULT;
export const dayLabel = d => (PROGRAM.days[d] || {}).label || d;
export const dayDef = d => PROGRAM.days[d] || { label: d, lifts: [] };

/* ---------- dates (local time) ---------- */
const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => ymd(new Date());
export const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const shortDate = s => parseD(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export const niceDate = s => parseD(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
export function yesterdayStamp(now = new Date()) {
  const d = new Date(now); d.setDate(d.getDate() - 1); d.setHours(22, 0, 0, 0);
  return { date: ymd(d), iso: d.toISOString() };
}

/* ---------- rotation ---------- */
const when = s => s.completed_at || s.date;
export const sortedSessions = sessions => [...sessions].sort((a, b) => when(b).localeCompare(when(a)));

// What's up today: follows whatever was logged last, not the weekday.
export function todayInfo(sessions, t = today()) {
  const L = sortedSessions(sessions)[0];
  if (L && L.date === t) return { done: true, slot: L.slot ?? 0, day: L.day, session: L };
  const slot = L ? ((L.slot ?? -1) + 1) % rot().length : 0;
  return { done: false, slot, day: rot()[slot] };
}
export const nextDayAfter = slot => rot()[(slot + 1) % rot().length];

/* ---------- lifts ---------- */
export function liftById(id) {
  for (const d of Object.values(PROGRAM.days)) for (const l of d.lifts) if (l.id === id) return l;
  for (const arr of Object.values(ALTS)) for (const a of arr) if (a[0] === id) return { id, name: a[1], db: !!a[2], type: 'load', step: 5 };
  return null;
}
export function nameOf(id, sessions = []) {
  const l = liftById(id); if (l) return l.name;
  if (LIB[id] && LIB[id].n) return LIB[id].n;
  for (const s of sessions) if (s.lifts && s.lifts[id]) return s.lifts[id].name;
  return id;
}
function libScheme(id) {
  const L = LIB[id], s = L.s, o = {};
  if (L.type) o.type = L.type;
  if (s) {
    o.sets = s.sets;
    if (s.range) { o.range = s.range; o.reps = undefined; } else { o.reps = s.reps; o.range = undefined; }
    if (s.perSide) o.perSide = true;
  }
  return o;
}
// The lift actually done in a program slot, after any chosen swap.
export function effLift(base, swaps) {
  const sw = swaps[base.id];
  if (!sw) return base;
  const alt = (ALTS[base.id] || []).find(a => a[0] === sw);
  if (!alt) return base;
  const known = Object.values(PROGRAM.days).some(d => d.lifts.some(x => x.id === sw));
  const BW = new Set(['ab-wheel', 'captain-chair', 'decline-crunch', 'weighted-pushup']);
  return Object.assign({}, base, {
    id: sw, name: alt[1], db: !!alt[2], note: known ? (liftById(sw).note || '') : '', slotOf: base.id,
    type: sw.includes('pullup') ? 'assist' : BW.has(sw) ? 'bw' : 'load',
  }, LIB[sw] ? libScheme(sw) : {}, ALT_SCHEME[sw] || {});
}
export const swapOptions = base => [[base.id, base.name], ...(ALTS[base.id] || [])];

export const goalReps = l => l.reps ?? (l.range ? l.range[1] : 8);
export const schemeStr = l => `${l.sets} × ${l.reps ?? (l.range[0] + '–' + l.range[1])}${l.perSide ? ' each side' : ''}`;
export const topW = sets => sets.reduce((m, s) => Math.max(m, +s.w || 0), 0);
export function setsStr(sets) {
  sets = (sets || []).filter(s => s && s.r != null && s.r !== '');
  if (!sets.length) return '';
  const ws = [...new Set(sets.map(s => s.w))];
  if (ws.length === 1) return `${ws[0] || 'BW'} × ${sets.map(s => s.r).join(', ')}`;
  return sets.map(s => `${s.w || 'BW'}×${s.r}`).join(', ');
}
export const historyOf = (id, sessions) => sortedSessions(sessions)
  .filter(s => s.lifts && s.lifts[id] && (s.lifts[id].sets || []).length)
  .map(s => ({ date: s.date, ...s.lifts[id] }));
export const lastOf = (id, sessions) => historyOf(id, sessions)[0] || null;

export function unitOf(l, target) {
  if (l.type === 'bw') return 'reps';
  if (target == null) return 'weight';
  return l.type === 'assist' ? 'lb assist' : l.db ? 'lb each' : 'lb';
}

/* ---------- workout draft ---------- */
// Sets start prefilled with today's target, so hitting it is one tap on the check.
export function newLiftDraft(l, state) {
  const tg = state.targets[l.id], last = lastOf(l.id, state.sessions);
  const w0 = l.type === 'bw' ? 0 : tg != null ? tg : last ? topW(last.sets) : '';
  return { name: l.name, sets: Array.from({ length: l.sets }, () => ({ w: w0, r: goalReps(l), done: false })) };
}

/* ---------- progression ---------- */
// Every set hits target reps at or above target weight: +5 lb next time. Any miss: same target.
// Assisted lifts drop 5 lb of assist instead. Bodyweight lifts have no weight target.
export function scoreWorkout(draft, state) {
  const D = dayDef(draft.day), lifts = {}, newTargets = {};
  for (const base of D.lifts) {
    const l = effLift(base, state.swaps), L = draft.lifts[l.id];
    if (!L) continue;
    const sets = L.sets.filter(s => s.done && s.r !== '' && s.r != null).map(s => ({ w: +s.w || 0, r: +s.r }));
    if (!sets.length) continue;
    const goal = goalReps(l), tg = state.targets[l.id], step = l.step || 5;
    let hit = sets.length >= l.sets && sets.every(s => s.r >= goal);
    let next = tg;
    if (l.type === 'bw') next = undefined;
    else if (l.type === 'assist') { const ref = tg ?? Math.min(...sets.map(s => s.w)); hit = hit && sets.every(s => s.w <= ref); next = hit ? Math.max(0, ref - step) : ref; }
    else { const ref = tg ?? topW(sets); hit = hit && sets.every(s => s.w >= ref); next = hit ? ref + step : ref; }
    lifts[l.id] = { name: l.name, sets, target: tg ?? null, hit, next: next ?? null };
    if (next != null) newTargets[l.id] = next;
  }
  return { lifts, newTargets };
}

/* ---------- library ---------- */
// Every lift in the program and its swap options, grouped by the day it belongs to.
export function libraryGroups(sessions) {
  const ids = new Map();
  for (const [dk, d] of Object.entries(PROGRAM.days)) for (const l of d.lifts) {
    if (!ids.has(l.id)) ids.set(l.id, dk);
    for (const a of ALTS[l.id] || []) if (!ids.has(a[0])) ids.set(a[0], dk);
  }
  for (const s of sessions) for (const id of Object.keys(s.lifts || {})) if (!ids.has(id)) ids.set(id, s.day);
  const groups = {};
  for (const [id, dk] of ids) (groups[dk] ||= []).push(id);
  return Object.keys(PROGRAM.days).filter(k => groups[k]).map(k => ({ day: k, ids: groups[k] }))
    .concat(groups.log ? [{ day: 'log', ids: groups.log }] : []);
}
