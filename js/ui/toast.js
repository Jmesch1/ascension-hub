// Toast messages, with an optional Undo that stays for 5 seconds.
const host = () => document.getElementById('toasts');
let current = null;

export function toast(message, { undo, ms } = {}) {
  dismiss(true);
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
  el.getBoundingClientRect();                    // commit the hidden state, then add .is-in so the transition runs
  requestAnimationFrame(() => el.classList.add('is-in'));
  timer = setTimeout(() => dismiss(), ms ?? (undo ? 5000 : 2600));
  current = { el, timer };
}

// Close whatever toast is showing (view changes call this, so an Undo can never act on a view that is no longer on screen).
export const dismissToast = () => dismiss();

// Leaving is the same transition in reverse (remove .is-in), then the node goes. `instant` skips it (a new toast replaces this one).
export function dismiss(instant = false) {
  if (!current) return;
  const { el, timer } = current;
  clearTimeout(timer);
  current = null;
  const ms = instant ? 0 : parseFloat(getComputedStyle(el).transitionDuration) * 1000 || 0;
  if (!ms) return el.remove();
  el.classList.remove('is-in');
  el.style.pointerEvents = 'none';
  setTimeout(() => el.remove(), ms + 50);
}
