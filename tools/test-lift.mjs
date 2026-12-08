// Tests for the lifting rules. Usage: node tools/test-lift.mjs <ascension_data.json>
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as L from '../js/logic/lift.js';
import { PROGRAM, ALTS } from '../js/data/program.js';

const file = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const sessions = Object.entries(file.sessions).map(([id, s]) => ({ id, date: s.date, day: s.day, slot: s.slot ?? null, lifts: s.lifts || {}, completed_at: s.completedAt }));
const targets = { ...file.state.targets }, swaps = { ...file.state.swaps };
const state = { sessions, targets, swaps };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// rotation: last log is Legs (slot 2) on Dec 7, so Dec 8 is Rest (slot 3), Dec 7 itself counts as done
let ti = L.todayInfo(sessions, '2026-12-08');
ok(!ti.done && ti.day === 'rest' && ti.slot === 3, 'Dec 8 should be Rest');
ti = L.todayInfo(sessions, '2026-12-07');
ok(ti.done && ti.day === 'legs', 'Dec 7 is logged legs');
ok(L.todayInfo([], '2026-12-08').day === 'push', 'empty history starts at Push');
ok(L.nextDayAfter(6) === 'push', 'rotation wraps');

// swaps
const lat = PROGRAM.days.push.lifts.find(l => l.id === 'laterals');
ok(L.effLift(lat, swaps).id === 'cable-laterals', 'swap sticks');
ok(L.effLift(lat, {}).id === 'laterals', 'no swap keeps program lift');
const hack = PROGRAM.days.legs.lifts.find(l => l.id === 'hack-squat');
const lpp = L.effLift(hack, swaps);
ok(lpp.id === 'leg-press-plate' && lpp.sets === 4 && lpp.reps === 10 && /Count only the plates/.test(lpp.note), 'plate-loaded leg press scheme + note');
const pull = PROGRAM.days.pull.lifts.find(l => l.id === 'assisted-pullup');
ok(L.effLift(pull, { 'assisted-pullup': 'assisted-pullup-2' }).type === 'assist', 'assisted swap stays assist');

// progression
const bench = PROGRAM.days.push.lifts.find(l => l.id === 'bench');
const mk = (day, id, sets) => ({ date: '2026-12-09', day, lifts: { [id]: { name: id, sets } } });
const five = (w, r = 5) => Array.from({ length: 5 }, () => ({ w, r, done: true }));
let r = L.scoreWorkout(mk('push', 'bench', five(140)), state);
ok(r.lifts.bench.hit && r.newTargets.bench === 145, 'all sets hit -> +5');
r = L.scoreWorkout(mk('push', 'bench', [...five(140).slice(0, 4), { w: 140, r: 4, done: true }]), state);
ok(!r.lifts.bench.hit && r.newTargets.bench === 140, 'one rep short -> same');
r = L.scoreWorkout(mk('push', 'bench', five(140).slice(0, 4)), state);
ok(!r.lifts.bench.hit && r.newTargets.bench === 140, 'missing a set -> same');
r = L.scoreWorkout(mk('push', 'bench', [...five(140).slice(0, 4), { w: 135, r: 5, done: true }]), state);
ok(!r.lifts.bench.hit, 'a set under target weight -> miss');
r = L.scoreWorkout(mk('push', 'bench', five(145)), state);
ok(r.newTargets.bench === 145, 'above target counts, next = target + 5');
r = L.scoreWorkout(mk('push', 'bench', five(140).map((s, i) => ({ ...s, done: i < 5 && i !== 2 ? true : false }))), state);
ok(r.lifts.bench.sets.length === 4, 'unticked sets are not logged');
r = L.scoreWorkout(mk('pull', 'assisted-pullup', Array.from({ length: 3 }, () => ({ w: 75, r: 8, done: true }))), state);
ok(r.lifts['assisted-pullup'].hit && r.newTargets['assisted-pullup'] === 70, 'assist drops 5 when hit');
r = L.scoreWorkout(mk('push', 'dips', Array.from({ length: 3 }, () => ({ w: 0, r: 12, done: true }))), state);
ok(r.lifts.dips.hit && !('dips' in r.newTargets), 'bodyweight: no weight target');
r = L.scoreWorkout(mk('push', 'cable-laterals', Array.from({ length: 3 }, () => ({ w: 20, r: 15, done: true }))), state);
ok(r.lifts['cable-laterals'] && r.newTargets['cable-laterals'] === 25, 'swapped lift gets its own target');

// prefill: today's target in every set
const d = L.newLiftDraft(bench, state);
ok(d.sets.length === 5 && d.sets.every(s => s.w === 140 && s.r === 5 && !s.done), 'prefilled from target');

// replay real history: recompute hit/next where the old hub recorded a target
let replayed = 0, mismatch = [];
for (const s of sessions) {
  const D = PROGRAM.days[s.day]; if (!D) continue;
  for (const [id, lift] of Object.entries(s.lifts)) {
    if (lift.target == null || lift.next == null || !lift.sets) continue;
    const base = D.lifts.find(b => b.id === id) || D.lifts.find(b => (ALTS[b.id] || []).some(a => a[0] === id));
    if (!base) continue;
    const sw = base.id === id ? {} : { [base.id]: id };
    const res = L.scoreWorkout({ day: s.day, lifts: { [id]: { sets: lift.sets.map(x => ({ ...x, done: true })) } } }, { sessions: [], targets: { [id]: lift.target }, swaps: sw });
    const got = res.lifts[id];
    replayed++;
    if (!got || got.hit !== !!lift.hit || (got.next ?? null) !== lift.next) mismatch.push(`${s.date} ${id}: old hit=${lift.hit} next=${lift.next}, new hit=${got && got.hit} next=${got && got.next}`);
  }
}
console.log(`replayed ${replayed} logged lifts from your history; mismatches: ${mismatch.length}`);
mismatch.forEach(m => console.log('  ' + m));
console.log(`${n} rule checks passed`);
