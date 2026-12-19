// Small line chart (SVG), ported from the old hub. pts: [{x:'YYYY-MM-DD', y:number}]
import { parseD, shortDate, ymd } from '../logic/lift.js';

export function lineChart(pts, o = {}) {
  const W = 420, H = 190, P = { l: 34, r: 10, t: 12, b: 22 };
  const xs = pts.map(p => parseD(p.x).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (o.goalDate) { x1 = Math.max(x1, parseD(o.goalDate).getTime()); x0 = Math.min(x0, parseD(o.startDate || pts[0].x).getTime()); }
  if (x1 === x0) x1 = x0 + 864e5;
  const ys = pts.map(p => p.y).concat(o.goal ? [o.goal] : [], o.band || [], o.startY ? [o.startY] : []);
  const y0 = Math.floor((Math.min(...ys) - 5) / 5) * 5, y1 = Math.ceil((Math.max(...ys) + 5) / 5) * 5;
  const X = t => P.l + (t - x0) / (x1 - x0) * (W - P.l - P.r), Y = y => H - P.b - (y - y0) / (y1 - y0) * (H - P.t - P.b);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + X(parseD(p.x).getTime()).toFixed(1) + ',' + Y(p.y).toFixed(1)).join('');
  const ticks = [y0, Math.round((y0 + y1) / 10) * 5, y1];
  const t = (x, y, s, a = 'start', fill = 'var(--muted)') => `<text x="${x}" y="${y}" text-anchor="${a}" style="fill:${fill};font:400 var(--fs-12) var(--font-body);font-variant-numeric:tabular-nums">${s}</text>`;
  let extra = '';
  if (o.band) extra += `<rect x="${P.l}" width="${W - P.l - P.r}" y="${Y(o.band[1])}" height="${Y(o.band[0]) - Y(o.band[1])}" style="fill:var(--ok-soft)"/>` + t(W - P.r, Y(o.band[1]) - 4, 'Goal ' + o.band[0] + '–' + o.band[1], 'end', 'var(--ok)');
  if (o.startY && o.goalDate && o.band) { const xa = X(parseD(o.startDate).getTime()), xb = X(parseD(o.goalDate).getTime()); extra += `<line x1="${xa}" x2="${xb}" y1="${Y(o.startY)}" y2="${Y((o.band[0] + o.band[1]) / 2)}" style="stroke:var(--muted)" stroke-dasharray="3 5"/>`; }
  if (o.goal) extra += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(o.goal)}" y2="${Y(o.goal)}" style="stroke:var(--ok)" stroke-dasharray="4 4"/>` + t(W - P.r, Y(o.goal) - 4, 'Goal ' + o.goal, 'end', 'var(--ok)');
  const desc = pts.map(p => `${shortDate(p.x)} ${p.y}`).join(', ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label || 'Trend'}: ${desc}">
    ${ticks.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--hair)"/>` + t(P.l - 6, Y(v) + 4, Math.round(v), 'end')).join('')}
    ${extra}<path d="${path}" fill="none" style="stroke:var(--text)" stroke-width="2.5" stroke-linejoin="round"/>
    ${pts.map(p => `<circle cx="${X(parseD(p.x).getTime())}" cy="${Y(p.y)}" r="4" style="fill:var(--text)"><title>${shortDate(p.x)}: ${p.y}</title></circle>`).join('')}
    ${t(P.l, H - 6, shortDate(ymd(new Date(x0))))}${t(W - P.r, H - 6, shortDate(ymd(new Date(x1))), 'end')}</svg>`;
}
