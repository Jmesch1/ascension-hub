// Mobility routines, finishers and the timer's move list. Ported from the old hub.
import { MOB, IM } from '../data/mobility.js';
import { PROGRAM, FIN } from '../data/program.js';
import { LIB, WIDE, clipOf, stillOf } from '../data/library.js';

// Finisher moves come from the lift library; add them as mobility moves (as the old hub did).
for (const f of FIN) for (const [k] of f.items) {
  if (!MOB.moves[k]) {
    const L = LIB[k];
    IM[k] = stillOf(k);
    MOB.moves[k] = { name: L.n, area: 'Finisher', imgs: [k], src: L.src, cues: L.cues, clip: clipOf(k), wide: WIDE.has(k) };
  }
}

export const MOVES = MOB.moves;
export const ROUTINES = MOB.routines;
export const WARM = MOB.warm;
export const poster = key => IM[key] || null;

// Which routine matches a day (themed days carry their own .mob).
export const mobKey = day => (PROGRAM.days[day] || {}).mob || (ROUTINES.some(r => r.id === day) ? day : 'rest');
export const routineById = id => ROUTINES.find(r => r.id === id) || ROUTINES[0];
export const totalMin = r => r.items.reduce((a, b) => a + b.min, 0);
export const fmtMin = m => { const s = Math.round(m * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export function finRoutine(f) {
  const items = [];
  for (let r = 0; r < f.rounds; r++) for (const [m, min] of f.items) items.push({ m, min });
  return { id: f.id, label: f.label, finisher: true, items };
}
export { FIN };

// Flatten a routine into timer steps. The hip series becomes one step per stool move
// (all 8 when it has 5+ minutes, otherwise the first 4).
export function expand(r) {
  const out = [];
  for (const it of r.items) {
    const m = MOVES[it.m];
    if (m.series) {
      const st = it.min >= 5 ? m.steps : m.steps.slice(0, 4);
      st.forEach((x, j) => out.push({ m: it.m, secs: Math.round(it.min * 60 / st.length), name: `${m.name}: ${x[1]}`,
        clip: 'clips/' + x[0] + '.mp4', poster: IM[x[0]], cues: [x[2], 'Do both sides.'], wide: false, step: `${j + 1}/${st.length}` }));
    } else {
      out.push({ m: it.m, secs: Math.round(it.min * 60), name: m.name, clip: m.clip || null, poster: IM[(m.imgs || [])[0]] || null, cues: m.cues, wide: !!m.wide });
    }
  }
  return { id: r.id, label: r.label, finisher: !!r.finisher, steps: out };
}
