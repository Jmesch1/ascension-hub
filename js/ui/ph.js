// Blurred color-grid placeholder for a still: 6x8 rects from js/data/placeholders.js (colors only, no image data).
// Put it inside a position:relative, overflow:hidden box, before the real <img>/<video>. Empty string when there is none,
// so the caller's own fallback (icon square, plain gray block) shows instead.
import { PH } from '../data/placeholders.js';

export const hasPh = path => !!(path && PH[path]);
export function phSvg(path, cls = 'ph') {
  const c = path && PH[path];
  if (!c) return '';
  let r = '';
  for (let i = 0; i < 48; i++) r += `<rect x="${i % 6}" y="${(i / 6) | 0}" width="1" height="1" fill="#${c.slice(i * 6, i * 6 + 6)}"/>`;
  return `<svg class="${cls}" viewBox="0 0 6 8" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${r}</svg>`;
}
