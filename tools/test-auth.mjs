// Tests sign-in and set-password in headless Chrome against a fake Supabase (no installs).
// Usage: node tools/test-auth.mjs   (SHOTS=<dir> also saves phone screenshots)
// Nothing reaches the real server: every supabase.co request is answered here, and Chrome can only resolve localhost.
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const EMAIL = 'tester@example.com';
const GOOD = '  correct horse battery 9  ';        // spaces on purpose: the password must be sent untouched
const BAD = 'wrong-password-xyz';
const NEW = 'brand-new-secret-123';
const SECRETS = [GOOD.trim(), BAD, NEW];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const kids = [];
// Stop only the server and Chrome started here, however the run ends (pass, failure, timeout or a signal).
process.on('exit', () => kids.forEach(k => k.kill()));
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(1));
setTimeout(() => { console.error('FAIL: timed out after 55s'); process.exit(1); }, 55000).unref();

// Both pick free ports, so a server already on 8000 or a second run can't get in the way.
const server = spawn(process.execPath, [new URL('serve.mjs', import.meta.url).pathname], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: '0' } });
kids.push(server);
const APP = await new Promise((res, rej) => {
  server.stdout.once('data', d => res(String(d).match(/http:\/\/localhost:\d+\//)[0]));
  server.once('exit', code => rej(new Error(`tools/serve.mjs did not start (exit ${code})`)));
});

const profile = mkdtempSync(join(tmpdir(), 'auth-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', '--disable-background-networking', 'about:blank'], { stdio: 'ignore' });
kids.push(chrome);

let target;
for (let i = 0; i < 100 && !target; i++) {
  await sleep(150);
  try {
    const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  } catch {}
}
if (!target) { console.error('FAIL: Chrome did not start'); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

/* ---------- fake Supabase ---------- */
const calls = [];               // every auth request: { method, path, query, body }
const consoleText = [];
let updateError = null;         // set to an error_code to make "save password" fail
let exchangeFails = false;      // the emailed link's code is refused
let logoutStatus = 204;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: EMAIL, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const session = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp })}.ZmFrZQ`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'fake-refresh', user };
};
function answer(method, url, body) {
  const p = url.pathname;
  if (p === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
    return exchangeFails ? [404, { code: 404, error_code: 'flow_state_not_found', msg: 'invalid flow state' }] : [200, session()];
  }
  if (p === '/auth/v1/logout') return [logoutStatus, logoutStatus === 204 ? null : { msg: 'unreachable' }];
  if (p === '/auth/v1/token') return body.password === GOOD ? [200, session()] : [400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
  if (p === '/auth/v1/otp') return [200, {}];
  if (p === '/auth/v1/user') return method === 'PUT' && updateError ? [422, { code: 422, error_code: updateError, msg: 'Fake error: ' + updateError }] : [200, user];
  if (p.startsWith('/auth/')) return [200, {}];
  return [method === 'POST' ? 201 : 200, []];
}
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled') consoleText.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  const url = new URL(request.url);
  let status = 204, data = null;
  if (request.method !== 'OPTIONS') {
    let body = {}; try { body = JSON.parse(request.postData || '{}'); } catch {}
    if (url.pathname.startsWith('/auth/')) calls.push({ method: request.method, path: url.pathname, query: url.searchParams, body });
    [status, data] = answer(request.method, url, body);
  }
  send('Fetch.fulfillRequest', { requestId, responseCode: status, body: data === null ? '' : Buffer.from(JSON.stringify(data)).toString('base64'),
    responseHeaders: [['Content-Type', 'application/json'], ['Access-Control-Allow-Origin', '*'], ['Access-Control-Allow-Headers', '*'], ['Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE']].map(([name, value]) => ({ name, value })) });
});

await send('Page.enable');
await send('Runtime.enable');
await send('Fetch.enable', { patterns: [{ urlPattern: '*supabase.co*' }] });
// No real service worker (its requests would not be intercepted): a stand-in that can announce a new version.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const sw = Object.assign(new EventTarget(), { controller: { postMessage() {} }, register: async () => ({}) });
  Object.defineProperty(Navigator.prototype, 'serviceWorker', { configurable: true, get: () => sw });
})()` });
await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });

/* ---------- helpers ---------- */
const js = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const until = async (expr, what) => {
  for (let i = 0; i < 50; i++) { try { if (await js(expr)) return; } catch {} await sleep(100); }
  throw new Error('timed out waiting for: ' + what);
};
const text = sel => js(`document.querySelector(${JSON.stringify(sel)}).textContent`);
const says = (sel, part) => until(`document.querySelector(${JSON.stringify(sel)}).textContent.includes(${JSON.stringify(part)})`, `"${part}" in ${sel}`);
const type = (sel, v) => js(`document.querySelector(${JSON.stringify(sel)}).value = ${JSON.stringify(v)}`);
const click = sel => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
const signInShown = `!document.querySelector('#signin').hidden && !!document.querySelector('#pw')`;
const appShown = `!document.querySelector('#app').hidden && document.querySelector('#signin').hidden`;
const count = path => calls.filter(c => c.path === path).length;
const shots = async name => {
  if (!process.env.SHOTS) return;
  for (const scheme of ['light', 'dark']) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    await sleep(400);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const out = join(process.env.SHOTS, `${name}-${scheme}.png`);
    writeFileSync(out, Buffer.from(shot.data, 'base64'));
    const wide = await js('document.documentElement.scrollWidth > document.documentElement.clientWidth');
    console.log('     saved', out, wide ? '(HORIZONTAL OVERFLOW)' : '(no horizontal overflow)');
  }
};
let n = 0;
const ok = (cond, what) => { assert.ok(cond, what); n++; console.log('ok  ', what); };
const savePassword = async (a, b) => { await type('#d-pw1', a); await type('#d-pw2', b); await js(`document.querySelector('#d-pw').requestSubmit()`); };

/* ---------- tests ---------- */
try {
  await send('Page.navigate', { url: APP });
  await until(signInShown, 'sign-in screen');
  ok(await js(`document.querySelector('#em').autocomplete === 'username' && document.querySelector('#pw').autocomplete === 'current-password'`), 'sign-in form is set up for password autofill');
  await shots('signin');

  await click('#f1 [type=submit]');
  await says('#m1', 'Enter your email address.');
  await type('#em', EMAIL);
  await click('#f1 [type=submit]');
  await says('#m1', 'Enter your password.');
  ok(!calls.length, 'missing email or password shows a message and sends nothing');

  await type('#pw', BAD);
  await click('#f1 [type=submit]');
  await says('#m1', "Wrong email or password. If you haven't set a password yet, use the email link below.");
  ok(await js(`!document.querySelector('#f1 [type=submit]').disabled`), 'wrong password shows the error and re-enables the button');

  await js(`Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })`);
  await click('#link');
  await says('#m1', 'Email links only work in Safari.');
  await js(`delete navigator.standalone; window.__mm = window.matchMedia; window.matchMedia = q => q === '(display-mode: standalone)' ? { matches: true } : window.__mm(q); document.querySelector('#m1').textContent = ''`);
  await click('#link');
  await says('#m1', 'Email links only work in Safari.');
  await js(`window.matchMedia = window.__mm`);
  await sleep(300);
  ok(count('/auth/v1/otp') === 0, 'link button in the Home Screen app (both checks) sends nothing');

  await click('#link');
  await says('#m1', 'Check your email and open the link in this same browser.');
  const otp = calls.filter(c => c.path === '/auth/v1/otp');
  ok(otp.length === 1 && otp[0].body.email === EMAIL && otp[0].body.create_user === false && otp[0].query.get('redirect_to') === APP,
    'link button in a browser sends one request (no new users, redirects back here)');

  await type('#pw', GOOD);
  await click('#f1 [type=submit]');
  await until(appShown, 'app after sign in');
  ok(calls.filter(c => c.path === '/auth/v1/token').at(-1).body.password === GOOD, 'correct password, sent exactly as typed, opens the app');
  ok(await js(`localStorage.getItem('asc-email') === ${JSON.stringify(EMAIL)}`), 'email is remembered');

  const tokens = count('/auth/v1/token');
  await send('Page.reload');
  await sleep(500);
  await until(appShown, 'app after reload');
  await sleep(500);
  ok(await js(appShown) && count('/auth/v1/token') === tokens, 'reload stays signed in without asking again');

  await click('#sync');
  await until(`!!document.querySelector('#d-pw')`, 'set-password form');
  await click('.sheet-body details > summary');
  ok(await js(`(() => { const u = document.querySelector('#d-pw [autocomplete=username]'); return u.value === ${JSON.stringify(EMAIL)} && u.readOnly; })()`), 'password form names the account for iPhone Passwords');
  await js(`document.querySelector('.sheet-panel').scrollTop = 1e6`);
  await shots('set-password');

  await savePassword('short', 'short');
  await says('#d-pw-msg', 'Use at least 12 characters.');
  await savePassword(NEW, NEW + 'x');
  await says('#d-pw-msg', "don't match");
  ok(!calls.some(c => c.method === 'PUT'), 'short and mismatched passwords are rejected before sending');

  await type('#d-pw1', NEW);
  await js(`window.__one = document.querySelector('#d-pw1'); document.querySelector('#d-sync').click()`);
  await sleep(800);
  ok(await js(`window.__one.isConnected && window.__one.value === ${JSON.stringify(NEW)} && document.querySelector('#d-pw').closest('details').open`), 'Sync now redraw keeps the half-typed password form');

  for (const [code, message] of [['weak_password', 'too weak'], ['same_password', "already your password"], ['reauthentication_needed', 'For security, sign out, sign in again, then retry.'], ['unexpected_failure', "Couldn't save the password: Fake error"]]) {
    updateError = code;
    await savePassword(NEW, NEW);
    await says('#d-pw-msg', message);
    ok(await js(`!document.querySelector('#d-pw button').disabled && document.querySelector('#d-pw-msg').classList.contains('err')`), `save error: ${code}`);
  }
  updateError = null;
  await savePassword(NEW, NEW);
  await says('#d-pw-msg', 'Password saved. Use it to sign in on your Home Screen app. Other devices may need to sign in again.');
  ok(calls.filter(c => c.method === 'PUT').at(-1).body.password === NEW, 'new password is saved');
  ok(await js(`!document.querySelector('#d-pw1').value && !document.querySelector('#d-pw2').value`), 'password fields are cleared after saving');

  const stored = await js(`(async () => {
    const db = await new Promise(r => { const q = indexedDB.open('asc-auth'); q.onsuccess = () => r(q.result); });
    const idb = await new Promise(r => { const q = db.transaction('kv').objectStore('kv').getAll(); q.onsuccess = () => r(q.result); });
    return JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), idb]);
  })()`);
  const log = await js(`localStorage.getItem('asc-auth-log')`);
  ok(log && log.includes('SIGNED_IN'), 'sign-in log was written');
  ok(SECRETS.every(s => !stored.includes(s) && !log.includes(s) && !consoleText.join('\n').includes(s)), 'no password in localStorage, the sign-in log, IndexedDB or the console');

  /* ---------- sign out ---------- */
  logoutStatus = 500;                     // server unreachable: this browser must sign out anyway
  await click('#d-out');
  await until(signInShown, 'sign-in screen after sign out');
  await until(`!Object.keys(localStorage).some(k => k.endsWith('-auth-token'))`, 'saved session removed');
  const out = calls.filter(c => c.path === '/auth/v1/logout');
  ok(out.length === 1 && out[0].query.get('scope') === 'local', 'sign out is local only, and works when the server call fails');
  logoutStatus = 204;

  /* ---------- emailed links ---------- */
  const LINK_FAILED = "That link didn't work here. It may have expired or opened in a different browser. Send a new one from this browser.";
  const open = async path => {
    await js('window.__old = 1');
    await send('Page.navigate', { url: 'about:blank' });       // so a change of #tab alone still loads the page afresh
    await send('Page.navigate', { url: APP + path });
    await until(`!window.__old && (${signInShown} || ${appShown})`, 'page ' + path);
  };
  const address = () => js('location.pathname + location.search + location.hash');
  const askForLink = async () => {
    await type('#em', EMAIL);
    await click('#link');
    await says('#m1', 'Check your email');
  };
  const exchanges = () => calls.filter(c => c.path === '/auth/v1/token' && c.query.get('grant_type') === 'pkce');

  await open('#today');
  ok(await text('#m1') === '' && await address() === '/#today', 'a normal visit shows no link message and keeps the tab');

  await open('?keep=1&code=other-browser#today');
  await says('#m1', LINK_FAILED);
  ok(!exchanges().length && await address() === '/?keep=1#today', "a link this browser didn't ask for: message, code removed, rest of the address kept");

  await open('?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await says('#m1', LINK_FAILED);
  ok(await address() === '/', 'an expired link: message, error removed from the address');

  await askForLink();
  exchangeFails = true;
  await open('?code=used-up');
  await says('#m1', LINK_FAILED);
  ok(exchanges().length === 1 && await address() === '/', 'a refused code: message, code removed');
  exchangeFails = false;

  await askForLink();
  await open('?code=good-code');
  await until(appShown, 'app after the link');
  await sleep(500);
  ok(exchanges().at(-1).body.auth_code === 'good-code' && !!exchanges().at(-1).body.code_verifier, 'a good link signs in');
  ok(!(await address()).includes('code') && await js(`!document.body.textContent.includes("That link didn't work")`), 'a good link shows no failure message');
  await click('#sync');
  await click('.sheet-body details > summary');
  await savePassword(NEW, NEW);
  await says('#d-pw-msg', 'Password saved.');
  ok(true, 'a password can be set after signing in by link');

  /* ---------- a new version must not reload over your typing ---------- */
  const update = `navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))`;
  const comeBack = `document.dispatchEvent(new Event('visibilitychange'))`;
  const stayed = async () => { await sleep(500); return js('window.__old === 1'); };
  const reloaded = what => until(`!window.__old && (${signInShown} || ${appShown})`, what);

  await open('');                          // freshly opened, so the immediate path applies
  await click('#sync');
  await js(`window.__old = 1; ${update}`);
  ok(await stayed(), 'new version does not reload while a sheet is open (just opened)');
  await js(comeBack);
  ok(await stayed(), 'nor on coming back with the sheet open');
  await click('.sheet [data-close]');
  await js(comeBack);
  await reloaded('reload after the sheet closed');
  ok(true, 'the waiting update applies once the sheet is closed');

  await click('#sync');
  await click('#d-out');
  await until(signInShown, 'sign-in screen');
  await open('');
  await type('#pw', 'half-typ');
  await js(`window.__old = 1; ${update}`);
  ok(await stayed(), 'new version does not reload while the sign-in form has typing (just opened)');
  await js(comeBack);
  ok(await stayed() && await js(`document.querySelector('#pw').value === 'half-typ'`), 'nor on coming back');
  await type('#pw', '');
  await js(comeBack);
  await reloaded('reload after the field was cleared');
  ok(true, 'the waiting update applies at the next safe moment');

  console.log(`\nPASS: ${n} checks`);
  process.exit(0);
} catch (e) {
  console.error('FAIL:', e.message);
  console.error('messages on screen:', await js(`[...document.querySelectorAll('.msg')].map(x => x.id + '=' + x.textContent).join(' | ')`).catch(() => '?'));
  process.exit(1);
}
