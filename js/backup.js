// Import (from the old hub's export, or from this app's own export) and Export.
// Both use the old hub's shape, so a backup from either app restores into this one.
import * as store from './store.js';

// Turn a backup file into rows for each table. Pure function: easy to check.
export function toRows(data) {
  if (!data || typeof data !== 'object') throw new Error("This file isn't an Ascension backup.");
  const rows = { sessions: [], targets: [], swaps: [], mobility: [], weights: [], app_state: [] };
  const skipped = [];

  for (const [id, s] of Object.entries(data.sessions || {})) {
    if (!s || !s.date) { skipped.push('session ' + id); continue; }
    rows.sessions.push({
      id, date: s.date, day: s.day || 'log', day_label: s.dayLabel ?? null, slot: s.slot ?? null,
      note: s.note ?? null, source: s.source ?? null, lifts: s.lifts || {},
      completed_at: s.completedAt || s.date + 'T12:00:00.000Z',
    });
  }
  const st = data.state || {};
  for (const [lift_id, weight] of Object.entries(st.targets || {})) {
    if (weight == null || isNaN(+weight)) { skipped.push('target ' + lift_id); continue; }
    rows.targets.push({ lift_id, weight: +weight });
  }
  for (const [slot_id, swap_to] of Object.entries(st.swaps || {})) if (swap_to) rows.swaps.push({ slot_id, swap_to });
  for (const [date, w] of Object.entries(data.weights || {})) {
    if (!w || isNaN(+w.lb)) { skipped.push('weight ' + date); continue; }
    rows.weights.push({ date, lb: +w.lb, logged_at: w.at || date + 'T12:00:00.000Z' });
  }
  for (const [date, m] of Object.entries(data.mob || {})) {
    rows.mobility.push({ date, routine: (m && m.routine) || 'rest', done_at: (m && m.at) || date + 'T22:00:00.000Z' });
  }
  if (st.draft) rows.app_state.push({ key: 'draft', value: st.draft });
  for (const [key, value] of Object.entries(data.app_state || {})) rows.app_state.push({ key, value });

  // Anything this app doesn't use yet (check-ins, program copy, older Food/Grocery rows...) is kept
  // untouched in app_state so nothing in the file is ever dropped.
  const known = new Set(['sessions', 'state', 'weights', 'mob', 'app_state', 'exportedAt', 'version', 'app']);
  for (const [k, v] of Object.entries(data)) if (!known.has(k)) rows.app_state.push({ key: 'legacy_' + k, value: v });
  for (const [k, v] of Object.entries(st)) if (!['targets', 'swaps', 'draft'].includes(k)) rows.app_state.push({ key: 'legacy_state_' + k, value: v });

  return { rows, skipped };
}

export function importRows(rows) {
  for (const [table, list] of Object.entries(rows)) if (list.length) store.putMany(table, list);
}

// Same shape as the old hub's export, plus this app's extra state.
export function exportData() {
  const out = { app: 'ascension-hub-pwa', version: 2, exportedAt: new Date().toISOString(),
    sessions: {}, state: { targets: {}, swaps: {} }, weights: {}, mob: {}, app_state: {} };
  for (const s of store.all('sessions')) out.sessions[s.id] = {
    date: s.date, day: s.day, dayLabel: s.day_label, slot: s.slot, note: s.note ?? undefined,
    source: s.source, lifts: s.lifts, completedAt: s.completed_at };
  for (const t of store.all('targets')) out.state.targets[t.lift_id] = +t.weight;
  for (const s of store.all('swaps')) out.state.swaps[s.slot_id] = s.swap_to;
  for (const w of store.all('weights')) out.weights[w.date] = { lb: +w.lb, at: w.logged_at };
  for (const m of store.all('mobility')) out.mob[m.date] = { routine: m.routine, at: m.done_at };
  for (const a of store.all('app_state')) out.app_state[a.key] = a.value;
  return out;
}

export function downloadExport() {
  const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ascension-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
