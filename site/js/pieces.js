// The big game file (sky.dsk) comes in 5 MB pieces. Each is kept on the device once downloaded, shared by every player,
// so later visits and new places do not wait for the network. If the browser refuses the space, the game still plays.
(function () {
  'use strict';
  const offline = new URLSearchParams(location.search).get('hubOffline') === '1';
  const FILE = 'data/games/sky-cd/sky.dsk', SIZE = 72429382, PIECE = 5242880, STORE = 'bass-cd-1', WASM = 11014502, TRIES = 7;
  const real = window.fetch.bind(window), url = new URL(FILE, new URL('./', location.href)).href, going = new Map(), held = new Map(), store = !offline && 'caches' in window ? caches.open(STORE).catch(() => null) : Promise.resolve(null);
  // waiting: when the engine began waiting for a piece, or 0. first: the first piece has arrived. part: 0 to 1, for the first loading bar.
  const state = window.bassPieces = { waiting: 0, first: false, engine: 0, piece: 0, get part() { return Math.min(1, .4 * this.engine + .6 * this.piece); }, failed: false, keepAll, prepare, program };
  const key = (a, b) => `${url}?bytes=${a}-${b}`;
  async function download(a, b, progress, signal) {
    for (let t = 1; ; t++) try {
      const r = await real(url, { headers: { Range: `bytes=${a}-${b}` }, signal }); if (r.status !== 206) { r.body?.cancel(); throw Error(`status ${r.status}`); }
      const parts = [], reader = r.body.getReader(); let n = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; progress?.(n / (b - a + 1)); }
      if (n !== b - a + 1) throw Error('cut short'); return new Blob(parts);
    } catch (e) { if (t === TRIES || signal?.aborted) throw e; await new Promise(ok => setTimeout(ok, Math.min(5000, 1000 * t))); }
  }
  // Explicit Hub snapshots contain the original bytes in bounded pieces. They
  // are verified on installation; no whole DSK or second legacy cache is kept.
  // Support arbitrary valid ranges as well as the engine's usual 5 MiB pieces.
  async function snapshotRange(a, b, progress, signal) {
    const blobs = [];
    let received = 0;
    for (let i = Math.floor(a / PIECE); i <= Math.floor(b / PIECE); i++) {
      const first = i * PIECE, end = Math.min(first + PIECE, SIZE);
      const r = await real('data/games/sky-cd/offline-piece-' + String(i).padStart(2, '0') + '.bin', { signal });
      if (!r.ok) throw Error('Offline game piece unavailable');
      const blob = await r.blob();
      if (blob.size !== end - first) throw Error('Offline game piece cut short');
      const part = blob.slice(Math.max(0, a - first), Math.min(end, b + 1) - first);
      blobs.push(part); received += part.size; progress?.(received / (b - a + 1));
    }
    if (received !== b - a + 1) throw Error('Invalid offline range');
    return new Blob(blobs);
  }
  // One piece: from the device, from a download already going, or from the network.
  function piece(a, b, progress, signal) {
    const k = key(a, b); if (held.has(k)) { const p = held.get(k); held.delete(k); return p; } if (going.has(k)) return going.get(k);
    const p = (async () => {
      if (offline) return { blob: await snapshotRange(a, b, progress, signal), kept: true };
      const c = await store, had = await c?.match(k).catch(() => null);
      if (had) { const blob = await had.blob(); if (blob.size === b - a + 1) return { blob, kept: true }; }
      const blob = await download(a, b, progress, signal); let kept = false;
      try { if (c) { await c.put(k, new Response(blob)); kept = true; } } catch { /* no space */ }
      return { blob, kept };
    })().finally(() => going.delete(k));
    going.set(k, p); return p;
  }
  // Answers the engine's request for part of the big file.
  state.serve = async range => {
    const m = /^bytes=(\d+)-(\d+)$/.exec(range || ''); if (!m) return null; const a = +m[1], b = Math.min(+m[2], SIZE - 1);
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || a > b) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${SIZE}` } });
    state.waiting = Date.now(); if (ahead && ahead.k !== key(a, b)) ahead.stop.abort(); // the game's own needs come first
    try {
      const { blob } = await piece(a, b, n => { state.piece = Math.max(state.piece, n); }); state.first = true; state.piece = 1; state.failed = false;
      return new Response(blob, { status: 206, headers: { 'Content-Length': String(blob.size), 'Content-Range': `bytes ${a}-${b}/${SIZE}`, 'Accept-Ranges': 'bytes', 'Content-Type': 'application/octet-stream' } });
    } catch (e) { state.failed = true; throw e; } finally { state.waiting = 0; }
  };
  // The engine program itself, counted for the loading bar as it streams in.
  // It is taken from the network as fast as it comes, even before the engine is ready to read it.
  const countEngine = r => {
    if (!r.ok) throw Error(`status ${r.status}`); if (!r.body) return r; let n = 0;
    return new Response(r.body.pipeThrough(new TransformStream({ transform(v, c) { n += v.length; state.engine = Math.min(1, n / WASM); c.enqueue(v); }, flush() { state.engine = 1; } }, undefined, { highWaterMark: Infinity })), { status: r.status, headers: { 'Content-Type': 'application/wasm' } });
  };
  const fetchProgram = () => real('scummvm.wasm', { credentials: 'same-origin' }).then(countEngine);
  let early = null, prepared = new Set();
  // The engine program for the engine's own request: the early download if there is one, or a new one.
  function program() { const p = early; early = null; return p ? p.catch(fetchProgram) : fetchProgram(); }
  // Downloads what the game needs first, all at once: the engine and the first piece, and the piece Carry on needs.
  // The title screen calls this too, for a head start, but not on a data-saving connection. If it fails, the game asks again itself.
  function prepare(carryOn, title) {
    if (title && navigator.connection?.saveData) return;
    if (!prepared.has('program')) { prepared.add('program'); early = fetchProgram(); early.catch(() => {}); real('scummvm.js').then(r => r.blob()).catch(() => {}); }
    for (const i of carryOn ? [0, 10] : [0]) {
      if (prepared.has(i)) continue; prepared.add(i); const a = i * PIECE, b = a + PIECE - 1, k = key(a, b);
      const p = piece(a, b, i ? null : n => { state.piece = Math.max(state.piece, n); }); held.set(k, p); p.catch(() => { if (held.get(k) === p) held.delete(k); });
    }
  }
  // Once the opening film has begun, the rest is fetched quietly, one piece at a time, stopping whenever the game needs another.
  // Piece 10 comes early because Carry on needs it. Not on a data-saving connection.
  const FIRST = [0, 1, 10], order = [...FIRST, ...[...Array(Math.ceil(SIZE / PIECE)).keys()].filter(n => !FIRST.includes(n))], pause = ms => new Promise(ok => setTimeout(ok, ms));
  let started = false, ahead = null;
  async function keepAll() {
    if (offline || started || navigator.connection?.saveData) return; started = true; const c = await store; if (!c) return;
    for (let i = 0; i < order.length;) {
      while (state.waiting) await pause(250);
      const a = order[i] * PIECE, b = Math.min(a + PIECE, SIZE) - 1, k = key(a, b), stop = new AbortController();
      try { if (!await c.match(k)) { ahead = { k, stop }; if (!(await piece(a, b, null, stop.signal)).kept) return; } i++; }
      catch { if (!stop.signal.aborted) return; } finally { ahead = null; }
      await pause(250);
    }
  }
})();
