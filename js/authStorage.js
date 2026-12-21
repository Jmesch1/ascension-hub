// Auth session storage for supabase-js. iOS can lose a recent localStorage write when the Home Screen app
// is swiped closed, so every write goes to IndexedDB (awaited until the transaction commits) AND is mirrored
// to localStorage (raw value under the key, plus `<key>:ts`). IndexedDB holds {v, ts}; v null is a tombstone.
// Reads return whichever side has the higher ts and copy it to the other side. Nothing here may hang or throw.
const DB = 'asc-auth', STORE = 'kv', TIMEOUT = 1500;
let dbp = null, lastTs = 0;

const nextTs = () => (lastTs = Math.max(Date.now(), lastTs + 1));
const withTimeout = (p, fallback) => new Promise(res => { const t = setTimeout(() => res(fallback), TIMEOUT); p.then(v => { clearTimeout(t); res(v); }); });

function openDb() {
  if (dbp) return dbp;
  const p = dbp = new Promise(resolve => {
    let done = false;
    const fin = v => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
    const t = setTimeout(() => fin(null), TIMEOUT);
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => {
        const db = req.result;
        if (done) { db.close(); return; }   // arrived after the timeout
        db.onclose = db.onversionchange = () => { if (dbp === p) dbp = null; try { db.close(); } catch {} };
        fin(db);
      };
      req.onerror = req.onblocked = () => fin(null);
    } catch { fin(null); }
  });
  p.then(db => { if (!db && dbp === p) dbp = null; });   // never cache a failed open
  return p;
}

// One transaction; resolves { ok, value, err } once it has committed. Never rejects, never hangs.
const tx1 = (db, mode, fn) => withTimeout(new Promise(resolve => {
  try {
    const tx = db.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
    let err = null;
    req.onerror = e => { err = req.error; e.preventDefault(); };   // lets add() report "already exists" without aborting
    tx.oncomplete = () => resolve({ ok: true, value: req.result, err });
    tx.onerror = tx.onabort = () => resolve({ ok: false });
  } catch { resolve({ ok: false }); }
}), { ok: false });

async function run(mode, fn) {
  for (let i = 0; i < 2; i++) {   // one retry on a dead connection
    const db = await withTimeout(openDb(), null);
    if (db) {
      const r = await tx1(db, mode, fn);
      if (r.ok && (!r.err || r.err.name === 'ConstraintError')) return r;
      if (dbp) { dbp = null; try { db.close(); } catch {} }
    }
    dbp = null;
  }
  return { ok: false };
}

const ls = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: k => { try { localStorage.removeItem(k); } catch {} },
};
const rec = x => (x && typeof x === 'object' && 'ts' in x) ? { v: typeof x.v === 'string' ? x.v : null, ts: Number(x.ts) || 0 }
  : typeof x === 'string' ? { v: x, ts: 0 } : null;   // plain strings come from the first version of this adapter
const lsWrite = (key, v, ts) => { if (v === null) ls.del(key); else ls.set(key, v); ls.set(key + ':ts', String(ts)); };
const fail = () => { try { authStorage.onError && authStorage.onError(); } catch {} };

export const authStorage = {
  onError: null,   // called (no arguments) when an IndexedDB write fails
  async getItem(key) {
    const lsv = ls.get(key), lsRaw = ls.get(key + ':ts');
    const lsHas = lsv !== null || lsRaw !== null, lsts = lsHas ? (Number(lsRaw) || 0) : -1;
    const r = await run('readonly', s => s.get(key));
    if (!r.ok) return lsv;                          // IndexedDB unavailable: localStorage alone
    const idb = rec(r.value);
    if (!idb) {                                     // existing signed-in user: migrate without clobbering a concurrent write
      if (lsv !== null) { const a = await run('readwrite', s => s.add({ v: lsv, ts: Math.max(lsts, 0) }, key)); if (!a.ok) fail(); }
      return lsv;
    }
    lastTs = Math.max(lastTs, idb.ts, lsts);
    if (idb.ts >= lsts) {                           // IndexedDB wins ties
      if (idb.v !== lsv || lsRaw === null) lsWrite(key, idb.v, idb.ts);
      return idb.v;
    }
    const w = await run('readwrite', s => s.put({ v: lsv, ts: lsts }, key));   // localStorage is newer
    if (!w.ok) fail();
    return lsv;
  },
  async setItem(key, value) {
    const ts = nextTs();
    lsWrite(key, String(value), ts);
    const w = await run('readwrite', s => s.put({ v: String(value), ts }, key));
    if (!w.ok) fail();
  },
  async removeItem(key) {
    const ts = nextTs();
    lsWrite(key, null, ts);
    const w = await run('readwrite', s => s.put({ v: null, ts }, key));
    if (!w.ok) fail();
  },
};
