// Round-trip test: old export -> rows -> local store -> export -> rows again. Nothing may be lost.
// Usage: node tools/test-import.mjs <path to ascension_data.json>
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };

const store = await import('../js/store.js');
const { toRows, importRows, exportData } = await import('../js/backup.js');

const file = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { rows, skipped } = toRows(file);
assert.equal(skipped.length, 0, 'skipped: ' + skipped.join(', '));
importRows(rows);

const c = store.localCounts();
console.log('imported:', c);
assert.equal(c.sessions, Object.keys(file.sessions).length);
assert.equal(c.targets, Object.keys(file.state.targets).length);
assert.equal(c.swaps, Object.keys(file.state.swaps).length);
assert.equal(c.weights, Object.keys(file.weights).length);

// every session's lifts survive exactly
for (const [id, s] of Object.entries(file.sessions)) {
  const r = store.get('sessions', id);
  assert.deepEqual(r.lifts, s.lifts, 'lifts differ for ' + id);
  assert.equal(r.date, s.date); assert.equal(r.slot ?? undefined, s.slot ?? undefined); assert.equal(r.completed_at, s.completedAt);
}

// export, then compare with the original file
const ex = exportData();
assert.deepEqual(ex.state.targets, file.state.targets);
assert.deepEqual(ex.state.swaps, file.state.swaps);
assert.deepEqual(ex.weights, file.weights);
for (const [id, s] of Object.entries(file.sessions)) {
  const e = ex.sessions[id];
  for (const k of ['date', 'day', 'dayLabel', 'source', 'completedAt', 'note']) assert.equal(e[k] ?? undefined, s[k] ?? undefined, `${id}.${k}`);
  assert.equal(e.slot ?? undefined, s.slot ?? undefined, id + '.slot');
  assert.deepEqual(e.lifts, s.lifts);
}
assert.deepEqual(ex.app_state.legacy_config, file.config, 'program config kept');

// re-import the export: same counts, nothing duplicated
const again = toRows(JSON.parse(JSON.stringify(ex)));
assert.equal(again.rows.sessions.length, c.sessions);
assert.equal(again.rows.app_state.length, rows.app_state.length);
console.log('round trip OK: nothing lost, nothing changed, re-import adds no duplicates');
process.exit(0);
