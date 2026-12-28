// Scans kept in this browser (IndexedDB). Nothing here talks to a network.
let dbp = null;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
function db() {
  return dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('a4scanner', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('pages', { keyPath: 'id' }).createIndex('doc', 'doc'); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); };
    r.onerror = () => { dbp = null; no(r.error); };
  });
}
async function run(stores, mode, fn) {
  const t = (await db()).transaction(stores, mode), done = new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error || new Error('storage')); });
  done.catch(() => {});
  const out = await fn(t); await done; return out;
}
const KEEP = 'a4scanner:keep';
export const store = {
  get keep() { try { return localStorage.getItem(KEEP) !== '0'; } catch (e) { return false; } },
  set keep(v) { try { localStorage.setItem(KEEP, v ? '1' : '0'); } catch (e) {} },
  list: () => run(['docs'], 'readonly', async t => (await req(t.objectStore('docs').getAll())).sort((a, b) => b.updated - a.updated)),
  pages: id => run(['pages'], 'readonly', t => req(t.objectStore('pages').index('doc').getAll(id))),
  putDoc: d => run(['docs'], 'readwrite', t => req(t.objectStore('docs').put(d))),
  putPage: p => run(['pages'], 'readwrite', t => req(t.objectStore('pages').put(p))),
  delPage: id => run(['pages'], 'readwrite', t => req(t.objectStore('pages').delete(id))),
  delDoc: id => run(['docs', 'pages'], 'readwrite', async t => {
    t.objectStore('docs').delete(id);
    for (const k of await req(t.objectStore('pages').index('doc').getAllKeys(id))) t.objectStore('pages').delete(k);
  }),
  clear: () => run(['docs', 'pages'], 'readwrite', t => { t.objectStore('docs').clear(); return req(t.objectStore('pages').clear()); })
};
