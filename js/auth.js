// Sign-in with an emailed 6-digit code (works inside the iPhone Home Screen app)
// or the magic link in the same email (works when opened in the same browser).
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

export function renderSignIn(root) {
  if (!configured) {
    root.innerHTML = `
      <div class="brand" id="signin-title">Ascension<span>Hub</span></div>
      <div class="card"><p class="h3">Setup isn't finished</p>
      <p class="small muted">The app doesn't know your Supabase project yet. Add the Project URL and anon key to js/config.js.</p></div>`;
    return;
  }
  let email = localStorage.getItem('asc-email') || '';
  const step1 = () => {
    root.innerHTML = `
      <div class="brand" id="signin-title">Ascension<span>Hub</span></div>
      <form class="card" id="f1" novalidate>
        <label class="field"><span>Email</span>
          <input class="input" id="em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required value="${esc(email)}"></label>
        <button class="btn primary block" type="submit">Email me a sign-in code</button>
        <p class="msg" id="m1" role="status"></p>
      </form>`;
    const f = root.querySelector('#f1'), m = root.querySelector('#m1');
    f.onsubmit = async e => {
      e.preventDefault();
      email = root.querySelector('#em').value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) { m.textContent = 'Enter your email address.'; m.className = 'msg err'; return; }
      f.querySelector('button').disabled = true; m.className = 'msg'; m.textContent = 'Sending...';
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
      f.querySelector('button').disabled = false;
      if (error) {
        m.className = 'msg err';
        m.textContent = /signups? not allowed|not allowed/i.test(error.message)
          ? "That email isn't the account for this app. Check the spelling."
          : /rate|seconds/i.test(error.message)
            ? 'Too many tries. Wait a minute, then send the code again.'
            : navigator.onLine ? `Couldn't send the code: ${error.message}` : "You're offline. Connect to the internet, then try again.";
        return;
      }
      localStorage.setItem('asc-email', email);
      step2();
    };
  };
  const step2 = () => {
    root.innerHTML = `
      <div class="brand" id="signin-title">Ascension<span>Hub</span></div>
      <form class="card" id="f2" novalidate>
        <p class="small">We emailed a 6-digit code to <b>${esc(email)}</b>. Type it here.</p>
        <p class="small"><b>Don't tap the link in the email.</b> It signs in Safari, not this app, and can use up your code.</p>
        <label class="field"><span>6-digit code</span>
          <input class="input code" id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="10" required></label>
        <button class="btn primary block" type="submit">Sign in</button>
        <p class="msg" id="m2" role="status"></p>
        <button class="btn text" type="button" id="back">Use a different email or resend</button>
      </form>`;
    const f = root.querySelector('#f2'), m = root.querySelector('#m2'), c = root.querySelector('#code');
    c.focus();
    root.querySelector('#back').onclick = step1;
    f.onsubmit = async e => {
      e.preventDefault();
      const token = c.value.replace(/\D/g, '');
      if (token.length < 6) { m.textContent = 'The code is 6 digits.'; m.className = 'msg err'; return; }
      f.querySelector('button[type=submit]').disabled = true; m.className = 'msg'; m.textContent = 'Checking...';
      const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
      f.querySelector('button[type=submit]').disabled = false;
      if (error) { m.className = 'msg err'; m.textContent = "That code didn't work. It may have expired. Send a new one."; }
      // success: onAuthStateChange in app.js swaps to the app
    };
  };
  step1();
}
