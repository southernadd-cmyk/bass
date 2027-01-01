// Runs before the engine: whose saves these are, where the game's files are, and a readable picture.
(function () {
  'use strict';
  const store = window.bassStore = GameStore.createStore(GameStore.profileFrom(location.search, window), localStorage);
  // The engine keeps its files (saves and settings) in an IndexedDB database named after its home folder.
  // Each hub player gets their own (switch/docs/PROTOCOL.md). A broken player link gets one emptied at every start.
  const HOME = '/home/web_user', who = store.profile;
  const name = who.mode === 'profile' ? `switch-hub-save-v1:${who.id}:bass:files` : who.mode === 'standalone' ? HOME : 'bass-not-kept';
  const open = IDBFactory.prototype.open;
  if (who.mode === 'invalid') indexedDB.deleteDatabase(name);
  IDBFactory.prototype.open = function (db, ...rest) {
    if (db !== HOME) return open.call(this, db, ...rest);
    const r = open.call(this, name, ...rest);
    r.addEventListener('success', () => r.result.addEventListener('versionchange', () => r.result.close())); // the hub may clear this player
    return r;
  };
  // The engine asks for /data/...; on GitHub Pages the game lives in a folder.
  const base = new URL('./', location.href), real = window.fetch.bind(window);
  const pieces = window.bassPieces;
  const offline = new URLSearchParams(location.search).get('hubOffline') === '1';
  window.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, base), path = url.pathname.replace(/\/{2,}/g, '/');
    if (url.origin !== base.origin || !path.startsWith('/data/')) return /\/scummvm\.wasm$/.test(path) ? pieces.program() : real(input, init);
    // The Hub manifest does not accept archive extensions. Only the two
    // already-present ScummVM theme archives get exact byte aliases.
    const name = offline && /^\/data\/scumm(?:classic|modern)\.zip$/.test(path) ? path.replace(/\.zip$/, '.bin') : path;
    const to = new URL(name.slice(1) + url.search, base);
    if (/\/sky\.dsk$/.test(path)) { const range = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined)).get('Range'); if (/^bytes=\d+-\d+$/.test(range || '')) return pieces.serve(range); }
    return real(input instanceof Request ? new Request(to, input) : to.href, init);
  };
  // The picture has to stay readable, to show lines of conversation larger.
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, o) { return get.call(this, type, /webgl/.test(type) ? { ...o, preserveDrawingBuffer: true } : o); };
})();
