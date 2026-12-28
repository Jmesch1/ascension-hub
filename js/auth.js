// Sign-in with email and password, which iPhone Passwords / Face ID can fill inside the Home Screen app.
// An emailed sign-in link is the fallback for setting a first password; it only completes in the browser that
// asked for it, so the Home Screen app (separate storage from Safari) never sends one.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { authStorage } from './authStorage.js';

export const configured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

// Auth debug logger: keep only refresh / session-removal labels plus Error-like details. Never serialize the args
// themselves (they hold full sessions and tokens).
const WATCH = ['_callRefreshToken', 'refresh', 'commit guard', '_removeSession'];
function errBits(a) {
  const e = a && typeof a === 'object' ? (a.message || a.status || a.code ? a : a.error) : null;
  if (!e || typeof e !== 'object') return '';
  return [e.name, e.status, e.code, typeof e.message === 'string' ? e.message : ''].filter(x => x !== undefined && x !== '').join(' ');
}
function gotrueDebug(...args) {
  try {
    const label = args.find(a => typeof a === 'string' && WATCH.some(w => a.includes(w)) && !a.includes('_autoRefreshTokenTick'));
    if (!label) return;
    const bits = args.map(errBits).filter(Boolean).join(' | ');
    logAuth(`gotrue: ${label.replace(/^#/, '')}${bits ? ' - ' + bits : ''}`);
  } catch {}
}

export const sb = configured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storage: authStorage, debug: gotrueDebug },
    })
  : null;
authStorage.onError = () => logAuth('idb write failed');

// Small diagnostic trail (last 50 entries) so a surprise sign-out can be explained from a screenshot.
const LOG_KEY = 'asc-auth-log';
export const authLog = () => {
  try { const l = JSON.parse(localStorage.getItem(LOG_KEY)); return Array.isArray(l) ? l.filter(e => e && typeof e === 'object') : []; } catch { return []; }
};
export function logAuth(what) {
  try {
    const l = authLog(), w = String(what).slice(0, 160), last = l[l.length - 1], t = new Date().toISOString();
    if (last && last.what === w) { last.t = t; last.n = (Number(last.n) || 1) + 1; }
    else l.push({ t, what: w });
    localStorage.setItem(LOG_KEY, JSON.stringify(l.slice(-50)));
  } catch {}
}
if (sb) sb.auth.onAuthStateChange((event, s) => logAuth(`${event}${s ? ' ' + s.user.id.slice(0, 8) : ''}`));

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// After supabase-js has read the address (await getSession first): a link that worked had its code removed, so
// anything left is a failed one (expired, or opened in a browser that didn't ask for it). Removes it from the
// address and returns true. Tab hashes like #today are left alone.
export function takeLinkError() {
  const url = new URL(location.href), hash = new URLSearchParams(url.hash.slice(1));
  const failed = p => ['code', 'error', 'error_code'].some(k => p.has(k));
  const inQuery = failed(url.searchParams), inHash = failed(hash);
  if (!inQuery && !inHash) return false;
  if (inQuery) ['code', 'error', 'error_code', 'error_description', 'sb_flow_id'].forEach(k => url.searchParams.delete(k));
  if (inHash) url.hash = '';
  history.replaceState(history.state, '', url);
  return true;
}

export function renderSignIn(root, linkFailed = false) {
  if (!configured) {
    root.innerHTML = `
      <div class="brand" id="signin-title">Ascension<span>Hub</span></div>
      <div class="card"><p class="h3">Setup isn't finished</p>
      <p class="small muted">The app doesn't know your Supabase project yet. Add the Project URL and anon key to js/config.js.</p></div>`;
    return;
  }
  const email = localStorage.getItem('asc-email') || '';
  root.innerHTML = `
    <div class="brand" id="signin-title">Ascension<span>Hub</span></div>
    <form class="card" id="f1" novalidate>
      <label class="field"><span>Email</span>
        <input class="input" id="em" name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" required value="${esc(email)}"></label>
      <label class="field"><span>Password</span>
        <input class="input" id="pw" name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary block" type="submit">Sign in</button>
      <p class="msg" id="m1" role="status"></p>
      <button class="btn text" type="button" id="link">Email me a sign-in link</button>
    </form>`;
  const f = root.querySelector('#f1'), m = root.querySelector('#m1'), link = root.querySelector('#link');
  const say = (text, err) => { m.className = err ? 'msg err' : 'msg'; m.textContent = text; };
  const typedEmail = () => {
    const v = root.querySelector('#em').value.trim();
    if (/^\S+@\S+\.\S+$/.test(v)) return v;
    say('Enter your email address.', true);
    return null;
  };

  if (linkFailed) say("That link didn't work here. It may have expired or opened in a different browser. Send a new one from this browser.", true);

  f.onsubmit = async e => {
    e.preventDefault();
    const address = typedEmail();
    if (!address) return;
    const password = root.querySelector('#pw').value;     // used exactly as typed
    if (!password) return say('Enter your password.', true);
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true; say('Signing in...');
    let error;
    try { ({ error } = await sb.auth.signInWithPassword({ email: address, password })); }
    catch (x) { error = x; }
    finally { btn.disabled = false; }
    if (error) {
      return say(!navigator.onLine ? "You're offline. Connect to the internet, then try again."
        : error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)
          ? "Wrong email or password. If you haven't set a password yet, use the email link below."
          : error.status === 429 || /rate limit|seconds/i.test(error.message)
            ? 'Too many tries. Wait a minute, then try again.'
            : `Couldn't sign in: ${error.message}`, true);
    }
    localStorage.setItem('asc-email', address);
    say('');
    // success: onAuthStateChange in app.js swaps to the app
  };

  link.onclick = async () => {
    if (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches) {
      return say('Email links only work in Safari. Open jmesch1.github.io/ascension-hub in Safari, sign in with a link there, then set a password under Synced.');
    }
    const address = typedEmail();
    if (!address) return;
    link.disabled = true; say('Sending...');
    let error;
    try { ({ error } = await sb.auth.signInWithOtp({ email: address, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } })); }
    catch (x) { error = x; }
    finally { link.disabled = false; }
    if (error) {
      return say(/signups? not allowed|not allowed/i.test(error.message)
        ? "That email isn't the account for this app. Check the spelling."
        : /rate|seconds/i.test(error.message)
          ? 'Too many tries. Wait a minute, then send the link again.'
          : navigator.onLine ? `Couldn't send the link: ${error.message}` : "You're offline. Connect to the internet, then try again.", true);
    }
    localStorage.setItem('asc-email', address);
    say('Check your email and open the link in this same browser. Then tap Synced and set a password.');
  };
}
