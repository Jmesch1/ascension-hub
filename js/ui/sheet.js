// Bottom sheet: slides up from the bottom (thumb reach), closes with the Close button, a tap outside, or Esc.
let open = null;

export function openSheet(title, build) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet';
  wrap.innerHTML = `<div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div class="between"><h2 class="h2" id="sheet-title"></h2><button class="btn quiet" type="button" data-close>Close</button></div>
      <div class="sheet-body stack"></div></div>`;
  wrap.querySelector('#sheet-title').textContent = title;
  const back = document.activeElement;
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) closeSheet(); });
  const onKey = e => { if (e.key === 'Escape') closeSheet(); };
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  document.body.style.overflow = 'hidden';
  build(wrap.querySelector('.sheet-body'));
  wrap.querySelector('[data-close]').focus();
  open = { wrap, onKey, back };
}

export function closeSheet() {
  if (!open) return;
  document.removeEventListener('keydown', open.onKey);
  open.wrap.remove();
  document.body.style.overflow = '';
  open.back && open.back.focus && open.back.focus();
  open = null;
}
