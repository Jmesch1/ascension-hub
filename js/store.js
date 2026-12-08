// Local-first data store.
// Every change saves on this device instantly (so nothing is lost if the app closes),
// goes into an outbox, and uploads to Supabase when online. Changes from your other
// device are pulled when the app opens, comes to the front, or comes back online.
// Conflicts: the most recent edit (updated_at) wins, per row.

const KEYS = {          // primary key column(s) of each table, besides user_id
  sessions: 'id', targets: 'lift_id', swaps: 'slot_id',
  mobility: 'date', weights: 'date', app_state: 'key',
};
export const TABLES = Object.keys(KEYS);
const LS = 'asc-store-v1';

let sb = null, userId = null;
let db = load();
const listeners = new Set();
let status = 'ok', flushing = false, pulling = false, timer = 0;

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(LS));
    if (d && d.tables) return d;
  } catch {}
  return { tables: Object.fromEntries(TABLES.map(t => [t, {}])), outbox: {}, lastSync: {}, owner: null };
}
function persist() {
  try { localStorage.setItem(LS, JSON.stringify(db)); }
  catch { setStatus('error', "This device's storage is full. Export your data, then clear old data."); }
}
const emit = (what) => listeners.forEach(fn => fn(what));
export const onChange = fn => (listeners.add(fn), () => listeners.delete(fn));

/* ---------- status for the header pill ---------- */
let statusMsg = '';
function setStatus(s, msg = '') { status = s; statusMsg = msg; emit({ status }); }
export const syncStatus = () => ({
  state: !sb ? 'local' : !navigator.onLine ? 'offline' : status,
  pending: Object.keys(db.outbox).length,
  message: statusMsg,
  lastSync: db.lastPullAt || null,
});

/* ---------- reading ---------- */
const keyOf = (table, row) => String(row[KEYS[table]]);
export function all(table) {
  return Object.values(db.tables[table]).filter(r => !r.deleted);
}
export function get(table, key) {
  const r = db.tables[table][String(key)];
  return r && !r.deleted ? r : null;
}

/* ---------- writing (always local first) ---------- */
export function put(table, row, { silent = false } = {}) {
  const rec = { ...row, updated_at: new Date().toISOString(), deleted: row.deleted ?? false };
  delete rec.synced_at;
  const k = keyOf(table, rec);
  db.tables[table][k] = rec;
  db.outbox[table + '|' + k] = { table, key: k };
  persist();
  if (!silent) emit({ table, key: k });
  scheduleFlush();
  return rec;
}
export function putMany(table, rows) {
  for (const r of rows) put(table, r, { silent: true });
  emit({ table });
}
// Soft delete: the row stays (marked deleted) so Undo works and the delete reaches your other device.
export function remove(table, key) {
  const r = db.tables[table][String(key)];
  if (!r) return null;
  const before = { ...r };
  put(table, { ...r, deleted: true });
  return before;
}
export function restore(table, row) { return put(table, { ...row, deleted: false }); }

/* ---------- sync ---------- */
let wired = false;
export function start(client, uid) {
  sb = client; userId = uid;
  if (db.owner && db.owner !== uid) {           // different account on this device: start clean
    db = load(); localStorage.removeItem(LS); db = load();
  }
  db.owner = uid; persist();
  if (wired) return syncNow();
  wired = true;
  window.addEventListener('online', () => { emit({ status }); syncNow(); });
  window.addEventListener('offline', () => emit({ status }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60000);
  return syncNow();
}
export function stop() { sb = null; userId = null; }
export function wipeLocal() { localStorage.removeItem(LS); db = load(); emit({}); }

function scheduleFlush() {
  clearTimeout(timer);
  timer = setTimeout(flush, 400);
}

export async function syncNow() {
  await flush();
  await pull();
}

async function flush() {
  if (!sb || !userId || flushing || !navigator.onLine) return;
  const items = Object.values(db.outbox);
  if (!items.length) return;
  flushing = true; setStatus('saving');
  try {
    const byTable = {};
    for (const { table, key } of items) {
      const row = db.tables[table][key];
      if (row) (byTable[table] ||= []).push({ ...row, user_id: userId });
    }
    for (const [table, rows] of Object.entries(byTable)) {
      const onConflict = table === 'sessions' ? 'id' : 'user_id,' + KEYS[table];
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200);
        const { error } = await sb.from(table).upsert(chunk, { onConflict });
        if (error) throw error;
        // only clear outbox entries that weren't edited again while uploading
        for (const r of chunk) {
          const k = keyOf(table, r), cur = db.tables[table][k];
          if (cur && cur.updated_at === r.updated_at) delete db.outbox[table + '|' + k];
        }
      }
    }
    persist();
    setStatus('ok');
  } catch (e) {
    setStatus('error', friendly(e));
  } finally {
    flushing = false;
    if (Object.keys(db.outbox).length && status === 'ok') scheduleFlush();
  }
}

async function pull() {
  if (!sb || !userId || pulling || !navigator.onLine) return;
  pulling = true;
  let changed = false;
  try {
    for (const table of TABLES) {
      let since = db.lastSync[table] || '1970-01-01T00:00:00Z';
      for (;;) {
        const { data, error } = await sb.from(table).select('*')
          .gt('synced_at', since).order('synced_at', { ascending: true }).limit(500);
        if (error) throw error;
        for (const r of data) {
          const k = keyOf(table, r), local = db.tables[table][k];
          const pending = db.outbox[table + '|' + k];
          // newest edit wins; a local edit that hasn't uploaded yet is kept if it is newer
          if (!local || (!pending && r.updated_at >= local.updated_at) || r.updated_at > local.updated_at) {
            const { user_id, ...clean } = r;
            db.tables[table][k] = clean;
            if (pending && r.updated_at > local.updated_at) delete db.outbox[table + '|' + k];
            changed = true;
          }
          since = r.synced_at;
        }
        db.lastSync[table] = since;
        if (data.length < 500) break;
      }
    }
    db.lastPullAt = new Date().toISOString();
    persist();
    if (status !== 'saving') setStatus(Object.keys(db.outbox).length ? status : 'ok');
    if (changed) emit({ pulled: true });
  } catch (e) {
    setStatus('error', friendly(e));
  } finally { pulling = false; }
}

function friendly(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/JWT|token|401|not authenticated/i.test(m)) return 'Your sign-in expired. Sign in again to sync.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "Couldn't reach the server. Changes are saved here and will sync later.";
  if (/relation .* does not exist|schema cache/i.test(m)) return 'The database tables are missing. Run supabase/schema.sql in Supabase.';
  return 'Sync problem: ' + m.slice(0, 140);
}

/* ---------- counts straight from the server (used to verify the import) ---------- */
export async function serverCounts() {
  const out = {};
  for (const t of TABLES) {
    const { count, error } = await sb.from(t).select('*', { count: 'exact', head: true }).eq('deleted', false);
    if (error) throw error;
    out[t] = count;
  }
  return out;
}
export const localCounts = () => Object.fromEntries(TABLES.map(t => [t, all(t).length]));
export const pendingCount = () => Object.keys(db.outbox).length;
