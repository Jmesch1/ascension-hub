// "Your data" sheet, opened from the sync pill: sync status, import, export, password, sign out.
import * as store from '../store.js';
import { toRows, importRows, downloadExport } from '../backup.js';
import { openSheet, closeSheet } from './sheet.js';
import { toast } from './toast.js';
import { mediaUrl } from '../media.js';
import { LIB, clipOf, stillOf } from '../data/library.js';
import { CLIPS } from '../data/clips.js';
import * as M from '../logic/mobility.js';
import { icon } from './icons.js';
import { authLog } from '../auth.js';

const OK = '[[ok]]', NO = '[[no]]';   // swapped for Lucide check / x icons after the text is escaped
const NAMES = { sessions: 'Workouts', targets: 'Lift targets', swaps: 'Swaps', mobility: 'Mobility nights', weights: 'Weigh-ins', app_state: 'Other saved items' };
const ONE = { sessions: 'workout', targets: 'lift target', swaps: 'swap', mobility: 'mobility night', weights: 'weigh-in', app_state: 'other saved item' };
const count = (t, n) => `${n} ${n === 1 ? ONE[t] : NAMES[t].toLowerCase()}`;
const ago = iso => {
  if (!iso) return 'never';
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : new Date(iso).toLocaleString();
};

const authLogText = () => authLog().map(e => `${String(e.t || '').slice(5, 19).replace('T', ' ')}Z ${String(e.what ?? '')}${e.n > 1 ? ` x${e.n}` : ''}`.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]))).join('\n') || 'No entries yet.';

export function openDataSheet({ sb, email }) {
  openSheet('Your data', body => {
    // draw() rewrites only `top` and `tail`; the password form between them is built once, so a redraw never wipes typing.
    const top = document.createElement('div'), tail = document.createElement('div');
    top.className = tail.className = 'stack';
    body.append(top, ...(sb && email ? [passwordSection(sb, email)] : []), tail);
    const draw = () => {
      const st = store.syncStatus(), c = store.localCounts();
      const line = st.state === 'local' ? 'Saved on this device only (not connected to Supabase).'
        : st.state === 'offline' ? "Offline. Changes are saved on this device and will sync later."
        : st.state === 'error' ? st.message
        : st.pending ? `Uploading ${st.pending} change${st.pending === 1 ? '' : 's'}...`
        : st.lastSync ? `Everything is synced. Last checked ${ago(st.lastSync)}.` : 'Checking for changes...';
      top.innerHTML = `
        <div class="card flat">
          <span class="label">Sync</span>
          <p class="small ${st.state === 'error' ? 'msg err' : ''}" role="status">${line}</p>
          ${sb ? '<button class="btn" type="button" id="d-sync">Sync now</button>' : ''}
        </div>
        <div class="kv">${Object.entries(c).map(([t, n]) => `<div><span>${NAMES[t]}</span><b>${n}</b></div>`).join('')}</div>
        <button class="btn" type="button" id="d-export">Export data (JSON)</button>
        <label class="btn" for="d-file">Import a backup file</label>
        <input id="d-file" type="file" accept="application/json,.json" class="sr-only">
        <p class="msg" id="d-msg" role="status"></p>
        ${sb ? '<div class="stack"><span class="label">Clips on this phone</span><p class="small" id="d-save-out" role="status" aria-busy="true"><span class="skel bar"></span></p><button class="btn block" type="button" id="d-save">Save all clips</button></div>' : ''}
        ${sb ? '<button class="btn quiet" type="button" id="d-media">Check videos</button><div class="small" id="d-media-out" role="status"></div>' : ''}`;
      tail.innerHTML = `
        ${sb ? `<details><summary class="small muted">Sign-in log</summary><pre class="authlog">${authLogText()}</pre></details>` : ''}
        ${email ? `<div class="between"><span class="small muted">Signed in as ${email.replace(/[<>&"]/g, '')}</span><button class="btn text" type="button" id="d-out">Sign out</button></div>` : ''}`;
      const sync = body.querySelector('#d-sync');
      if (sync) sync.onclick = async () => { sync.disabled = true; await store.syncNow(); draw(); };
      body.querySelector('#d-export').onclick = () => { downloadExport(); toast('Backup downloaded.'); };
      body.querySelector('#d-file').onchange = e => runImport(e.target.files[0], body, sb, draw);
      const sv = body.querySelector('#d-save');
      if (sv) wireSaveAll(sv, body.querySelector('#d-save-out'));
      const mb = body.querySelector('#d-media');
      if (mb) mb.onclick = () => checkMedia(sb, body.querySelector('#d-media-out'), mb);
      const out = body.querySelector('#d-out');
      if (out) out.onclick = async () => {
        if (store.pendingCount()) { body.querySelector('#d-msg').textContent = 'Some changes are still uploading. Connect to the internet and sync first, so nothing is lost.'; body.querySelector('#d-msg').className = 'msg err'; return; }
        closeSheet(); store.stop(); store.wipeLocal();
        await sb.auth.signOut({ scope: 'local' });   // this browser only (Safari and the Home Screen app stay separate); clears even offline
      };
    };
    draw();
  });
}

const MIN_PASSWORD = 12;
function passwordSection(sb, email) {
  const el = document.createElement('details');
  el.innerHTML = `<summary class="small muted">Set a password</summary>
    <form class="stack" id="d-pw" novalidate>
      <p class="small muted">At least ${MIN_PASSWORD} characters. Use it to sign in on your Home Screen app.</p>
      <input class="sr-only" type="email" name="username" autocomplete="username" value="${email.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]))}" readonly tabindex="-1" aria-hidden="true">
      <label class="field"><span>New password</span>
        <input class="input" id="d-pw1" name="new-password" type="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" required></label>
      <label class="field"><span>Confirm password</span>
        <input class="input" id="d-pw2" name="confirm-password" type="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" required></label>
      <button class="btn" type="submit">Save password</button>
      <p class="msg" id="d-pw-msg" role="status"></p>
    </form>`;
  const form = el.querySelector('form'), one = el.querySelector('#d-pw1'), two = el.querySelector('#d-pw2'), msg = el.querySelector('#d-pw-msg');
  const say = (text, err) => { msg.className = err ? 'msg err' : 'msg'; msg.textContent = text; };
  form.onsubmit = async e => {
    e.preventDefault();
    if (one.value.length < MIN_PASSWORD) return say(`Use at least ${MIN_PASSWORD} characters.`, true);
    if (one.value !== two.value) return say("The two passwords don't match.", true);
    const btn = form.querySelector('button');
    btn.disabled = true; say('Saving...');
    let error;
    try { ({ error } = await sb.auth.updateUser({ password: one.value })); }
    catch (x) { error = x; }
    finally { btn.disabled = false; }
    if (error) {
      return say(!navigator.onLine ? "You're offline. Connect to the internet, then try again."
        : error.code === 'weak_password' ? 'That password is too weak. Try a longer one that is harder to guess.'
        : error.code === 'same_password' ? "That's already your password. Choose a different one, or keep using it."
        : error.code === 'reauthentication_needed' ? 'For security, sign out, sign in again, then retry.'
        : `Couldn't save the password: ${error.message}`, true);
    }
    one.value = two.value = '';
    say('Password saved. Use it to sign in on your Home Screen app. Other devices may need to sign in again.');
  };
  return el;
}

async function runImport(file, body, sb, draw) {
  const msg = () => body.querySelector('#d-msg');
  if (!file) return;
  let parsed;
  try { parsed = toRows(JSON.parse(await file.text())); }
  catch (e) { msg().className = 'msg err'; msg().textContent = "Couldn't read that file. Choose the .json backup from the old hub or from Export."; return; }
  const { rows, skipped } = parsed;
  importRows(rows);
  const summary = Object.entries(rows).filter(([, l]) => l.length).map(([t, l]) => count(t, l.length)).join(', ');
  draw();
  msg().className = 'msg';
  msg().textContent = `Imported ${summary}.${skipped.length ? ` Skipped ${skipped.length} unreadable entries.` : ''}${sb ? ' Uploading and checking...' : ''}`;
  if (!sb) return;
  await store.syncNow();
  try {
    const server = await store.serverCounts();
    const short = Object.entries(rows).filter(([t, l]) => server[t] < new Set(l.map(r => JSON.stringify(r.id ?? r.lift_id ?? r.slot_id ?? r.date ?? r.key))).size);
    msg().className = short.length ? 'msg err' : 'msg';
    msg().textContent = short.length
      ? `Imported here, but the server is missing some ${short.map(([t]) => NAMES[t].toLowerCase()).join(', ')}. Tap Sync now; if it stays, tell Claude.`
      : `Imported ${summary}. Checked: all of it is saved on the server.`;
  } catch (e) {
    msg().className = 'msg err';
    msg().textContent = "Imported on this device. Couldn't check the server yet; it will upload when you're online.";
  }
}

// Reports what is actually in the private media bucket, as seen by this signed-in device.
async function checkMedia(sb, out, btn) {
  btn.disabled = true; out.textContent = 'Checking...';
  const want = { lclips: 121, lstills: 121, clips: 27, stills: 30 };
  const lines = [];
  try {
    const top = await sb.storage.from('media').list('', { limit: 100 });
    if (top.error) throw top.error;
    const names = top.data.map(x => x.name);
    lines.push('Top-level folders: ' + (names.length ? names.join(', ') : 'none (the bucket is empty)'));
    for (const [f, n] of Object.entries(want)) {
      const r = await sb.storage.from('media').list(f, { limit: 1000 });
      const got = r.error ? 'error: ' + r.error.message : r.data.filter(x => x.id).length;
      lines.push(`${f}: ${got} of ${n} files ${got === n ? OK : NO}`);
      if (f === 'lclips' && !r.error) {
        const have = new Set(r.data.filter(x => x.id).map(x => x.name));
        const gone = Object.keys(CLIPS).filter(id => !have.has(id + '.mp4'));
        lines.push(gone.length ? `Credited clips missing from lclips (${gone.length}): ${gone.join(', ')} ${NO}` : `All ${Object.keys(CLIPS).length} credited clips are in lclips ${OK}`);
      }
    }
    const s = await sb.storage.from('media').createSignedUrl('lclips/bench.mp4', 600);
    if (s.error) lines.push('Test link for lclips/bench.mp4: ' + s.error.message);
    else {
      const res = await fetch(s.data.signedUrl, { headers: { Range: 'bytes=0-1' } });
      lines.push(`Test clip download: ${res.ok ? 'works ' + OK : 'failed (' + res.status + ')'}, type ${res.headers.get('content-type') || 'unknown'}`);
    }
  } catch (e) { lines.push("Couldn't read the bucket: " + (e.message || e)); }
  out.innerHTML = lines.map(l => '<div>' + l.replace(/[<>&]/g, '').replace('[[ok]]', icon('check', 'inline') + '<span class="sr-only"> ok</span>').replace('[[no]]', icon('x', 'inline') + '<span class="sr-only"> missing</span>') + '</div>').join('');
  btn.disabled = false;
}

// Every clip and still the app can show: lift form clips, mobility moves, hip series steps.
function allMedia() {
  const P = new Set();
  for (const id of Object.keys(LIB)) { P.add(clipOf(id)); P.add(stillOf(id)); }
  for (const m of Object.values(M.MOVES)) {
    if (m.clip) P.add(m.clip);
    (m.imgs || []).forEach(k => P.add(M.poster(k)));
    (m.steps || []).forEach(st => { P.add('clips/' + st[0] + '.mp4'); P.add(M.poster(st[0])); });
  }
  P.delete(null); P.delete(undefined);
  return [...P];
}
function cachedPaths() {
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (!sw) return Promise.resolve([]);
  return new Promise(res => {
    const on = e => { if (e.data && e.data.cached) { navigator.serviceWorker.removeEventListener('message', on); res(e.data.cached); } };
    navigator.serviceWorker.addEventListener('message', on);
    sw.postMessage('media-cached-paths');
    setTimeout(() => res([]), 3000);
  });
}

// Download runs on even if the panel is closed; reopening shows its progress.
let job = null;
async function wireSaveAll(btn, out) {
  const all = allMedia();
  const show = () => {
    if (!out.isConnected) return;
    out.removeAttribute('aria-busy');
    if (job) { out.textContent = `Saving… ${job.done} of ${job.total}. You can close this; it keeps going.`; btn.disabled = true; btn.textContent = 'Saving…'; return; }
    btn.disabled = false; btn.textContent = 'Save all clips';
  };
  if (job) { job.show = show; return show(); }
  const have = new Set(await cachedPaths().catch(() => []));
  out.removeAttribute('aria-busy');
  const missing = all.filter(p => !have.has(p));
  out.textContent = missing.length ? `${all.length - missing.length} of ${all.length} saved. Saving the rest can be several hundred MB of video; best on Wi-Fi.` : `All ${all.length} saved. Clips open instantly, even offline.`;
  if (!missing.length) { btn.hidden = true; return; }
  btn.onclick = async () => {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) { out.textContent = 'Reopen the app once, then try again.'; return; }
    job = { done: 0, total: missing.length, failed: 0, show };
    job.show();
    const queue = [...missing];
    const worker = async () => {
      while (queue.length) {
        const p = queue.shift();
        try { const u = await mediaUrl(p); if (!u) throw 0; const r = await fetch(u); if (!r.ok) throw 0; await r.blob(); }
        catch { job.failed++; }
        job.done++; job.show();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    const failed = job.failed; job = null;
    if (failed) { toast(`Saved clips, but ${failed} didn't download. Try again on better signal.`); if (out.isConnected) { out.textContent = `${failed} didn't download. Tap to retry.`; show(); } }
    else { toast('All clips saved. They open instantly now, even offline.'); if (out.isConnected) { out.textContent = `All ${all.length} saved. Clips open instantly, even offline.`; btn.hidden = true; } }
  };
}
