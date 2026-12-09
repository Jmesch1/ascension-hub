// App startup: sign-in gate, bottom tabs, hash routing, online/offline state.
import { sb, configured, renderSignIn } from './auth.js';
import { toast } from './ui/toast.js';
import * as store from './store.js';
import { openDataSheet } from './ui/datasheet.js';
import { renderLift } from './tabs/lift.js';
import { renderToday } from './tabs/today.js';
import { bindFood, bindCheck, bindGroc } from './tabs/body.js';
import { renderMob, tonightKey } from './tabs/mobility.js';
import { prefetch } from './media.js';
import * as LL from './logic/lift.js';
import * as MM from './logic/mobility.js';
import { clipOf, stillOf } from './data/library.js';

const $ = s => document.querySelector(s);

const ICONS = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lift: '<path d="M3 10v4M21 10v4M6 7v10M18 7v10M6 12h12"/>',
  food: '<path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M16 3c-1.7 1-3 3.2-3 6v3h3v9"/>',
  check: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4M16 2v4M8 13l3 3 5-6"/>',
  groc: '<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  mob: '<circle cx="12" cy="4.5" r="1.8"/><path d="M4 10l8 1 8-1M12 11v4l-4 6M12 15l4 6"/>',
};

// Same six tabs as the old hub.
const TABS = [
  { id: 'today', label: 'Today', render: renderToday },
  { id: 'lift', label: 'Lift', render: renderLift },
  { id: 'food', label: 'Food', render: bindFood },
  { id: 'mob', label: 'Mobility', render: renderMob },
  { id: 'check', label: 'Check-in', render: bindCheck },
  { id: 'groc', label: 'Grocery', render: bindGroc },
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
  return TABS.some(t => t.id === h) ? h : (localStorage.getItem('asc-tab') || 'today');
};
let current = null;

function drawTabs() {
  const el = $('#tabs');
  el.style.setProperty('--tab-count', TABS.length);
  el.innerHTML = TABS.map(t => `
    <button type="button" data-tab="${t.id}" ${t.id === current ? 'aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[t.id]}</svg>
      <span class="tab-label">${t.label}</span>
    </button>`).join('');
}

export function go(id, { replace = true } = {}) {
  if (!TABS.some(t => t.id === id)) id = 'today';
  const changed = id !== current;
  current = id;
  localStorage.setItem('asc-tab', id);
  if (location.hash !== '#' + id) history[replace ? 'replaceState' : 'pushState'](null, '', '#' + id);
  drawTabs();
  const view = $('#view');
  view.className = 'view';
  if (changed) view.setAttribute('data-enter', ''); else view.removeAttribute('data-enter');
  TABS.find(t => t.id === id).render(view);
  if (changed) window.scrollTo(0, 0);
}

$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]');
  if (b) go(b.dataset.tab);
});
window.addEventListener('hashchange', () => go(tabFromHash()));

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
  if (!e.pulled || !current) return;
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
  $('#app').hidden = false;
  drawSync();
  go(tabFromHash());
}
function showSignIn() {
  $('#app').hidden = true;
  const s = $('#signin');
  s.hidden = false;
  renderSignIn(s);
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

async function boot() {
  if (preview) return showApp();
  if (!configured) return showSignIn();
  const { data } = await sb.auth.getSession();
  session = data.session;
  if (session) { showApp(); store.start(sb, session.user.id); warmToday(); } else showSignIn();
  sb.auth.onAuthStateChange((event, s) => {
    session = s;
    if (event === 'SIGNED_IN' && $('#app').hidden) { showApp(); store.start(sb, s.user.id); toast('Signed in.'); }
    if (event === 'SIGNED_OUT') { store.stop(); showSignIn(); }
  });
}
boot();

/* ---------- service worker (offline + fast loads) ---------- */
if ('serviceWorker' in navigator && !preview) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // A new version took over: reload right away if the app just opened,
  // otherwise wait until you leave and come back, so it never interrupts a set or the timer.
  const openedAt = Date.now();
  let updateReady = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;                       // first install, nothing to update
    if (Date.now() - openedAt < 4000 && !typing()) location.reload();
    else updateReady = true;
  });
  document.addEventListener('visibilitychange', () => {
    if (updateReady && document.visibilityState === 'visible' && !document.querySelector('.timer:not([hidden])')) location.reload();
  });
}
