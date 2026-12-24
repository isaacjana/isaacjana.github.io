// The "try it without an account" version: everything stays in this browser.
import { sampleData } from './sample.js';

const KEY = 'wedding-rsvp-demo-v1';
const watchers = new Set();
const union = Symbol('union');
let data;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { throw new Error('This browser is out of space. Try a smaller photo.'); } };
data = read();
if (!data) { data = sampleData(); try { save(); } catch { /* private mode: keep it in memory */ } }

const parent = (p) => p.slice(0, p.lastIndexOf('/'));
const leaf = (p) => p.slice(p.lastIndexOf('/') + 1);
const copy = (v) => JSON.parse(JSON.stringify(v));
const rows = (path, filters = []) => Object.keys(data).filter((k) => parent(k) === path)
    .map((k) => ({ ...copy(data[k]), id: leaf(k) }))
    .filter((r) => filters.every(([f, , v]) => r[f] === v));
const emit = () => watchers.forEach((fn) => fn());
window.addEventListener('storage', (e) => { if (e.key === KEY) { data = read() || sampleData(); emit(); } });

const write = (path, patch) => {
    if (!patch) { delete data[path]; return; }
    const next = { ...(data[path] || {}) };
    Object.entries(patch).forEach(([k, v]) => {
        if (v === null) delete next[k];
        else if (v?.[union]) next[k] = [...new Set([...(next[k] || []), v[union]])];
        else if (v !== undefined) next[k] = copy(v);
    });
    data[path] = next;
};
const commit = async (ops) => {
    const before = copy(data);
    ops.forEach(([p, d]) => write(p, d));
    try { save(); } catch (err) { data = before; throw err; }
    emit();
};
const watch = (fn) => { watchers.add(fn); queueMicrotask(fn); return () => watchers.delete(fn); };

export const resetDemo = () => { data = sampleData(); save(); emit(); };
export default {
    id: () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''),
    union: (v) => ({ [union]: v }),
    onUser: (cb) => queueMicrotask(() => cb({ uid: 'demo', email: 'you@example.com', verified: true, name: 'Demo couple' })),
    signIn: async () => { }, signOut: async () => { location.href = './'; },
    get: async (path) => (data[path] ? { ...copy(data[path]), id: leaf(path) } : null),
    list: async (path, filters) => rows(path, filters),
    watch: (path, filters, cb) => watch(() => cb(rows(path, filters))),
    watchDoc: (path, cb) => watch(() => cb(data[path] ? { ...copy(data[path]), id: leaf(path) } : null)),
    set: (path, d) => commit([[path, d]]),
    del: (path) => commit([[path, null]]),
    batch: commit,
};
