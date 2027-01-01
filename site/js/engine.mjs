// Everything that touches ScummVM: starting it, what is on screen, clicks, and save files.
import { aim } from './aim.mjs';
const canvas = document.getElementById('canvas'), wait = ms => new Promise(r => setTimeout(r, ms));
const HOME = '/home/web_user', SAVES = `${HOME}/saves`, AUTO = `${SAVES}/SKY-VM.000`, KEPT = `${HOME}/kept`;
export const AUTOSAVE_SECONDS = 8;
let FS = null, running = false;
export const isRunning = () => running;
export const snapshot = () => { const s = window.__skyHotspots; return s && Array.isArray(s.items) ? s : null; };

// music: 0 to 255. load: carry on from the automatic save.
export function start({ load, music, onStatus, onFail, onSavesReady }) {
  const args = `--path=/data/games/sky-cd --language=en --subtitles --speech-volume=255 --sfx-volume=170 --music-volume=${music} ${load ? '--save-slot=0 ' : ''}sky:sky`;
  history.replaceState(null, '', `${location.pathname}${location.search}#${encodeURI(args)}`);
  // This web edition plays the original score through ScummVM's software synthesis.
  // Its Web MIDI probe otherwise awaits a SysEx hardware permission indefinitely in some
  // hub iframes, before reading the first scene. An empty hardware device list selects
  // the existing software fallback, without changing any volume or speech settings.
  window.midiOutputMap = new Map();
  window.Module = {
    canvas, preRun: [], postRun: [], print: (...a) => console.log(...a), printErr: (...a) => console.warn(...a),
    setStatus: t => t && onStatus(t), onRuntimeInitialized() {
      running = true; FS = window.FS || window.Module.FS;
      // Autosave often. The setting is written after the engine has read its files back, before it reads the setting.
      const sync = FS.syncfs;
      FS.syncfs = (populate, cb) => typeof populate !== 'boolean' || !populate ? sync.call(FS, populate, cb) : sync.call(FS, true, e => { FS.syncfs = sync; try { if (!e) { autosaveSetting(); const at = autosaveTime(); const before = !load && at ? keep('before') : 0; onSavesReady?.(at, before); } } catch (x) { console.warn(x); } cb(e); });
    },
    onAbort: () => onFail('The game stopped.'), onExit: () => onFail('The game has closed.'),
  };
  const s = document.createElement('script'); s.src = 'scummvm.js'; s.onerror = () => onFail('The game could not be downloaded.'); document.body.append(s);
}
function autosaveSetting() {
  const f = `${HOME}/scummvm.ini`; let t = ''; try { t = FS.readFile(f, { encoding: 'utf8' }); } catch { /* first visit */ }
  t = t.replace(/^autosave_period=.*\n?/gm, '');
  FS.writeFile(f, /^\[scummvm\]/m.test(t) ? t.replace(/^\[scummvm\]\s*?\n/m, m => `${m}autosave_period=${AUTOSAVE_SECONDS}\n`) : `[scummvm]\nautosave_period=${AUTOSAVE_SECONDS}\n${t}`);
}

/* ---- the picture: 320 by 200 game dots, drawn 4:3 in the middle of the canvas ---- */
export function toPage(x, y) {
  const r = canvas.getBoundingClientRect(), a = canvas.width / canvas.height || 4 / 3, w = Math.min(1, 4 / 3 / a), h = Math.min(1, a / (4 / 3));
  return { x: r.left + r.width * ((1 - w) / 2 + w * x / 320), y: r.top + r.height * ((1 - h) / 2 + h * y / 200) };
}
export function crop(rect, target) { // copies part of the picture into another canvas
  const a = canvas.width / canvas.height || 4 / 3, w = canvas.width * Math.min(1, 4 / 3 / a), h = canvas.height * Math.min(1, a / (4 / 3)), l = (canvas.width - w) / 2, t = (canvas.height - h) / 2;
  const g = target.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(canvas, l + rect.x / 320 * w, t + rect.y / 200 * h, rect.w / 320 * w, rect.h / 200 * h, 0, 0, target.width, target.height);
}
const small = Object.assign(document.createElement('canvas'), { width: 32, height: 20 });
export function pictureShowing() { // false while the picture is still all black
  if (!running) return false; crop({ x: 0, y: 0, w: 320, h: 200 }, small);
  const d = small.getContext('2d').getImageData(0, 0, 32, 20).data; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) return true; return false;
}
let at = { x: 160, y: 100 };
function pointer(type, button) {
  const p = toPage(at.x, at.y), o = { bubbles: true, cancelable: true, view: window, clientX: p.x, clientY: p.y, screenX: p.x, screenY: p.y, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  canvas.dispatchEvent(new PointerEvent(type, { ...o, button: type === 'pointermove' ? -1 : button, buttons: type === 'pointerdown' ? (button ? 2 : 1) : 0 }));
}
export async function point(x, y) {
  const from = { ...at }; for (let i = 1; i <= 6; i++) { at = { x: from.x + (x - from.x) * i / 6, y: from.y + (y - from.y) * i / 6 }; pointer('pointermove'); await wait(24); }
}
// In this game a left click looks, walks, or uses what is in hand; a right click acts: take, open, talk, pick up.
export const LOOK = 0, ACT = 2;
export async function click(x, y, button) { await point(x, y); for (const d of [1, 0]) { at = { x: x + d, y }; pointer('pointermove'); await wait(60); } pointer('pointerdown', button); await wait(140); pointer('pointerup', button); }
// Clicks a thing wherever it is now: people walk, so it is looked for again once the pointer is there. False if it has gone or is hidden.
export async function clickThing(id, button) {
  const where = () => { const s = snapshot(), i = s?.items.find(x => x.id === id); return i ? aim(s.items, i) : null; };
  const first = where(); if (!first) return false; await point(first.x, first.y); const p = where(); if (!p) return false; await click(p.x, p.y, button); return true;
}
export const middle = it => ({ x: Math.min(316, Math.max(4, it.x + it.w / 2)), y: Math.min(196, Math.max(2, it.y + it.h / 2)) });
export function key(k, code, keyCode) {
  for (const type of ['keydown', 'keyup']) { const e = new KeyboardEvent(type, { key: k, code, bubbles: true, cancelable: true }); for (const n of ['keyCode', 'which']) Object.defineProperty(e, n, { value: keyCode }); canvas.dispatchEvent(e); }
}
export const skipLine = () => key('.', 'Period', 190), skipScene = () => key('Escape', 'Escape', 27);
export function wakeSound() { for (const c of [window.Module?.SDL3?.audioContext, window.Module?.SDL2?.audioContext]) if (c?.state === 'suspended') c.resume().catch(() => {}); }

/* ---- the carried things: a strip that drops down when the pointer touches the top edge ---- */
const LEFT = 47, RIGHT = 48;
export const stripOpen = s => !!s && s.items.some(i => i.id === LEFT && i.y >= 0);
const cut = s => { const i = s.items.findIndex(x => x.id === LEFT); return i < 0 ? s.items.length : i; }; // the strip comes last in the list
export const carried = s => stripOpen(s) ? s.items.slice(cut(s)).filter(i => i.id !== LEFT && i.id !== RIGHT && i.x >= 24 && i.x < 288) : [];
export const scene = s => s ? s.items.slice(0, cut(s)) : [];
export async function openStrip() {
  if (!stripOpen(snapshot())) { await point(160, 60); await point(160, 0); }
  for (let i = 0; i < 30 && !stripOpen(snapshot()); i++) { at = { x: 160 + i % 2 * 2, y: 0 }; pointer('pointermove'); await wait(100); } // a last small move can be missed, so keep nudging
  await wait(250); return stripOpen(snapshot());
}
export const closeStrip = async () => { if (stripOpen(snapshot())) { await point(160, 110); await wait(500); } };
export async function turnStrip(back) { await clickThing(back ? LEFT : RIGHT, LOOK); await wait(500); }

/* ---- saves: copies of the engine's automatic save, kept beside it ---- */
const stat = f => { try { return FS.stat(f); } catch { return null; } };
const kept = id => `${KEPT}/${id}.sav`;
export const autosaveTime = () => { const s = FS && stat(AUTO); return s ? +s.mtime : 0; };
export function keep(id) { if (!stat(KEPT)) FS.mkdir(KEPT); FS.writeFile(kept(id), FS.readFile(AUTO)); return keptTime(id); }
export const isKept = id => !!stat(kept(id));
export const keptTime = id => +(stat(kept(id))?.mtime || 0);
export function drop(id) { if (isKept(id)) FS.unlink(kept(id)); }
export const flush = () => new Promise((ok, no) => FS.syncfs(false, e => e ? no(e) : ok()));
export async function useKept(id) {
  const data = FS.readFile(kept(id)), module = window.Module;
  // The old world must not autosave over the chosen rewind while IndexedDB
  // is still flushing. Pause the real engine until the caller reloads. The
  // retry also covers an already queued write or an engine without this hook.
  const paused = typeof module?.pauseMainLoop === 'function' && typeof module?.resumeMainLoop === 'function';
  if (paused) module.pauseMainLoop();
  window.__skySaveWanted = false;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      FS.writeFile(AUTO, data);
      const at = autosaveTime();
      await flush();
      const actual = FS.readFile(AUTO);
      if (autosaveTime() === at && actual.length === data.length && actual.every((v, i) => v === data[i])) return at;
    }
    throw Error('The automatic save changed while restoring the kept save.');
  } catch (e) {
    if (paused) module.resumeMainLoop();
    throw e;
  }
}
export const askForSave = () => { window.__skySaveWanted = true; }; // the engine saves as soon as the game allows it
export async function nextAutosave(ms = 14000) { const was = autosaveTime(); askForSave(); for (const end = Date.now() + ms; Date.now() < end;) { if (autosaveTime() > was) { await wait(300); return true; } await wait(200); } return false; }
