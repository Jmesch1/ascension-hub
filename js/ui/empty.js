// One empty-state component: short headline, one line of guidance, one button (quiet unless it is the hero action).
// action = { label, attrs: 'data-t="rest"', primary?: true }. `flush` = left-aligned, no padding (inside another card).
// `level` = heading level of the title (use 3 under an h2 section label). `extra` = html shown between the line and the button.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function emptyState({ title, line, action, flush = false, level = 2, extra = '' }) {
  return `<div class="empty${flush ? ' flush' : ''}">
    <h${level} class="empty-title">${esc(title)}</h${level}>
    ${line ? `<p class="empty-line">${esc(line)}</p>` : ''}
    ${extra ? `<div class="empty-extra">${extra}</div>` : ''}
    ${action ? `<button class="btn ${action.primary ? 'primary' : 'quiet'}" type="button" ${action.attrs || ''}>${esc(action.label)}</button>` : ''}
  </div>`;
}
