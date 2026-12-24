// The TV. Exactly one tab per room runs this: it owns the player, moves the queue along and
// writes what's playing. Playback never waits for the network; writes follow in the background.
import { orderQueue, position, average, singerKey, clock, uid } from './logic.js';
import { loadPlayerApi } from './youtube.js';
import { $, el, float, toast } from './ui.js';

const UP_NEXT_SECS = 5;
const RATING_SECS = 12;
const REVEAL_SECS = 3;

export function createStage({ room, hostId, onTakenOver, onOrder, onSkipped }) {
    let S = null, Q = null;
    let phase = 'lobby';            // lobby | between | playing
    let now = null;
    let between = null;             // { rating, revealed, endsAt, total, song }
    let player = null, played = false, watchdog = 0, retried = null;
    let lastCommand = null, dead = false, volume = null;
    const started = new Set();      // guards against a song coming back before its delete lands
    const seenReactions = {};
    const root = $('#stage');

    const save = (f) => Promise.resolve(room.update(f)).catch((e) => {
        console.error(e);
        toast('Couldn’t update the party. Check the connection.', { error: true });
    });
    const order = () => orderQueue((Q || []).filter((q) => !started.has(q.id)), S || {});

    // ---------- player ----------
    const ready = loadPlayerApi().then((YT) => new Promise((resolve) => {
        if (dead) return;
        player = new YT.Player('player', {
            width: '100%', height: '100%',
            playerVars: { autoplay: 1, controls: 1, rel: 0, playsinline: 1, iv_load_policy: 3, origin: location.origin },
            events: { onReady: () => resolve(), onStateChange, onError },
        });
    }));
    ready.catch(() => {
        root.dataset.problem = '1';
        toast('YouTube’s player didn’t load. Check the connection and reload.', { error: true, stay: true });
    });

    async function load(song, at = 0) {
        await ready;
        if (dead || now?.id !== song.id) return;
        played = false;
        player.loadVideoById({ videoId: song.videoId, startSeconds: at });
        setVolume(S.volume);
        clearTimeout(watchdog);
        // Browsers block sound until someone touches the page, e.g. after a refresh. Once they have,
        // leave the player uncovered: a slow start may be an ad with its own Skip button.
        if (navigator.userActivation?.hasBeenActive) return;
        watchdog = setTimeout(() => { if (phase === 'playing' && !played) $('#tap-to-play').hidden = false; }, navigator.userActivation ? 1500 : 8000);
    }

    function onStateChange({ data }) {
        if (phase !== 'playing') return;
        const P = window.YT.PlayerState;
        if (data === P.PLAYING) { played = true; $('#tap-to-play').hidden = true; reportPlay('playing'); }
        if (data === P.PAUSED) reportPlay('paused');
        if (data === P.ENDED) songOver();
        drawBar();
    }

    // 100: gone or private. 101 and 150: the owner blocks other sites. The rest are player trouble.
    function onError({ data: code }) {
        if (phase !== 'playing' || !now) return;
        const blocked = [100, 101, 150].includes(code);
        if (!blocked && retried !== now.id) { retried = now.id; return void load(now, pos()); }
        const notice = { id: uid(), to: now.userId || null, title: now.name, videoId: now.videoId, blocked, code };
        save({ notice });
        onSkipped(notice);
        goBetween({ rating: false });
    }

    function setVolume(v) {
        if (v == null || !player?.setVolume) return;
        if (v !== volume) { player.setVolume(v); volume = v; }
    }

    const pos = () => player?.getCurrentTime?.() || 0;
    function reportPlay(state) {
        const play = { state, pos: pos(), at: Date.now(), dur: player.getDuration?.() || now?.dur || 0 };
        const old = S.play;
        if (old && old.state === state && old.dur === play.dur && Math.abs(position(old) - play.pos) < 3) return;
        S.play = play;
        save({ play });
    }

    // ---------- running order ----------
    function startSong(song) {
        phase = 'playing'; now = song; between = null;
        started.add(song.id);
        const { id, name, videoId, userName = '', userId = '', dur = 0 } = song;
        const fields = {
            status: 'playing', now: { id, name, videoId, userName, userId, dur }, votes: {},
            play: { state: 'playing', pos: 0, at: Date.now(), dur },
            sang: { ...S.sang, [singerKey(song)]: Date.now() },
        };
        Object.assign(S, fields);
        Promise.resolve(room.start(id, fields)).catch((e) => { console.error(e); toast('Couldn’t update the party. Check the connection.', { error: true }); });
        load(song);
        changed();
    }

    function songOver() {
        rememberPos(true);
        goBetween({ rating: !room.solo && S.rate !== false });
    }

    function goBetween({ rating }) {
        clearTimeout(watchdog);
        $('#tap-to-play').hidden = true;
        player?.stopVideo?.();
        const total = rating ? RATING_SECS : UP_NEXT_SECS;
        if (!rating && (S.held || !order().length)) return goLobby();
        phase = 'between';
        between = { rating, revealed: false, endsAt: Date.now() + total * 1000, total, song: now };
        const fields = rating ? { status: 'voting', votes: {}, play: null } : { status: 'between', now: null, play: null, votes: {} };
        Object.assign(S, fields);
        if (!rating) now = null;
        save(fields);
        changed();
    }

    function finishBetween(rush) {
        const b = between;
        if (b.rating && !b.revealed) {
            const { count, avg } = average(S.votes);
            b.revealed = true;
            if (count) {
                const score = Math.round(avg * 10) / 10;
                S.scores = [...(S.scores || []), { name: b.song.userName, song: b.song.name, score, at: Date.now() }]
                    .sort((x, y) => y.score - x.score || x.at - y.at).slice(0, 10);
                b.score = score;
                save({ scores: S.scores, status: 'between', now: null });
                now = null;
                if (!rush) { b.total = REVEAL_SECS; b.endsAt = Date.now() + REVEAL_SECS * 1000; return changed(); }
            }
        }
        const next = !S.held && order()[0];
        if (next) startSong(next); else goLobby();
    }

    function goLobby() {
        phase = 'lobby'; now = null; between = null;
        player?.stopVideo?.();
        const fields = { status: 'lobby', now: null, play: null };
        const stale = S.status !== 'lobby' || S.now;
        Object.assign(S, fields);
        if (stale) save(fields);
        changed();
    }

    // The single place that decides whether something should start by itself
    function evaluate() {
        if (phase === 'lobby' && !S.held && order().length) goBetween({ rating: false });
        else if (phase === 'between' && !between.rating && (S.held || !order().length)) goLobby();
    }

    function run(type, songId) {
        // Commands name the song they were meant for, so two people skipping at once skip one song
        const current = phase === 'playing' && now?.id === songId;
        if (type === 'pause' && current) player?.pauseVideo?.();
        if (type === 'play' && current) player?.playVideo?.();
        if (type === 'restart' && current) { player?.seekTo?.(0, true); player?.playVideo?.(); setTimeout(() => phase === 'playing' && reportPlay('playing'), 600); }
        if (type === 'skip' && current) goBetween({ rating: false });
        if (type === 'go' && phase === 'between') finishBetween(true);
        if (type === 'break') { S.held = true; save({ held: true }); goLobby(); }
        if (type === 'resume') { S.held = false; save({ held: false }); evaluate(); changed(); }
    }

    // ---------- incoming ----------
    function onSession(s) {
        if (dead) return;
        const first = !S;
        if (!first && s.hostId && s.hostId !== hostId) { destroy(); return onTakenOver(); }
        // This tab decides these; ignore echoes of its own older writes
        const own = first ? {} : { status: S.status, now: S.now, play: S.play, scores: S.scores, sang: S.sang, held: S.held };
        const votes = !first && S.status !== 'voting' ? S.votes : s.votes;
        S = { ...s, ...own, votes };
        if (first) {
            lastCommand = s.command?.id;
            Object.entries(s.reactions || {}).forEach(([k, r]) => { seenReactions[k] = r?.id; });
            restore();
        }
        if (s.command && typeof s.command === 'object' && s.command.id !== lastCommand) { lastCommand = s.command.id; run(s.command.type, s.command.song); }
        Object.entries(s.reactions || {}).forEach(([k, r]) => {
            if (!r || seenReactions[k] === r.id) return;
            seenReactions[k] = r.id;
            Object.entries(r.e || {}).forEach(([emoji, n]) => float(root, emoji, Math.min(n, 8)));
        });
        setVolume(s.volume);
        if (Q) evaluate();
        draw();
    }

    function onQueue(q) {
        if (dead) return;
        Q = q;
        if (S) { evaluate(); draw(); }
    }

    // Pick up where this TV left off after a refresh
    function restore() {
        const n = S.now;
        const fresh = S.play && Date.now() - S.play.at < 3 * 3600e3;
        if (S.status !== 'playing' || !n?.videoId || !fresh) return void goLobby();
        phase = 'playing'; now = n; started.add(n.id);
        let at = position({ ...S.play, state: 'paused' });
        try { const p = JSON.parse(localStorage.getItem('mk-pos')); if (p?.id === n.id) at = p.pos; } catch (e) { /* start of song */ }
        load(n, Math.max(0, at - 1));
    }
    function rememberPos(clear) {
        try { if (clear) localStorage.removeItem('mk-pos'); else localStorage.setItem('mk-pos', JSON.stringify({ id: now.id, pos: pos() })); } catch (e) { /* fine */ }
    }

    // ---------- drawing ----------
    const changed = () => { draw(); onOrder?.(); };

    function draw() {
        if (!S) return;
        root.dataset.view = phase;
        if (phase === 'lobby') drawLobby();
        if (phase === 'between') drawBetween();
        drawBar();
    }

    function drawLobby() {
        const waiting = order().length;
        $('#lobby-title').textContent = S.held ? 'On a break' : room.solo ? 'Add a song to start' : 'Scan to add a song';
        $('#lobby-resume').hidden = !S.held;
        $('#lobby-resume').textContent = waiting ? `Carry on with ${waiting} ${waiting === 1 ? 'song' : 'songs'} waiting` : 'Carry on';
        const best = (S.scores || []).slice(0, 5);
        $('#best').hidden = !best.length;
        $('#best-list').replaceChildren(...best.map((b) => el('li', {}, el('b', {}, b.score.toFixed(1)), el('span', {}, el('strong', {}, b.name), ` ${b.song}`))));
    }

    function drawBetween() {
        const b = between, next = !S.held && order()[0];
        const { count, avg } = average(S.votes);
        $('#rating').hidden = !b.rating;
        if (b.rating) {
            $('#rating-who').textContent = b.revealed ? `${b.song.userName} scored` : `How was ${b.song.userName}?`;
            $('#rating-num').textContent = b.revealed && b.score ? b.score.toFixed(1) : count ? avg.toFixed(1) : '–';
            $('#rating-stars').style.setProperty('--p', `${((b.score || avg) / 5) * 100}%`);
            $('#rating-count').textContent = count ? `${count} ${count === 1 ? 'vote' : 'votes'}` : 'Rate it on your phone';
        }
        $('#upnext').hidden = !next;
        if (next) {
            $('#upnext-label').textContent = b.rating ? 'Up next' : 'Get ready';
            $('#upnext-who').textContent = next.userName || next.name;
            $('#upnext-song').textContent = next.userName ? next.name : '';
        }
        $('#between-go').textContent = next ? 'Start now' : 'Done';
        root.classList.toggle('no-next', !next);
    }

    function drawBar() {
        const on = phase === 'playing' && now;
        $('#bar').hidden = !on;
        if (!on) return;
        const d = player?.getDuration?.() || now.dur || 0, p = pos();
        $('#bar-title').textContent = now.name;
        $('#bar-title').style.setProperty('--p', d ? `${(p / d) * 100}%` : '0%');
        $('#bar-who').textContent = now.userName || '';
        $('#bar-time').textContent = d ? `${clock(p)} / ${clock(d)}` : '';
        const next = order()[0];
        $('#bar-next').textContent = next ? `Next: ${next.userName ? `${next.userName}, ` : ''}${next.name}` : '';
        // In the last 20 seconds, call the next singer up
        root.classList.toggle('ending', !!(next && d && d - p < 20));
        const paused = player?.getPlayerState?.() === 2;
        $('#btn-pause').setAttribute('aria-label', paused ? 'Play' : 'Pause');
        $('#btn-pause').dataset.icon = paused ? 'play' : 'pause';
    }

    let beat = 0;
    const ticker = setInterval(() => {
        if (!S) return;
        if (phase === 'between') {
            const left = between.endsAt - Date.now();
            $('#upnext-song').style.setProperty('--p', `${(1 - left / (between.total * 1000)) * 100}%`);
            $('#between-count').textContent = Math.max(0, Math.ceil(left / 1000));
            if (left <= 0) finishBetween();
        }
        if (++beat % 4 === 0) drawBar();
        if (beat % 20 === 0 && phase === 'playing' && played) {
            rememberPos();
            const st = player.getPlayerState?.();
            if (st === 1) reportPlay('playing');   // no-op unless someone dragged the scrubber
        }
    }, 250);
    const heart = room.solo ? 0 : setInterval(() => S && save({ hostSeen: Date.now() }), 60e3);

    // ---------- controls on this screen ----------
    const abort = new AbortController();
    const on = (sel, fn) => $(sel).addEventListener('click', fn, { signal: abort.signal });
    const togglePause = () => run(player?.getPlayerState?.() === 2 ? 'play' : 'pause', now?.id);
    on('#btn-pause', togglePause);
    on('#btn-restart', () => run('restart', now?.id));
    on('#btn-skip', () => run('skip', now?.id));
    on('#between-go', () => run('go'));
    on('#lobby-resume', () => run('resume'));
    on('#tap-to-play', () => { $('#tap-to-play').hidden = true; player?.playVideo?.(); });
    document.addEventListener('keydown', (e) => {
        if (e.target.closest('input, textarea, button, a, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === ' ') { e.preventDefault(); if (phase === 'between') run('go'); else togglePause(); }
        if (e.key.toLowerCase() === 'n') run('skip', now?.id);
        if (e.key.toLowerCase() === 'f') $('#btn-full').click();
    }, { signal: abort.signal });

    addEventListener('pagehide', () => { if (phase === 'playing' && played) rememberPos(); }, { signal: abort.signal });

    // Keep the TV awake
    let lock = null;
    const stayAwake = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch (e) { /* not allowed */ } };
    stayAwake();
    document.addEventListener('visibilitychange', stayAwake, { signal: abort.signal });

    function destroy() {
        dead = true;
        clearInterval(ticker); clearInterval(heart); clearTimeout(watchdog);
        abort.abort(); lock?.release?.();
        try { player?.destroy?.(); } catch (e) { /* already gone */ }
    }

    return {
        onSession, onQueue, run, destroy,
        // The app draws the queue from the TV's own view, which is ahead of the database
        view: () => ({ session: S, order: S ? order() : [], remaining: phase === 'playing' ? Math.max(0, (player?.getDuration?.() || now?.dur || 0) - pos()) : 0 }),
    };
}
