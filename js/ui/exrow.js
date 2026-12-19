// Exercise row pieces: a fixed 48x48 thumbnail (lazy <img data-src>, see media.js hydrate) with a blurred color-grid
// placeholder (ph.js) over an icon square. The image fades in over the placeholder; no placeholder or a failed image just shows the icon. Name + exactly one muted line.
import { icon } from './icons.js';
import { phSvg } from './ph.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// path = 'lstills/<id>.jpg' (or null). kind: 'lift' (dumbbell), 'mob' (person-standing), or any icon name ('sun' for rest).
export const thumb = (path, kind = 'lift') => {
  const name = kind === 'mob' ? 'person-standing' : kind === 'lift' ? 'dumbbell' : kind;
  return `<span class="xthumb" aria-hidden="true">${icon(name)}${phSvg(path)}${path ? `<img alt="" decoding="async" data-src="${esc(path)}">` : ''}</span>`;
};

// tag: 'div'/'li' (read-only) or 'button' (full-width tap target, gets a trailing chevron unless chev:false).
// side = html for a small right-aligned value (never truncated). attrs: extra attributes, e.g. 'data-ex="bench"'.
export function exRow({ name, meta, path, kind, tag = 'div', attrs = '', cls = '', side = '', chev }) {
  const showChev = chev ?? tag === 'button';
  return `<${tag} class="xrow ${cls}" ${tag === 'button' ? 'type="button"' : ''} ${attrs}>${thumb(path, kind)}
    <span class="xmain"><span class="xname">${esc(name)}</span><span class="xmeta">${esc(meta)}</span></span>${side ? `<span class="xside">${side}</span>` : ''}${showChev ? icon('chevron-right', 'xchev') : ''}</${tag}>`;
}
