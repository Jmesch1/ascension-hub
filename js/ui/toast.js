// Toast messages, with an optional Undo that stays for 5 seconds.
const host = () => document.getElementById('toasts');
let current = null;

export function toast(message, { undo, ms } = {}) {
  dismiss();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = message;
  el.append(text);
  let timer;
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Undo';
    b.onclick = () => { clearTimeout(timer); dismiss(); undo(); };
    el.append(b);
  }
  host().append(el);
  timer = setTimeout(dismiss, ms ?? (undo ? 5000 : 2600));
  current = { el, timer };
}

export function dismiss() {
  if (!current) return;
  clearTimeout(current.timer);
  current.el.remove();
  current = null;
}
