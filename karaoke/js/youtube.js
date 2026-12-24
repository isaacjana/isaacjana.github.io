// YouTube lookups. The Data API gives search, durations and "can this be embedded", but it has a
// small daily quota and can be switched off, so every caller must cope with `null` (= unavailable).
import { parseDuration, tidyTitle } from './logic.js';

const KEY = 'AIzaSyCk6mub0hDCzJ5iDmV-61v3WLSHMC51JP4';
const API = 'https://www.googleapis.com/youtube/v3/';

async function api(path, params) {
    const res = await fetch(`${API}${path}?${new URLSearchParams({ ...params, key: KEY })}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`YouTube API ${res.status}`);
    return res.json();
}

const toSong = (v) => ({
    videoId: v.id, title: tidyTitle(v.snippet.title), artist: v.snippet.channelTitle || '',
    dur: parseDuration(v.contentDetails?.duration), embeddable: v.status?.embeddable !== false, checked: true,
});

// Up to 50 ids per call. Map of id -> song, or null when the API is unavailable.
export async function lookupMany(ids) {
    const out = new Map();
    try {
        for (let i = 0; i < ids.length; i += 50) {
            const d = await api('videos', { part: 'snippet,status,contentDetails', id: ids.slice(i, i + 50).join(','), maxResults: 50 });
            (d.items || []).forEach((v) => out.set(v.id, toSong(v)));
        }
        return out;
    } catch (e) { console.warn(e); return null; }
}

export const BLOCKED = 'The owner doesn’t allow this video to play outside YouTube.';
export const MISSING = 'That video doesn’t exist or is private.';

// YouTube's public oEmbed answers 401 when the owner has switched off playing on other sites.
// No key, no quota. { ok, title, artist } | { error } | {} when it can't be reached.
export async function check(videoId) {
    try {
        const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + videoId)}`, { signal: AbortSignal.timeout(4000) });
        if (r.status === 401 || r.status === 403) return { error: BLOCKED };
        if (r.status === 400 || r.status === 404) return { error: MISSING };
        if (!r.ok) return {};
        const d = await r.json();
        return { ok: true, title: tidyTitle(d.title), artist: d.author_name || '' };
    } catch (e) { console.warn(e); return {}; }
}

// { song } | { error } for one pasted link
export async function lookup(videoId) {
    const [found, c] = await Promise.all([lookupMany([videoId]), check(videoId)]);
    const v = found?.get(videoId);
    if (c.error) return { error: c.error, title: v?.title };
    if (found && !v && !c.ok) return { error: MISSING };
    if (v && !v.embeddable) return { error: BLOCKED, title: v.title };
    return { song: { videoId, title: v?.title || c.title || 'YouTube song', artist: v?.artist || c.artist || '', dur: v?.dur || 0, checked: !!(v || c.ok) } };
}

export const karaokeTerm = (t) => (/karaoke|minus one|instrumental|lirik|lyrics/i.test(t) ? t : `${t} karaoke`);

// Songs that are allowed to play here, or null when search is unavailable.
// Results are remembered for the session because each search is expensive.
export async function searchYouTube(term) {
    const q = karaokeTerm(term.trim().toLowerCase());
    const cacheKey = 'mk-yt:' + q;
    try { const hit = sessionStorage.getItem(cacheKey); if (hit) return JSON.parse(hit); } catch (e) { /* no cache */ }
    try {
        const d = await api('search', { part: 'id', type: 'video', videoEmbeddable: 'true', maxResults: 12, q });
        const ids = (d.items || []).map((i) => i.id.videoId).filter(Boolean);
        const found = ids.length ? await lookupMany(ids) : new Map();
        if (!found) return null;
        const songs = ids.map((id) => found.get(id)).filter((s) => s && s.embeddable);
        try { sessionStorage.setItem(cacheKey, JSON.stringify(songs)); } catch (e) { /* full */ }
        return songs;
    } catch (e) { console.warn(e); return null; }
}

let playerApi;
export function loadPlayerApi() {
    return playerApi ||= new Promise((resolve, reject) => {
        if (window.YT?.Player) return resolve(window.YT);
        window.onYouTubeIframeAPIReady = () => resolve(window.YT);
        const s = document.createElement('script');
        s.src = 'https://www.youtube.com/iframe_api';
        s.onerror = () => { playerApi = null; reject(new Error('Could not load the YouTube player')); };
        document.head.appendChild(s);
    });
}
