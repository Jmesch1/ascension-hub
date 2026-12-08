// Small line chart (SVG), ported from the old hub. pts: [{x:'YYYY-MM-DD', y:number}]
import { parseD, shortDate, ymd } from '../logic/lift.js';

export function lineChart(pts, o = {}) {
  const W = 420, H = 190, P = { l: 34, r: 10, t: 12, b: 22 };
  const xs = pts.map(p => parseD(p.x).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (o.goalDate) { x1 = Math.max(x1, parseD(o.goalDate).getTime()); x0 = Math.min(x0, parseD(o.startDate || pts[0].x).getTime()); }
  if (x1 === x0) x1 = x0 + 864e5;
  const ys = pts.map(p => p.y).concat(o.goal ? [o.goal] : []);
  const y0 = Math.floor((Math.min(...ys) - 5) / 5) * 5, y1 = Math.ceil((Math.max(...ys) + 5) / 5) * 5;
  const X = t => P.l + (t - x0) / (x1 - x0) * (W - P.l - P.r), Y = y => H - P.b - (y - y0) / (y1 - y0) * (H - P.t - P.b);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + X(parseD(p.x).getTime()).toFixed(1) + ',' + Y(p.y).toFixed(1)).join('');
  const ticks = [y0, Math.round((y0 + y1) / 10) * 5, y1];
  const t = (x, y, s, a = 'start', fill = 'var(--muted)') => `<text x="${x}" y="${y}" text-anchor="${a}" style="fill:${fill};font:12px var(--font-body)">${s}</text>`;
  let extra = '';
  if (o.goal) extra += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(o.goal)}" y2="${Y(o.goal)}" style="stroke:var(--ok)" stroke-dasharray="4 4"/>` + t(W - P.r, Y(o.goal) - 4, 'Goal ' + o.goal, 'end', 'var(--ok)');
  const desc = pts.map(p => `${shortDate(p.x)} ${p.y}`).join(', ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label || 'Trend'}: ${desc}">
    ${ticks.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--hair)"/>` + t(P.l - 6, Y(v) + 4, Math.round(v), 'end')).join('')}
    ${extra}<path d="${path}" fill="none" style="stroke:var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
    ${pts.map(p => `<circle cx="${X(parseD(p.x).getTime())}" cy="${Y(p.y)}" r="4" style="fill:var(--accent)"><title>${shortDate(p.x)}: ${p.y}</title></circle>`).join('')}
    ${t(P.l, H - 6, shortDate(ymd(new Date(x0))))}${t(W - P.r, H - 6, shortDate(ymd(new Date(x1))), 'end')}</svg>`;
}
