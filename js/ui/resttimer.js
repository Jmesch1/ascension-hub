// Rest timer: a small bar above the tab bar after you check a set. Never blocks anything.
// Counts from an end time, so it stays right if the phone locks. -15 / +15 also change the default.
import * as store from '../store.js';

let end = 0, tick = 0, el = null, audio = null;
const defaultSecs = () => +(store.get('app_state', 'rest_seconds')?.value ?? 120);
const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

function bar() {
  if (el) return el;
  el = document.createElement('div');
  el.className = 'restbar';
  el.setAttribute('role', 'timer');
  el.innerHTML = `<div class="restbar-inner">
    <div class="restbar-time"><span class="label">Rest</span><span class="restbar-clock num" aria-live="off"></span></div>
    <button class="btn quiet" type="button" data-r="-15" aria-label="15 seconds less">−15</button>
    <button class="btn quiet" type="button" data-r="15" aria-label="15 seconds more">+15</button>
    <button class="btn quiet" type="button" data-r="skip">Skip</button></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === 'skip') return stopRest();
    const d = +b.dataset.r;
    end = Math.max(Date.now() + 5000, end + d * 1000);
    store.put('app_state', { key: 'rest_seconds', value: Math.min(600, Math.max(15, defaultSecs() + d)) });
    draw();
  });
  document.body.append(el);
  el.getBoundingClientRect();
  requestAnimationFrame(() => el && el.classList.add('is-in'));
  return el;
}

function draw() {
  const left = Math.max(0, Math.round((end - Date.now()) / 1000));
  const c = el.querySelector('.restbar-clock');
  c.textContent = left ? fmt(left) : 'Go';
  el.classList.toggle('restbar-done', !left);
  if (!left) { clearInterval(tick); beep(); setTimeout(() => { if (Date.now() >= end) stopRest(); }, 6000); }
}

function beep() {
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {}
  if (!audio || store.get('app_state', 'sound')?.value === false) return;
  try {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(.001, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.3, audio.currentTime + .02);
    g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .5);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .5);
  } catch {}
}

export function startRest() {
  // audio has to be unlocked during a tap on iPhone; this runs inside the tap on the check
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {}
  bar();
  end = Date.now() + defaultSecs() * 1000;
  document.body.classList.add('resting');
  clearInterval(tick); tick = setInterval(draw, 250); draw();
}

export function stopRest() {
  clearInterval(tick); end = 0;
  document.body.classList.remove('resting');
  if (el) { el.remove(); el = null; }
}
document.addEventListener('visibilitychange', () => { if (el && document.visibilityState === 'visible') { clearInterval(tick); if (end > Date.now()) tick = setInterval(draw, 250); draw(); } });
