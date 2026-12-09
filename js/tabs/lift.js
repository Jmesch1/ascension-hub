// Lift tab: today's workout log, exercise library, progress.
import * as store from '../store.js';
import * as L from '../logic/lift.js';
import { PROGRAM } from '../data/program.js';
import { LIB, WIDE, clipOf, stillOf } from '../data/library.js';
import { toast } from '../ui/toast.js';
import { openSheet, closeSheet } from '../ui/sheet.js';
import { startRest, stopRest } from '../ui/resttimer.js';
import { lineChart } from '../ui/chart.js';
import { hydrate } from '../media.js';
import * as M from '../logic/mobility.js';
import { startTimer } from '../ui/timer.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
const CHECK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';

let view = 'log', pickDay = null, root = null;
const active = {};       // liftId -> index of the set being edited
const openClips = new Set();

/* ---------- state ---------- */
function state() {
  const targets = {}, swaps = {};
  for (const t of store.all('targets')) targets[t.lift_id] = +t.weight;
  for (const s of store.all('swaps')) swaps[s.slot_id] = s.swap_to;
  return { sessions: store.all('sessions'), targets, swaps };
}
const getDraft = () => store.get('app_state', 'draft')?.value || null;
let draftMem = null;
function draftFor(day, slot) {
  const t = L.today(), saved = getDraft();
  if (draftMem && draftMem.date === t && draftMem.day === day) return draftMem;
  draftMem = saved && saved.date === t && saved.day === day ? structuredClone(saved) : { date: t, day, slot, lifts: {} };
  return draftMem;
}
const saveDraft = () => store.put('app_state', { key: 'draft', value: draftMem }, { silent: true });

function currentDay(st) {
  const ti = L.todayInfo(st.sessions);
  const saved = getDraft();
  if (!pickDay && saved && saved.date === L.today() && saved.day !== ti.day && Object.values(saved.lifts || {}).some(x => x.sets.some(s => s.done))) pickDay = saved.day;
  const day = pickDay || ti.day;
  const slot = pickDay && L.rot().indexOf(day) >= 0 ? L.rot().indexOf(day) : ti.slot;
  return { ti, day, slot };
}

/* ---------- render ---------- */
export function renderLift(v) {
  root = v;
  const tabs = [['log', 'Log'], ['lib', 'Exercises'], ['fin', 'Finishers'], ['prog', 'Progress']];
  v.innerHTML = `<nav class="seg" aria-label="Lift views">${tabs.map(([id, l]) =>
    `<button type="button" data-lv="${id}" aria-pressed="${view === id}">${l}</button>`).join('')}</nav><div id="lv" class="view"></div>`;
  const lv = v.querySelector('#lv');
  if (loading()) { lv.innerHTML = skeleton(); return; }
  if (view === 'lib') renderLib(lv); else if (view === 'fin') renderFin(lv); else if (view === 'prog') renderProg(lv); else renderLog(lv);
  hydrate(lv); watchVideos(lv);
}
const loading = () => !store.all('sessions').length && store.syncStatus().state !== 'local' && !store.syncStatus().lastSync;
const skeleton = () => `<div class="card" aria-busy="true" aria-label="Loading"><div class="skel line" style="width:40%"></div><div class="skel title"></div></div>
  ${'<div class="card"><div class="skel line" style="width:60%"></div><div class="skel block"></div></div>'.repeat(2)}`;
const rerender = () => root && renderLift(root);

/* ---------- LOG ---------- */
function renderLog(v) {
  const st = state(), { ti, day, slot } = currentDay(st);
  if (ti.done && !pickDay) return renderDone(v, st, ti);
  const D = L.dayDef(day);
  const head = `<div class="card">
      <div class="between"><span class="label">${D.themed ? 'Themed day · in place of ' + esc(L.dayLabel(L.rot()[slot])) : 'Day ' + (slot + 1) + ' of ' + L.rot().length}</span>
      <button class="btn quiet" type="button" data-act="day">Change day</button></div>
      <h2 class="display-xl">${esc(D.label)}</h2>${D.note ? `<p class="small muted">${esc(D.note)}</p>` : ''}</div>`;
  const warm = ['push', 'upper', 'shoulders'].includes(day) ? `<div class="card note"><span class="label">Warm-up first · about 5 min</span>
      <p class="small">Serratus work, one set each: wall push-up plus, shoulder taps, side serratus push, external rotation, Y raises, T raises.</p></div>` : '';
  if (day === 'rest') {
    v.innerHTML = head + `<div class="card"><p>Rest day. Tonight's mobility includes neck training.</p>
      <button class="btn primary block" type="button" data-act="rest">Mark rest day done</button></div>`;
    return;
  }
  const dr = draftFor(day, slot);
  let made = false;
  const lifts = D.lifts.map(base => {
    const l = L.effLift(base, st.swaps);
    if (!dr.lifts[l.id]) { dr.lifts[l.id] = L.newLiftDraft(l, st); made = true; }
    return liftCard(l, base, dr, st);
  }).join('');
  if (made && getDraft()?.date === dr.date && getDraft()?.day === dr.day) saveDraft();
  v.innerHTML = head + warm + lifts + `
    <div class="stack"><button class="btn primary block" type="button" data-act="finish">Finish ${esc(D.label)}</button>
    <p class="msg" id="fmsg" role="status"></p>
    <p class="small muted">${esc(PROGRAM.progression)}</p></div>`;
}

function liftCard(l, base, dr, st) {
  const tg = st.targets[l.id], last = L.lastOf(l.id, st.sessions), lastTop = last ? L.topW(last.sets) : null;
  const up = l.type === 'load' && tg != null && lastTop != null && tg > lastTop;
  const big = l.type === 'bw' ? L.goalReps(l) : tg != null ? tg : '—';
  const alts = L.swapOptions(base).length > 1;
  return `<section class="card lift" data-lift="${l.id}" data-done="${allDone(dr.lifts[l.id])}" aria-labelledby="h-${l.id}">
    <div class="lift-head">
      <div><h3 class="h3" id="h-${l.id}">${esc(l.name)}</h3><span class="small muted">${L.schemeStr(l)}</span></div>
      <div class="tags">${allDone(dr.lifts[l.id]) ? '<span class="tag done">Done</span>' : ''}${up ? `<span class="tag up">↑ ${r1(tg - lastTop)} lb</span>` : ''}${l.optional ? '<span class="tag neutral">Optional</span>' : ''}${l.slotOf ? '<span class="tag neutral">Swapped in</span>' : ''}</div>
    </div>
    <div class="tvl">
      <div><span class="label">Today</span><div><span class="big-target num">${big}</span> <span class="small muted">${L.unitOf(l, tg)}</span></div></div>
      <div><span class="label">Last${last ? ' · ' + L.shortDate(last.date) : ''}</span><div class="tvl-last num">${last ? esc(L.setsStr(last.sets)) : 'Not logged yet'}</div></div>
    </div>
    ${l.note ? `<p class="small muted">${esc(l.note)}</p>` : ''}
    <div class="sets" data-sets="${l.id}">${setsHtml(l, dr.lifts[l.id])}</div>
    ${LIB[l.id] ? clipBlock(l.id) : ''}
    <div class="lift-actions">
      <button class="btn quiet" type="button" data-add="${l.id}">Add a set</button>
      ${LIB[l.id] ? `<button class="btn quiet" type="button" data-clip="${l.id}" aria-expanded="${openClips.has(l.id)}">${openClips.has(l.id) ? 'Hide form' : 'Form'}</button>` : ''}
      ${alts ? `<button class="btn quiet" type="button" data-swap="${base.id}" data-cur="${l.id}">Swap</button>` : ''}
    </div>
  </section>`;
}
const allDone = d => !!d && d.sets.length > 0 && d.sets.every(s => s.done);
const activeIndex = (id, d) => active[id] ?? d.sets.findIndex(s => !s.done);

function setsHtml(l, d) {
  const a = activeIndex(l.id, d), wUnit = l.type === 'assist' ? 'assist' : l.type === 'bw' ? '+lb' : 'lb';
  return d.sets.map((s, i) => {
    const tick = `<button class="tick" type="button" data-tick="${l.id}|${i}" aria-pressed="${!!s.done}" aria-label="Set ${i + 1} ${s.done ? 'done. Tap to undo' : 'done'}">${s.done ? CHECK : `<span class="num">${i + 1}</span>`}</button>`;
    if (i !== a) return `<div class="set ${s.done ? 'is-done' : ''}">
        <button class="set-val" type="button" data-edit="${l.id}|${i}" aria-label="Set ${i + 1}: ${s.w === '' ? 'no weight' : s.w + ' ' + wUnit}, ${s.r} reps. Edit">
          <span class="label">Set ${i + 1}</span><span class="num set-nums">${s.w === '' ? '—' : s.w}<small> ${wUnit}</small> × ${s.r}</span></button>${tick}</div>`;
    return `<div class="set set-active ${s.done ? 'is-done' : ''}">
        <span class="label set-title">Set ${i + 1}</span>
        <div class="stepper"><span class="label">${wUnit}</span>
          <button class="btn quiet" type="button" data-step="${l.id}|${i}|w|-5" aria-label="5 less">−5</button>
          <input class="input num" data-k="${l.id}|${i}|w" type="text" inputmode="decimal" value="${s.w}" aria-label="Set ${i + 1} weight, ${wUnit}">
          <button class="btn quiet" type="button" data-step="${l.id}|${i}|w|5" aria-label="5 more">+5</button></div>
        <div class="stepper"><span class="label">reps</span>
          <button class="btn quiet" type="button" data-step="${l.id}|${i}|r|-1" aria-label="1 less rep">−1</button>
          <input class="input num" data-k="${l.id}|${i}|r" type="text" inputmode="numeric" value="${s.r}" aria-label="Set ${i + 1} reps">
          <button class="btn quiet" type="button" data-step="${l.id}|${i}|r|1" aria-label="1 more rep">+1</button></div>
        ${tick.replace('class="tick"', 'class="tick tick-big"')}</div>`;
  }).join('');
}

function clipBlock(id) {
  const Lb = LIB[id];
  return `<div class="clip ${WIDE.has(id) ? 'wide' : ''}" data-clipbox="${id}" ${openClips.has(id) ? '' : 'hidden'}>
    <video class="clip-video" ${openClips.has(id) ? `data-src="${clipOf(id)}" data-poster="${stillOf(id)}"` : ''} muted loop playsinline preload="none" aria-label="Form clip for ${esc(nameOf(id))}. Tap for sound"></video>
    <p class="clip-missing-msg small muted">The clip isn't available right now. It loads when you're signed in and online.</p>
    <ul class="cues small">${Lb.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <span class="small muted">From: ${esc(Lb.src)} · tap the clip for sound</span></div>`;
}
const nameOf = id => L.nameOf(id, store.all('sessions'));

function updateSets(id) {
  const st = state(), base = PROGRAM.days[draftMem.day].lifts.find(b => L.effLift(b, st.swaps).id === id);
  const l = L.effLift(base, st.swaps), d = draftMem.lifts[id];
  const card = root.querySelector(`[data-lift="${id}"]`);
  card.querySelector(`[data-sets="${id}"]`).innerHTML = setsHtml(l, d);
  card.dataset.done = allDone(d);
  const tags = card.querySelector('.tags'), doneTag = tags.querySelector('.tag.done');
  if (allDone(d) && !doneTag) tags.insertAdjacentHTML('afterbegin', '<span class="tag done">Done</span>');
  if (!allDone(d) && doneTag) doneTag.remove();
}

function renderDone(v, st, ti) {
  const s = ti.session, entries = Object.entries(s.lifts || {});
  v.innerHTML = `<div class="card">
      <div class="between"><span class="label">Logged ${L.shortDate(s.date)}</span><span class="tag done">Done</span></div>
      <h2 class="display-xl">${esc(s.day_label || L.dayLabel(s.day))}</h2>
      ${entries.length ? `<div class="kv">${entries.map(([id, l]) => `<div><span>${esc(l.name)}</span><span class="num">${esc(L.setsStr(l.sets))} ${l.hit ? '<span class="tag up">↑ next time</span>' : ''}</span></div>`).join('')}</div>` : '<p>Rest day logged.</p>'}
      <p class="small">Next up: <b>${esc(L.dayLabel(L.nextDayAfter(ti.slot)))}</b></p></div>
    <div class="card"><span class="label">Need to change something?</span>
      <button class="btn quiet block" type="button" data-act="day">Log a different day today</button>
      <button class="btn quiet block" type="button" data-act="yest" data-id="${esc(s.id)}">This was yesterday's</button>
      <button class="btn quiet block" type="button" data-act="undo" data-id="${esc(s.id)}">Remove this log</button></div>`;
}

/* ---------- actions ---------- */
function finish() {
  const st = state(), dr = draftMem, msg = root.querySelector('#fmsg');
  const { lifts, newTargets } = L.scoreWorkout(dr, st);
  if (!Object.keys(lifts).length) { msg.className = 'msg err'; msg.textContent = 'Check off at least one set first. Tap the number box on the right of a set.'; return; }
  const D = L.dayDef(dr.day), now = new Date(), id = `${dr.date}_${dr.day}_${now.getTime()}`;
  const prevT = Object.fromEntries(Object.keys(newTargets).map(k => [k, st.targets[k]]));
  const savedDraft = structuredClone(dr), savedPick = pickDay;
  store.put('sessions', { id, date: dr.date, day: dr.day, day_label: D.label, slot: dr.slot, lifts, completed_at: now.toISOString(), source: 'pwa', note: null });
  for (const [k, w] of Object.entries(newTargets)) if (w !== st.targets[k]) store.put('targets', { lift_id: k, weight: w });
  store.remove('app_state', 'draft');
  draftMem = null; pickDay = null; stopRest();
  for (const k of Object.keys(active)) delete active[k];
  const ups = Object.values(lifts).filter(x => x.hit).length;
  window.scrollTo(0, 0); rerender();
  toast(`Saved. ${ups} lift${ups === 1 ? '' : 's'} going up next time.`, { undo: () => {
    store.remove('sessions', id);
    for (const [k, w] of Object.entries(prevT)) w == null ? store.remove('targets', k) : store.put('targets', { lift_id: k, weight: w });
    store.put('app_state', { key: 'draft', value: savedDraft }); draftMem = null; pickDay = savedPick; rerender();
  } });
}

export function finishRest(after = rerender) {
  const st = state(), { ti, slot } = currentDay(st), now = new Date(), t = L.today();
  const id = `${t}_rest_${now.getTime()}`;
  store.put('sessions', { id, date: t, day: 'rest', day_label: 'Rest', slot, lifts: {}, completed_at: now.toISOString(), source: 'pwa', note: null });
  pickDay = null; after();
  toast('Rest day logged.', { undo: () => { store.remove('sessions', id); after(); } });
}

function logRestYesterday() {
  const st = state(), y = L.yesterdayStamp();
  const prior = L.sortedSessions(st.sessions).filter(s => (s.completed_at || s.date) < y.iso)[0];
  let slot = prior ? ((prior.slot ?? -1) + 1) % L.rot().length : 3;
  if (L.rot()[slot] !== 'rest') slot = L.rot().indexOf('rest');
  const id = `${y.date}_rest_${Date.now()}`;
  store.put('sessions', { id, date: y.date, day: 'rest', day_label: 'Rest', slot, lifts: {}, completed_at: y.iso, source: 'pwa', note: null });
  closeSheet(); pickDay = null; draftMem = null; rerender();
  toast(`Rest logged for ${L.shortDate(y.date)}. Today is ${L.dayLabel(L.todayInfo(state().sessions).day)}.`, { undo: () => { store.remove('sessions', id); rerender(); } });
}

function moveToYesterday(id) {
  const s = store.get('sessions', id); if (!s) return;
  const y = L.yesterdayStamp(), before = { ...s };
  store.put('sessions', { ...s, date: y.date, completed_at: y.iso });
  rerender();
  toast(`Moved to ${L.shortDate(y.date)}. Today is ${L.dayLabel(L.todayInfo(state().sessions).day)}.`, { undo: () => { store.put('sessions', before); rerender(); } });
}

function removeLog(id) {
  const s = store.get('sessions', id); if (!s) return;
  const st = state(), prevT = {};
  for (const [k, l] of Object.entries(s.lifts || {})) if (l.target != null) { prevT[k] = st.targets[k]; store.put('targets', { lift_id: k, weight: l.target }); }
  store.remove('sessions', id);
  rerender();
  toast('Log removed. Targets are back to what they were.', { undo: () => {
    store.restore('sessions', s);
    for (const [k, w] of Object.entries(prevT)) w == null ? store.remove('targets', k) : store.put('targets', { lift_id: k, weight: w });
    rerender();
  } });
}

function daySheet() {
  const st = state(), ti = L.todayInfo(st.sessions), keys = [...new Set(L.rot())];
  const themed = Object.keys(PROGRAM.days).filter(k => PROGRAM.days[k].themed);
  openSheet('Which day is it?', body => {
    body.innerHTML = `<p class="small muted">Pick what you're doing today. The rotation carries on from whatever you log.</p>
      <div class="pick">${keys.map(k => `<button class="pick-row" type="button" data-pick="${k}"><span class="h3">${esc(L.dayLabel(k))}</span><span class="small muted">${!ti.done && k === ti.day ? 'Up next' : ''}</span></button>`).join('')}</div>
      <span class="label">Themed days · take today's spot</span>
      <div class="pick">${themed.map(k => `<button class="pick-row" type="button" data-pick="${k}"><span class="h3">${esc(L.dayLabel(k))}</span><span class="small muted">${PROGRAM.days[k].lifts.length} lifts</span></button>`).join('')}</div>
      <span class="label">Forgot to log yesterday?</span>
      <button class="btn quiet block" type="button" id="yrest">Log yesterday as a rest day</button>`;
    body.onclick = e => {
      const b = e.target.closest('[data-pick]');
      if (b) {
        const k = b.dataset.pick, prevPick = pickDay, prevDraft = draftMem && structuredClone(draftMem);
        const hadWork = prevDraft && Object.values(prevDraft.lifts).some(x => x.sets.some(s => s.done));
        pickDay = (k === ti.day && !ti.done) ? null : k;
        if (prevDraft && prevDraft.day !== k) { draftMem = null; if (hadWork) store.remove('app_state', 'draft'); }
        view = 'log'; closeSheet(); window.scrollTo(0, 0); rerender();
        if (hadWork && prevDraft.day !== k) toast(`Switched to ${L.dayLabel(k)}. Your ${L.dayLabel(prevDraft.day)} sets were set aside.`, { undo: () => {
          pickDay = prevPick; store.put('app_state', { key: 'draft', value: prevDraft }); draftMem = null; rerender(); } });
      }
      if (e.target.closest('#yrest')) logRestYesterday();
    };
  });
}

function swapSheet(baseId, curId) {
  const st = state();
  const base = Object.values(PROGRAM.days).flatMap(d => d.lifts).find(b => b.id === baseId);
  openSheet('Swap ' + base.name, body => {
    body.innerHTML = `<p class="small muted">Your pick sticks until you change it.</p>
      <div class="pick">${L.swapOptions(base).map(([id, name]) => `<button class="pick-row" type="button" data-to="${id}" aria-pressed="${id === curId}">
        <span class="h3">${esc(name)}${id === base.id ? ' <span class="small muted">(program)</span>' : ''}</span>
        <span class="small muted num">${id === curId ? 'Current' : st.targets[id] != null ? 'next ' + st.targets[id] : ''}</span></button>`).join('')}</div>`;
    body.onclick = e => {
      const b = e.target.closest('[data-to]'); if (!b) return;
      const to = b.dataset.to; if (to === curId) return closeSheet();
      const prev = st.swaps[baseId], prevDraft = draftMem?.lifts[curId];
      to === baseId ? store.remove('swaps', baseId) : store.put('swaps', { slot_id: baseId, swap_to: to });
      if (draftMem) { delete draftMem.lifts[curId]; saveDraft(); }
      delete active[curId];
      closeSheet(); rerender();
      toast(`Swapped to ${L.swapOptions(base).find(a => a[0] === to)[1]}.`, { undo: () => {
        prev ? store.put('swaps', { slot_id: baseId, swap_to: prev }) : store.remove('swaps', baseId);
        if (draftMem && prevDraft) { draftMem.lifts[curId] = prevDraft; saveDraft(); }
        rerender(); } });
    };
  });
}

/* ---------- exercise library ---------- */
function renderLib(v) {
  const st = state(), inRot = new Set(Object.values(st.swaps));
  v.innerHTML = `<p class="small muted">Main lifts stay fixed. Swap accessories on the Log screen and the pick sticks. Tap any exercise for its form clip, history and target.</p>
    ${L.libraryGroups(st.sessions).map(g => `<section class="card"><h2 class="label">${esc(g.day === 'log' ? 'Before the program' : L.dayLabel(g.day))}</h2>
      <div class="list">${g.ids.map(id => {
        const last = L.lastOf(id, st.sessions), main = PROGRAM.days[g.day]?.lifts.some(l => l.id === id);
        return `<button class="list-row" type="button" data-ex="${id}"><span><span class="h3">${esc(nameOf(id))}</span>
          <span class="tags">${main ? '' : '<span class="tag neutral">Swap option</span>'}${inRot.has(id) ? '<span class="tag neutral">In use</span>' : ''}</span></span>
          <span class="small muted num">${st.targets[id] != null ? 'Next ' + st.targets[id] + '<br>' : ''}${last ? 'Last ' + esc(L.setsStr(last.sets)) : 'Not logged'}</span></button>`;
      }).join('')}</div></section>`).join('')}`;
}

function exSheet(id) {
  const st = state(), h = L.historyOf(id, st.sessions), Lb = LIB[id];
  const pts = h.slice().reverse().map(x => ({ x: x.date, y: L.topW(x.sets) })).filter(p => p.y > 0);
  openSheet(nameOf(id), body => {
    body.innerHTML = `${Lb ? `<div class="clip ${WIDE.has(id) ? 'wide' : ''}"><video class="clip-video" data-src="${clipOf(id)}" data-poster="${stillOf(id)}" muted loop playsinline autoplay aria-label="Form clip. Tap for sound"></video>
        <p class="clip-missing-msg small muted">The clip isn't available right now. It loads when you're signed in and online.</p>
        <ul class="cues small">${Lb.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul><span class="small muted">From: ${esc(Lb.src)}</span></div>` : ''}
      <div class="card flat"><span class="label">Next target</span>
        <div class="stepper"><span class="label">lb</span>
          <button class="btn quiet" type="button" data-tstep="-5" aria-label="5 less">−5</button>
          <input class="input num" id="tgt" type="text" inputmode="decimal" value="${st.targets[id] ?? ''}" placeholder="None" aria-label="Next target weight">
          <button class="btn quiet" type="button" data-tstep="5" aria-label="5 more">+5</button></div>
        <button class="btn block" type="button" id="tsave">Save target</button><p class="msg" id="tmsg" role="status"></p></div>
      ${pts.length > 1 ? `<div><span class="label">Top set over time</span>${lineChart(pts, { label: 'Top set' })}</div>` : ''}
      <div><span class="label">History</span>${h.length ? `<div class="kv">${h.map(x => `<div><span>${L.shortDate(x.date)}</span><span class="num">${esc(L.setsStr(x.sets))} ${x.hit ? '<span class="tag done">Hit</span>' : ''}</span></div>`).join('')}</div>`
        : '<p class="small muted">Not logged yet. It shows up here after you log it.</p>'}</div>`;
    hydrate(body); watchVideos(body);
    const inp = body.querySelector('#tgt');
    body.querySelectorAll('[data-tstep]').forEach(b => b.onclick = () => { inp.value = Math.max(0, (+inp.value || 0) + +b.dataset.tstep); });
    body.querySelector('#tsave').onclick = () => {
      const n = inp.value.trim() === '' ? null : +inp.value, m = body.querySelector('#tmsg');
      if (n != null && (isNaN(n) || n < 0 || n > 2000)) { m.className = 'msg err'; m.textContent = 'Enter a weight in lb, like 135.'; return; }
      const prev = st.targets[id];
      n == null ? store.remove('targets', id) : store.put('targets', { lift_id: id, weight: n });
      closeSheet(); rerender();
      toast(n == null ? 'Target cleared.' : `Next target set to ${n}.`, { undo: () => { prev == null ? store.remove('targets', id) : store.put('targets', { lift_id: id, weight: prev }); rerender(); } });
    };
  });
}

/* ---------- finishers: timed circuits from your saved videos, run on the timer ---------- */
function renderFin(v) {
  v.innerHTML = `<p class="small muted">Bodyweight and core circuits. Add one to the end of a lift day, or do one on a rest day.</p>
    ${M.FIN.map(f => { const r = M.finRoutine(f), tot = r.items.reduce((a, b) => a + b.min, 0);
      return `<section class="card"><span class="label">${f.items.length} moves${f.rounds > 1 ? ' · ' + f.rounds + ' rounds' : ''} · ${M.fmtMin(tot)}</span>
        <h2 class="h2">${esc(f.label)}</h2><p class="small muted">${esc(f.note)}</p>
        <ol class="cues small">${f.items.map(([k, min]) => `<li>${esc(M.MOVES[k].name)} <span class="muted num">${M.fmtMin(min)}</span></li>`).join('')}</ol>
        <button class="btn block" type="button" data-fin="${f.id}">Start ${esc(f.label)}</button></section>`; }).join('')}`;
}

/* ---------- progress ---------- */
function renderProg(v) {
  const st = state();
  const bh = L.historyOf('bench', st.sessions).slice().reverse().map(x => ({ x: x.date, y: L.topW(x.sets) }));
  const big = ['bench', 'squat', 'hack-squat', 'paused-bench', 'bb-row', 'rdl'];
  const recent = L.sortedSessions(st.sessions).slice(0, 12);
  v.innerHTML = `<section class="card"><div class="between"><h2 class="label">Bench top set</h2><span class="small">Goal 5×5 at <b>155</b> by Feb 14</span></div>
      ${bh.length ? lineChart(bh, { goal: 155, goalDate: '2027-02-14', startDate: '2026-11-05', label: 'Bench top set' }) : '<p class="small muted">No bench sessions yet. Log a Push day to start the line.</p>'}</section>
    <section class="card"><h2 class="label">Main lifts</h2><div class="kv">${big.map(id => { const l = L.lastOf(id, st.sessions);
      return `<div><span>${esc(nameOf(id))}</span><span class="num">${l ? esc(L.setsStr(l.sets)) + ' · ' : ''}next <b>${st.targets[id] ?? '—'}</b></span></div>`; }).join('')}</div></section>
    <section class="card"><h2 class="label">Recent sessions</h2>${recent.length ? `<div class="kv">${recent.map(s => { const ls = Object.values(s.lifts || {});
      return `<div><span>${L.shortDate(s.date)} · ${esc(s.day_label || L.dayLabel(s.day))}</span><span class="muted">${ls.length ? ls.filter(l => l.hit).length + ' of ' + ls.length + ' hit' : 'Rest'}</span></div>`; }).join('')}</div>`
      : '<p class="small muted">No sessions yet. Start today\'s workout on the Log screen.</p>'}</section>`;
}

/* ---------- videos: play only on screen, tap for sound ---------- */
let io = null;
function watchVideos(scope) {
  if (!('IntersectionObserver' in window)) return;
  io = io || new IntersectionObserver(es => es.forEach(e => {
    const x = e.target;
    if (e.isIntersecting && !matchMedia('(prefers-reduced-motion: reduce)').matches) x.play().catch(() => {}); else x.pause();
  }), { threshold: .4 });
  scope.querySelectorAll('video.clip-video').forEach(x => io.observe(x));
}

/* ---------- events (one listener for the whole tab) ---------- */
document.addEventListener('click', e => {
  if (!root || !root.isConnected) return;
  const vd = e.target.closest('video.clip-video');
  if (vd) { vd.muted = !vd.muted; vd.play().catch(() => {}); return; }
  if (!root.contains(e.target)) return; // sheets handle their own taps
  const t = e.target;
  const lv = t.closest('[data-lv]'); if (lv) { view = lv.dataset.lv; rerender(); return; }
  const ex = t.closest('[data-ex]'); if (ex) return exSheet(ex.dataset.ex);
  const fin = t.closest('[data-fin]');
  if (fin) { const f = M.FIN.find(x => x.id === fin.dataset.fin); return startTimer(M.expand(M.finRoutine(f)), () => toast(f.label + ' done.')); }
  const act = t.closest('[data-act]');
  if (act) {
    const a = act.dataset.act;
    if (a === 'day') return daySheet();
    if (a === 'finish') return finish();
    if (a === 'rest') return finishRest();
    if (a === 'yest') return moveToYesterday(act.dataset.id);
    if (a === 'undo') return removeLog(act.dataset.id);
  }
  const tk = t.closest('[data-tick]');
  if (tk) {
    const [id, i] = tk.dataset.tick.split('|'), d = draftMem.lifts[id], s = d.sets[+i];
    s.done = !s.done;
    delete active[id];                                   // focus moves to the next open set
    saveDraft(); updateSets(id);
    if (s.done) startRest();
    return;
  }
  const ed = t.closest('[data-edit]');
  if (ed) { const [id, i] = ed.dataset.edit.split('|'); active[id] = +i; updateSets(id); root.querySelector(`[data-k="${id}|${i}|w"]`)?.focus({ preventScroll: true }); return; }
  const stp = t.closest('[data-step]');
  if (stp) {
    const [id, i, f, d] = stp.dataset.step.split('|'), s = draftMem.lifts[id].sets[+i];
    s[f] = Math.max(0, r1((+s[f] || 0) + +d));
    root.querySelector(`[data-k="${id}|${i}|${f}"]`).value = s[f];
    saveDraft(); return;
  }
  const add = t.closest('[data-add]');
  if (add) {
    const id = add.dataset.add, d = draftMem.lifts[id], last = d.sets[d.sets.length - 1] || { w: '', r: '' };
    d.sets.push({ w: last.w, r: last.r, done: false }); active[id] = d.sets.length - 1;
    saveDraft(); updateSets(id); return;
  }
  const clip = t.closest('[data-clip]');
  if (clip) {
    const id = clip.dataset.clip, box = root.querySelector(`[data-clipbox="${id}"]`), vid = box.querySelector('video');
    const open = box.hidden;
    box.hidden = !open; open ? openClips.add(id) : openClips.delete(id);
    clip.textContent = open ? 'Hide form' : 'Form'; clip.setAttribute('aria-expanded', open);
    if (open) { vid.dataset.src = clipOf(id); vid.dataset.poster = stillOf(id); vid.removeAttribute('data-ready'); hydrate(box).then(() => { watchVideos(box); vid.play().catch(() => {}); }); }
    else vid.pause();
    return;
  }
  const sw = t.closest('[data-swap]'); if (sw) return swapSheet(sw.dataset.swap, sw.dataset.cur);
});

document.addEventListener('input', e => {
  const i = e.target.closest && e.target.closest('[data-k]');
  if (!i || !root || !root.contains(i) || !draftMem) return;
  const [id, n, f] = i.dataset.k.split('|'), v = i.value.replace(',', '.').trim();
  draftMem.lifts[id].sets[+n][f] = v === '' || isNaN(+v) ? '' : +v;
  saveDraft();
});
// select the number on focus, so typing replaces it
document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('[data-k], #tgt')) setTimeout(() => e.target.select(), 0); });
