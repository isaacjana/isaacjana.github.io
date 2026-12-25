// Pure helpers: no DOM, no network. Everything here gives the same answer on every device,
// so phones and the TV always agree on the running order without extra writes.

export const DEFAULT_SONG_SECS = 240;
export const GAP_SECS = 15;

export function extractID(text) {
    const s = String(text || '').trim();
    const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?(?:[^#\s]*&)?v=))([\w-]{11})(?![\w-])/i);
    return m ? m[1] : null;
}

// Letters and digits that can't be mistaken for each other across a dark room
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export function newCode(len = 4) {
    const r = crypto.getRandomValues(new Uint32Array(len));
    return Array.from(r, (n) => CODE_CHARS[n % CODE_CHARS.length]).join('');
}
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);

export const uid = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('');

export const singerKey = (it) => `${it.userId || ''}~${String(it.userName || '').trim().toLowerCase()}`;

/**
 * Running order.
 * - Songs the host bumped ("play next") come first, latest bump on top.
 * - Fair turns: everyone's 1st waiting song, then everyone's 2nd, and so on. Within a round,
 *   whoever sang longest ago (or not at all) goes first.
 * - Otherwise first come, first served.
 */
export function orderQueue(items, { fair = true, sang = {} } = {}) {
    const byTime = [...items].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1));
    const bumped = byTime.filter((i) => i.top).sort((a, b) => b.top - a.top);
    const rest = byTime.filter((i) => !i.top);
    if (!fair) return [...bumped, ...rest];
    const count = {};
    const ranked = rest.map((it, n) => {
        const k = singerKey(it);
        const round = count[k] = (count[k] ?? -1) + 1;
        return { it, n, round, last: sang[k] || 0 };
    });
    ranked.sort((a, b) => a.round - b.round || a.last - b.last || a.n - b.n);
    return [...bumped, ...ranked.map((r) => r.it)];
}

// Seconds until each queued song starts
export function waits(ordered, remaining = 0) {
    let t = Math.max(0, remaining);
    return ordered.map((it) => {
        const start = t;
        t += (it.dur || DEFAULT_SONG_SECS) + GAP_SECS;
        return start;
    });
}

export function waitLabel(secs, index) {
    if (index === 0) return 'Next';
    const m = Math.max(1, Math.round(secs / 60));
    return m < 60 ? `~${m} min` : `~${Math.floor(m / 60)} h ${m % 60} min`;
}

// Where the song is right now, worked out from the TV's last play/pause/seek
export function position(play, now = Date.now()) {
    if (!play) return 0;
    const pos = play.state === 'playing' ? play.pos + (now - play.at) / 1000 : play.pos;
    return Math.min(Math.max(0, pos), play.dur || Infinity);
}

export function average(votes) {
    const v = Object.values(votes && !Array.isArray(votes) ? votes : {}).filter((n) => n >= 1 && n <= 5);
    return { count: v.length, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 };
}

export function parseDuration(iso) {
    const m = String(iso || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    if (!m) return 0;
    const [, d, h, min, s] = m.map((n) => +n || 0);
    return d * 86400 + h * 3600 + min * 60 + s;
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// "Queen - Bohemian Rhapsody (Official Video) [HD]" -> "Queen - Bohemian Rhapsody"
export function tidyTitle(t) {
    const out = String(t || '')
        .replace(/[([【][^)\]】]*\b(official|karaoke|lyrics?|lirik|video|audio|instrumental|hd|4k|remaster(ed)?|minus one)\b[^)\]】]*[)\]】]/gi, '')
        .replace(/\s*[|•]\s*karaoke\b.*$/i, '')
        .replace(/\s{2,}/g, ' ').replace(/[\s\-|]+$/, '').trim();
    return out || String(t || '').trim();
}

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// [['A', songs], ['B', songs], ..., ['#', songs]], ignoring accents and any opening quote or bracket
export function byLetter(songs) {
    const groups = new Map();
    songs.map((s) => ({ s, key: fold(s.title).replace(/^[^\p{L}\p{N}]+/u, '') }))
        .sort((a, b) => a.key.localeCompare(b.key))
        .forEach(({ s, key }) => {
            const letter = /^[a-z]/.test(key) ? key[0].toUpperCase() : '#';
            groups.set(letter, [...(groups.get(letter) || []), s]);
        });
    return [...groups].sort(([a], [b]) => (a === '#') - (b === '#') || a.localeCompare(b));
}

// Every word must appear somewhere in the title or artist; title starts rank first
export function searchSongs(songs, term, max = 8) {
    const words = fold(term).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return songs
        .map((s) => {
            const title = fold(s.title), hay = `${title} ${fold(s.artist)}`;
            if (!words.every((w) => hay.includes(w))) return null;
            return { s, rank: title.startsWith(words[0]) ? 0 : hay.split(/\s+/).some((h) => h.startsWith(words[0])) ? 1 : 2 };
        })
        .filter(Boolean)
        .sort((a, b) => a.rank - b.rank || a.s.title.localeCompare(b.s.title))
        .slice(0, max)
        .map((r) => r.s);
}

// Library import: JSON array, or one YouTube link per line (text before the link becomes the title)
export function parseImport(raw) {
    const text = raw.trim();
    let rows;
    if (text.startsWith('[')) {
        rows = JSON.parse(text).map((s) => ({
            title: String(s?.title || '').trim(), artist: String(s?.artist || '').trim(),
            videoId: /^[\w-]{11}$/.test(s?.videoId || '') ? s.videoId : extractID(s?.videoId || s?.url),
        }));
    } else {
        rows = text.split(/\n+/).filter((l) => l.trim()).map((l) => ({
            title: l.replace(/https?:\/\/\S+/g, '').replace(/^[\s,|-]+|[\s,|-]+$/g, ''), artist: '', videoId: extractID(l),
        }));
    }
    const seen = new Set();
    const good = rows.filter((r) => r.videoId && !seen.has(r.videoId) && seen.add(r.videoId));
    return { good, skipped: rows.length - good.length };
}
