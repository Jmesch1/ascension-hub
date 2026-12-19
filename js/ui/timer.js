// Full-screen mobility / finisher timer: clip, countdown, progress bar, Back / Pause / Next, sound toggle.
// Counts down from an end time, so it stays right if the phone locks. Keeps the screen awake.
import * as store from '../store.js';
import { mediaUrl } from '../media.js';
import { toast } from './toast.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
let el = null, R = null, i = 0, end = 0, left = 0, paused = false, tick = 0, lock = null, audio = null, onDone = null, back = null;
const soundOn = () => store.get('app_state', 'sound')?.value !== false;

function build() {
  el = document.createElement('div');
  el.className = 'timer';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 't-now');
  el.innerHTML = `
    <div class="timer-media"><div class="timer-clip"></div>
      <div class="timer-top">
        <span class="timer-count label" id="t-count"></span>
        <span class="row"><button class="btn timer-chip" type="button" id="t-sound" aria-pressed="true"></button>
        <button class="btn timer-chip" type="button" id="t-close">Close</button></span></div></div>
    <div class="timer-body">
      <div class="between"><h2 class="timer-now" id="t-now"></h2><span class="timer-clock num" id="t-clock" role="timer" aria-live="off"></span></div>
      <div class="timer-bar" aria-hidden="true"><i id="t-bar"></i></div>
      <ul class="cues" id="t-cues"></ul>
      <p class="label" id="t-next"></p>
      <div class="timer-controls">
        <button class="btn" type="button" id="t-back">Back</button>
        <button class="btn primary" type="button" id="t-play">Pause</button>
        <button class="btn" type="button" id="t-skip">Next</button></div>
    </div>`;
  document.body.append(el);
  el.querySelector('#t-close').onclick = () => close(false);
  el.querySelector('#t-back').onclick = () => go(i - 1);
  el.querySelector('#t-skip').onclick = () => go(i + 1);
  el.querySelector('#t-play').onclick = togglePause;
  el.querySelector('#t-sound').onclick = () => {
    store.put('app_state', { key: 'sound', value: !soundOn() });
    drawSound();
    const v = el.querySelector('video');
    if (v) { v.muted = !soundOn(); if (soundOn()) { v.currentTime = 0; v.play().catch(() => {}); } }
  };
  el.addEventListener('keydown', e => { if (e.key === 'Escape') close(false); });
}

function drawSound() {
  const b = el.querySelector('#t-sound');
  b.textContent = soundOn() ? 'Sound on' : 'Sound off';
  b.setAttribute('aria-pressed', String(soundOn()));
}

function beep() {
  if (!audio || !soundOn()) return;
  try {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 660; g.gain.setValueAtTime(.001, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.25, audio.currentTime + .02);
    g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .35);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .35);
  } catch {}
}

async function showStep() {
  const s = R.steps[i], clipBox = el.querySelector('.timer-clip');
  el.querySelector('#t-count').textContent = `${i + 1} of ${R.steps.length}${s.step ? ' · step ' + s.step : ''}`;
  el.querySelector('#t-now').textContent = s.name;
  el.querySelector('#t-cues').innerHTML = s.cues.map(c => `<li>${esc(c)}</li>`).join('');
  const nx = R.steps[i + 1];
  el.querySelector('#t-next').textContent = nx ? 'Up next: ' + nx.name : 'Last move';
  el.querySelector('#t-back').disabled = i === 0;
  clipBox.innerHTML = '<div class="skel fill"></div>'; clipBox.setAttribute('aria-busy', 'true');   // while the signed links are fetched
  const want = i;
  const [src, pst] = await Promise.all([s.clip && mediaUrl(s.clip), s.poster && mediaUrl(s.poster)]);
  if (want !== i || !el) return;
  clipBox.removeAttribute('aria-busy');
  if (src) {
    clipBox.innerHTML = `<video playsinline loop ${pst ? `poster="${pst}"` : ''}></video>`;
    const v = clipBox.querySelector('video');
    v.muted = !soundOn(); v.src = src;
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });   // iPhone may block sound until a tap
    if (paused) v.pause();
  } else if (pst) clipBox.innerHTML = `<img src="${pst}" alt="">`;
  else clipBox.innerHTML = `<p class="timer-noclip small">Clip unavailable offline. Follow the cues below.</p>`;
}

function draw() {
  const s = R.steps[i];
  if (!paused) left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  el.querySelector('#t-clock').textContent = fmt(left);
  el.querySelector('#t-bar').style.width = (100 * (s.secs - left) / s.secs) + '%';
  if (!paused && left <= 0) go(i + 1);
}

function go(n) {
  if (n < 0) n = 0;
  if (n >= R.steps.length) return close(true);
  if (n !== i) beep();
  i = n; left = R.steps[i].secs; end = Date.now() + left * 1000;
  showStep(); draw();
}

function togglePause() {
  paused = !paused;
  if (!paused) end = Date.now() + left * 1000;
  el.querySelector('#t-play').textContent = paused ? 'Resume' : 'Pause';
  const v = el.querySelector('video'); if (v) paused ? v.pause() : v.play().catch(() => {});
}

async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }

export function startTimer(routine, done) {
  if (!el) build();
  R = routine; i = 0; paused = false; onDone = done; back = document.activeElement;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {}
  el.hidden = false; document.body.style.overflow = 'hidden';
  el.querySelector('#t-play').textContent = 'Pause';
  drawSound();
  left = R.steps[0].secs; end = Date.now() + left * 1000;
  showStep(); draw();
  clearInterval(tick); tick = setInterval(draw, 250);
  wake();
  el.querySelector('#t-play').focus();
}

function close(finished) {
  clearInterval(tick);
  el.querySelector('video')?.pause();
  el.hidden = true; document.body.style.overflow = '';
  try { lock && lock.release(); } catch {} lock = null;
  back && back.focus && back.focus();
  if (finished) { beep(); onDone && onDone(); }
  else if (i > 0) toast(`Stopped at ${i + 1} of ${R.steps.length}.`);
}

document.addEventListener('visibilitychange', () => {
  if (el && !el.hidden && document.visibilityState === 'visible') { wake(); draw(); }
});
