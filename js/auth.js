// Sign-in with an emailed 6-digit code (works inside the iPhone Home Screen app)
// or the magic link in the same email (works when opened in the same browser).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const configured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

export const sb = configured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null;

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
        <p class="small">We emailed a code to <b>${esc(email)}</b>. Type it here.</p>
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
