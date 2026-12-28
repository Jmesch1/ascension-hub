// App startup: sign-in gate, bottom tabs, hash routing, online/offline state.
import { sb, configured, renderSignIn, takeLinkError, logAuth } from './auth.js';
import { SUPABASE_URL } from './config.js';
import { toast, dismissToast } from './ui/toast.js';
import * as store from './store.js';
import { openDataSheet } from './ui/datasheet.js';
import { renderLift } from './tabs/lift.js';
import { renderToday } from './tabs/today.js';
import { bindCheck } from './tabs/body.js';
import { renderMob, tonightKey } from './tabs/mobility.js';
import { prefetch } from './media.js';
import * as LL from './logic/lift.js';
import * as MM from './logic/mobility.js';
import { clipOf, stillOf } from './data/library.js';
import { icon } from './ui/icons.js';
import { transition } from './ui/vt.js';
import { isLoading } from './ui/skeleton.js';

const $ = s => document.querySelector(s);

// Lucide icon per tab (paths live in ui/icons.js).
const ICONS = { today: 'sun', lift: 'dumbbell', mob: 'person-standing', check: 'calendar-check' };

// Four tabs.
const TABS = [
  { id: 'today', label: 'Today', render: renderToday },
  { id: 'lift', label: 'Lift', render: renderLift },
  { id: 'mob', label: 'Mobility', render: renderMob },
  { id: 'check', label: 'Check-in', render: bindCheck },
];

function placeholder(title, text) {
  return view => {
    view.innerHTML = `
      <div class="card"><span class="label">Coming soon</span><h2 class="display">${title}</h2></div>
      <div class="card empty"><p>${text}</p></div>`;
  };
}

/* ---------- routing ---------- */
const tabFromHash = () => {
  const h = location.hash.slice(1);
  // Unknown hashes (old #food / #groc bookmarks) and a stale saved tab fall back to Today.
  const saved = localStorage.getItem('asc-tab');
  return TABS.some(t => t.id === h) ? h : TABS.some(t => t.id === saved) ? saved : 'today';
};
let current = null;

function drawTabs() {
  const el = $('#tabs');
  el.style.setProperty('--tab-count', TABS.length);
  el.innerHTML = TABS.map(t => `
    <button type="button" data-tab="${t.id}" ${t.id === current ? 'aria-current="page"' : ''}>
      ${icon(ICONS[t.id])}
      <span class="tab-label">${t.label}</span>
    </button>`).join('');
}

export function go(id, { replace = true } = {}) {
  if (!TABS.some(t => t.id === id)) id = 'today';
  const changed = id !== current, first = current === null;
  if (changed) dismissToast();
  current = id;
  localStorage.setItem('asc-tab', id);
  if (location.hash !== '#' + id) history[replace ? 'replaceState' : 'pushState'](null, '', '#' + id);
  const draw = () => {
    drawTabs();
    drawGreeting();
    const view = $('#view');
    view.className = 'view';
    TABS.find(t => t.id === id).render(view);
    if (changed) window.scrollTo(0, 0);
  };
  changed && !first ? transition(draw) : draw();   // tab changes crossfade (View Transitions); a redraw of the same tab does not
}

$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]');
  if (b) go(b.dataset.tab);
});
window.addEventListener('asc-loading-timeout', () => { if (current && document.querySelector('#view [aria-busy="true"]')) TABS.find(t => t.id === current).render($('#view')); });
window.addEventListener('hashchange', () => go(tabFromHash()));

/* ---------- header: greeting + today's date (same on every tab) ---------- */
function drawGreeting() {
  const now = new Date(), h = now.getHours();
  $('#greet').textContent = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  $('#gdate').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') drawGreeting(); });

/* ---------- sync pill + offline banner ---------- */
const PILL = { ok: 'Synced', saving: 'Saving', offline: 'Offline', error: 'Sync problem', local: 'This device' };
function drawSync() {
  const st = store.syncStatus();
  const state = st.state === 'ok' && st.pending ? 'saving' : st.state;  // 'local' = preview, not connected
  $('#offline').hidden = state !== 'offline';
  const s = $('#sync');
  s.dataset.state = state;
  s.querySelector('span').textContent = PILL[state] || 'Synced';
  s.setAttribute('aria-label', `${PILL[state]}. Open your data and sync settings`);
}
// Redraw only when changes arrive from the other device, and never while you're typing.
const typing = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('#view') && /INPUT|TEXTAREA|SELECT/.test(a.tagName)); };
let pendingRedraw = false;
store.onChange(e => {
  drawSync();
  // redraw when the other device's changes arrive, or when the first sync finished and a skeleton is still showing
  const skeletonDone = !!document.querySelector('#view [aria-busy="true"]') && !isLoading();
  if (!(e.pulled || skeletonDone) || !current) return;
  if (typing()) { pendingRedraw = true; return; }
  TABS.find(t => t.id === current).render($('#view'));
});
document.addEventListener('focusout', () => setTimeout(() => {
  if (pendingRedraw && !typing()) { pendingRedraw = false; TABS.find(t => t.id === current).render($('#view')); }
}, 0));
window.addEventListener('online', drawSync);
window.addEventListener('offline', drawSync);
let session = null;
$('#sync').addEventListener('click', () => openDataSheet({ sb: preview ? null : sb, email: session?.user?.email }));

/* ---------- sign-in gate ---------- */
function showApp() {
  $('#signin').hidden = true;
  drawGreeting();
  $('#app').hidden = false;
  drawSync();
  go(tabFromHash());
}
function showSignIn(linkFailed) {
  $('#app').hidden = true;
  const s = $('#signin');
  s.hidden = false;
  renderSignIn(s, linkFailed);
}

// Local preview without signing in (only on this Mac, for layout checks): http://localhost:8000/?preview
const preview = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('preview');

// Once synced, quietly save today's Form clips and tonight's mobility clips so they open instantly.
let warmed = '';
function warmToday() {
  const sessions = store.all('sessions'); if (!sessions.length) return;
  const day = LL.todayInfo(sessions).day, k = LL.today() + day;
  if (warmed === k) return; warmed = k;
  const swaps = {}; for (const s of store.all('swaps')) swaps[s.slot_id] = s.swap_to;
  const ids = day === 'rest' ? [] : LL.dayDef(day).lifts.map(b => LL.effLift(b, swaps).id);
  const mob = MM.expand(MM.routineById(tonightKey()));
  const go = () => prefetch([...ids.flatMap(id => [stillOf(id), clipOf(id)]), ...mob.steps.flatMap(s => [s.poster, s.clip])]);
  'requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 4000 }) : setTimeout(go, 1500);
}
store.onChange(e => { if (e && e.pulled) warmToday(); });

// The user id the app is running for (null while signed out). Guards against starting twice.
let started = null;
function openApp(uid) {
  if (started === uid) return;
  started = uid;
  showApp(); store.start(sb, uid); warmToday();
}

// supabase-js stores the session under sb-<project-ref>-auth-token.
const storageKey = sb.auth.storageKey || `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
const storedUserId = () => { try { return JSON.parse(localStorage.getItem(storageKey))?.user?.id || null; } catch { return null; } };

async function boot() {
  if (preview) return showApp();
  if (!configured) return showSignIn();
  // Open right away if this phone has a saved sign-in, so a slow network never shows a blank screen.
  if (storedUserId()) openApp(storedUserId());
  const { data, error } = await sb.auth.getSession();
  session = data.session;
  const linkFailed = takeLinkError();
  if (error) logAuth('getSession error: ' + error.message);
  if (session) openApp(session.user.id);
  else if (storedUserId()) {
    // A stored session survives a failed refresh (e.g. a network blip at cold start), so stay in and retry.
    if (error) console.warn('Session check failed, staying signed in:', error.message);
    const retry = async () => {
      if (session) return;
      const r = await sb.auth.getSession();
      if (r.error) logAuth('getSession retry error: ' + r.error.message);
      if (r.data.session) { session = r.data.session; openApp(r.data.session.user.id); }
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') retry(); });
  } else { started = null; store.stop(); showSignIn(linkFailed); }
  sb.auth.onAuthStateChange((event, s) => {
    session = s;
    if (s && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && started !== s.user.id) {
      const fresh = started === null;
      openApp(s.user.id);
      if (fresh && event === 'SIGNED_IN') toast('Signed in.');
    }
    if (event === 'SIGNED_OUT') { started = null; store.stop(); showSignIn(); }
  });
}
boot();

/* ---------- service worker (offline + fast loads) ---------- */
if ('serviceWorker' in navigator && !preview) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // A new version took over: reload right away if the app just opened,
  // otherwise wait until you leave and come back, so it never interrupts a set or the timer.
  // Never while a sheet is open or the sign-in form has typing in it; it stays pending until a later return.
  const busy = () => !!document.querySelector('.sheet:not([inert])')
    || (!$('#signin').hidden && [...document.querySelectorAll('#signin input')].some(i => i.value !== i.defaultValue));
  const openedAt = Date.now();
  let updateReady = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;                       // first install, nothing to update
    if (Date.now() - openedAt < 4000 && !typing() && !busy()) location.reload();
    else updateReady = true;
  });
  document.addEventListener('visibilitychange', () => {
    if (updateReady && document.visibilityState === 'visible' && !document.querySelector('.timer:not([hidden])') && !busy()) location.reload();
  });
}
