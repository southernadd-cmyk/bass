// Beneath a Steel Sky for one or two switches: the choices beside the picture.
import { dialogueHistory, dialogueSave, savedDialogue } from './dialogue.mjs';
import * as E from './engine.mjs';
import { aim, BUTTONS, walkSpots } from './aim.mjs';
import { watch } from './awards.mjs';
import { helpLine, lessonLine, modeNote } from './controls.mjs';
import { landmarksFor, momentContext, momentWords, distinctMoments, locationsAt, rememberLocation, locationWords } from './moments.mjs';
const $ = id => document.getElementById(id), store = window.bassStore;
const saved = store.read('prefs') || {}, prefs = { music: 160, largeText: false, highContrast: false, highlight: 'yellow', lettering: 'game', ...saved.game };
const scanPrefs = { ...ScanCore.defaultPrefs(), ...saved.scan }, voice = { enabled: true, voiceName: null, voiceIndex: 0, rate: 1, pitch: 1, volume: 1, ...saved.voice };
const COLOURS = { yellow: '#ffd84d', cyan: '#5fe9ff', white: '#ffffff', pink: '#ff9ad5' };
const slots = { started: false, list: [], ...store.read('slots') }; // list: {id, at, place, own, landmarks?, action?}
slots.list = distinctMoments(slots.list);
// Observed places this session, plus the subset belonging to the last saved game.
// A restored moment carries its own notebook, rather than the future branch's.
let notebook = locationsAt(slots.notebook);
const savePrefs = () => store.write('prefs', { game: prefs, scan: scanPrefs, voice }), saveSlots = () => store.write('slots', slots);
const hasAwards = new Set(); let award = null; // award: the one just earned, shown for a while in place of the switch reminder
let view = null, touch = false, busyUntil = 0, display = {};

// Choices are not read out over the game's own voices, unless the player has just pressed a switch. The one missed is read afterwards.
let talking = false, quietSince = 0, owed = false, pressed = 0;
function say(text, done) { if (talking && Date.now() - pressed > 250) { owed = true; setTimeout(done, 0); } else { owed = false; speech.speak(text, done); } }
const offlineSpeech = () => new URLSearchParams(location.search).get('hubOffline') === '1' || navigator.onLine === false;
const speech = GameSpeech.createSpeech(voice, { synth: window.speechSynthesis, Utterance: window.SpeechSynthesisUtterance, setTimer: (f, ms) => setTimeout(f, ms), clearTimer: t => clearTimeout(t), announce: t => { $('announcer').textContent = t; }, offline: offlineSpeech });
const offlineNotice = () => !offlineSpeech() ? '' : speech.currentVoice() ? 'Offline choice speech uses a device voice. Original game dialogue is unchanged.' : 'Offline choice speech is unavailable. Text and original game dialogue remain available.';
const withOfflineNote = text => [text, offlineNotice()].filter(Boolean).join('\n');
function updateOfflineNotice() { if (view?.name === 'title' || view?.name === 'settings') { $('text').textContent = view.text = withOfflineNote(view.name === 'title' ? 'Revolution Software, 1994' : hub.embedded ? 'Switch, speech and display settings are in the hub.' : ''); revealChoice(); } }
window.speechSynthesis?.addEventListener?.('voiceschanged', updateOfflineNotice); addEventListener('online', updateOfflineNotice); addEventListener('offline', updateOfflineNotice);
const scan = ScanCore.createScanner({ prefs: scanPrefs, now: () => performance.now(), setTimer: (f, ms) => setTimeout(f, ms), clearTimer: t => clearTimeout(t), speak: say, say: t => speech.speak(t), render, isHidden: () => document.hidden });
const hub = HubBridge.createBridge(window, scanPrefs, voice, { onSettings() { scan.prefsChanged({ fromHub: true }); help(); }, onDisplay(d) { display = d; look(); }, onAwards(ids) { for (const id of ids) hasAwards.add(id); } });

/* ---- drawing ---- */
const shown = () => ({ ...prefs, ...display });
// Keep the selected button fully visible when it wraps or the choice column
// needs vertical reflow. Scroll ONLY the side panel, never the stage or Hub.
function revealChoice() {
  const b = $('menu').querySelector('.sel'); if (!b) return;
  const side = $('side'), bounds = side.getBoundingClientRect(), r = b.getBoundingClientRect();
  const top = bounds.top + side.clientTop + 4, bottom = bounds.top + side.clientTop + side.clientHeight - 4;
  if (r.top < top || r.height > bottom - top) side.scrollTop += r.top - top;
  else if (r.bottom > bottom) side.scrollTop += r.bottom - bottom;
}
addEventListener('resize', revealChoice); document.fonts?.ready.then(revealChoice);
if (typeof ResizeObserver === 'function') {
  const observer = new ResizeObserver(revealChoice);
  for (const id of ['side', 'title', 'text', 'said', 'bar', 'menu', 'help']) observer.observe($(id));
}
function look() { const d = shown(); document.body.classList.toggle('large', !!d.largeText); document.body.classList.toggle('contrast', !!d.highContrast); document.body.classList.toggle('steel', d.lettering !== 'plain'); document.documentElement.style.setProperty('--mark', COLOURS[d.highlight] || COLOURS.yellow); help(); mark(); revealChoice(); }
const setup = () => ({ auto: scanPrefs.mode === 'auto', brake: scanPrefs.brake, parking: scanPrefs.parking, touch });
function help() { const s = scan.state; $('help').classList.toggle('won', !!award); $('help').textContent = award ? `Achievement: ${award}` : helpLine(setup(), { parked: s.parked, braked: s.braked }); }
function render(s) {
  const id = s.items[s.index]?.id; for (const b of $('menu').children) b.classList.toggle('sel', b.dataset.id === String(id));
  mark(); help(); revealChoice();
}
function mark() { // the highlight on the picture itself
  const it = scan.state.items[scan.state.index], r = it?.rect?.(), m = $('mark'); m.hidden = !r; if (!r) return;
  const box = $('stage').getBoundingClientRect(), a = E.toPage(Math.max(0, r.x), Math.max(0, r.y)), b = E.toPage(Math.min(320, r.x + r.w), Math.min(200, r.y + r.h));
  Object.assign(m.style, { left: `${a.x - box.left - 4}px`, top: `${a.y - box.top - 4}px`, width: `${b.x - a.x + 8}px`, height: `${b.y - a.y + 8}px` });
}
const PAGE = 7;
// v: { name, title, text, items(), quiet, say, live }. Long lists are shown a page at a time.
// The announcer is a live region, and what it last said stays in the page's text after the
// speech ends. Clear it as a screen opens so a finished screen's words ("Loading…") stop being
// read out; the new screen's own announcement, if it has one, follows immediately.
function open(v, { keepId = null, page = 0, say = v.say ?? null } = {}) { view = v; v.page = page; draw(); $('side').scrollTop = 0; $('announcer').textContent = ''; scan.open(v.shown, { keepId, say: v.quiet ? null : say }); }
// What a list was made from. It is noted when the list is drawn, so any later change is seen, however soon it comes.
const picture = (k = kind()) => `${k}|${k === 'play' ? things().map(i => i.id + i.label).join() : k === 'talk' ? E.scene(E.snapshot()).map(i => i.id + i.name).join() : ''}`;
function refresh() { draw(); scan.update(view.shown); }
function draw() {
  if (view.live) view.sig = picture();
  const all = view.items(), tail = all.filter(i => i.tail), list = all.filter(i => !i.tail), room = PAGE - tail.length;
  const pages = list.length <= room ? 1 : Math.ceil(list.length / (room - 1)); view.page = Math.min(view.page, pages - 1);
  view.shown = pages === 1 ? all : [...list.slice(view.page * (room - 1), (view.page + 1) * (room - 1)), { id: 'more', label: 'More', activate: () => { view.page = (view.page + 1) % pages; draw(); $('side').scrollTop = 0; scan.open(view.shown, { say: `Page ${view.page + 1} of ${pages}` }); } }, ...tail];
  if (view.quiet) for (const i of view.shown) i.quiet = true;
  $('title').textContent = view.title; $('text').textContent = view.text || '';
  $('menu').replaceChildren(...view.shown.map(i => {
    const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.dataset.id = i.id; b.setAttribute('aria-label', i.ariaLabel || i.label);
    const l = document.createElement('b'); l.textContent = i.label; b.append(l);
    if (i.note) { const n = document.createElement('small'); n.textContent = i.note; b.append(n); }
    if (i.line) { const c = document.createElement('canvas'); c.width = i.line.w * 3; c.height = i.line.h * 3; E.crop(i.line, c); b.append(c); }
    b.addEventListener('click', () => { if (!followDeath() && view.shown.includes(i)) i.activate(); }); return b;
  }));
}

/* ---- what is in the picture ---- */
const third = (n, words) => words[n < .36 ? 0 : n < .64 ? 1 : 2];
function named(items) {
  const count = {}; for (const i of items) count[i.name.trim()] = (count[i.name.trim()] || 0) + 1;
  const used = {};
  return items.map(i => { const n = i.name.trim(), c = E.middle(i); let label = count[n] > 1 ? `${n}, ${third(c.x / 320, ['left', 'middle', 'right'])}` : n; used[label] = (used[label] || 0) + 1; if (used[label] > 1) label += ` ${used[label]}`; return { ...i, label }; });
}
// Only what can be clicked: not things outside the picture, or behind a closed door. Someone walking past hides a thing for a moment, so wait before dropping it.
const lastClear = new Map(); let clearIn = null;
const things = () => {
  const s = E.snapshot(); if (!s) return []; if (clearIn !== s.screen) { clearIn = s.screen; lastClear.clear(); }
  const now = Date.now(), all = E.scene(s).map(i => BUTTONS[i.id] ? { ...i, name: BUTTONS[i.id], button: true } : i).filter(i => i.name.trim());
  return named(all.filter(i => { if (aim(s.items, i)) lastClear.set(i.id, now); return now - (lastClear.get(i.id) ?? 0) < 2000; }));
};
const find = id => E.snapshot()?.items.find(i => i.id === id);
const rectOf = id => () => { const i = find(id); return i && i.y > -4 ? i : null; };
const isWay = n => /^(exit|door|stairs|lift|elevator|walkway|ladder)\b/i.test(n);
const isDead = s => !!s && s.items.some(i => i.name === 'Restore game') && s.items.some(i => i.name === 'Restart');
// The engine stops while it waits for part of the game to download: say so, rather than offer choices that cannot work.
const pieces = window.bassPieces;
let started = false; // the picture has begun
const isLoading = () => !started || !!pieces.waiting && Date.now() - pieces.waiting > 900;
const kind = () => { const s = E.snapshot(); return isLoading() ? 'loading' : !s || !s.items.length ? 'busy' : isDead(s) ? 'dead' : s.mode === 5 ? 'talk' : 'play'; };
// The engine's own Restore game/Restart hotspots are positive evidence of death.
// Do not guess from cutscenes or sprite positions. Clear any in-flight press
// before changing a live scene list; it must not select a rewind by accident.
function followDeath(k = kind()) {
  if (k !== 'dead' || !['play', 'thing', 'walk', 'grid', 'carry', 'item', 'on', 'talk', 'busy'].includes(view?.name)) return false;
  scan.clearKeys(); resume(); return true;
}

// Runs something in the game. The highlight waits, so that it does not talk over what happens.
let missed = false, keep = null, lastChoice = null; // keep: where the highlight returns to, after a button is pressed
async function doing(text, f, { rest = 1600, now = '', choice = '' } = {}) {
  const place = E.snapshot()?.screen;
  busyUntil = Infinity; speech.cancel(); open({ name: 'doing', title: text, text: now, quiet: true, items: () => [] });
  missed = false; try { await f(); if (choice && !missed && Number.isInteger(place)) lastChoice = { place, label: choice, at: Date.now() }; } catch (e) { console.warn(e); }
  if (missed) { busyUntil = 0; return note('Not there now', 'It has moved or is hidden. Try again.', resume); }
  busyUntil = Date.now() + rest;
}
const clickOn = async (id, button) => { if (await E.clickThing(id, button)) return true; missed = true; return false; };

const isKeypad = () => E.snapshot()?.screen === 101; // nothing to do there but press the numbers
const back = (to, keepId) => ({ id: 'back', label: 'Back', tail: true, activate: () => to(keepId) });
const root = (keepId, page = 0) => open({
  name: 'play', live: true, title: 'What now?', items: () => isKeypad() ? [...things().sort((a, b) => (a.id === 122) - (b.id === 122) || a.id - b.id).map(i => ({ id: `t${i.id}`, label: i.label, rect: rectOf(i.id), activate: () => i.button ? press(i) : thing(i) })),
    { id: 'menu', label: 'Menu', tail: true, activate: () => menu() }] : [
    ...things().map(i => ({ id: `t${i.id}`, label: i.label, rect: rectOf(i.id), activate: () => i.button ? press(i) : thing(i) })),
    { id: 'carry', label: 'Things I carry', tail: true, activate: () => carry() },
    { id: 'walk', label: 'Walk or point', tail: true, activate: () => walk() },
    { id: 'menu', label: 'Menu', tail: true, activate: () => menu() },
  ],
}, { keepId: typeof keepId === 'string' ? keepId : null, page });
const press = i => { keep = { id: `t${i.id}`, page: view.page }; doing(i.label, () => clickOn(i.id, E.LOOK), { rest: 200, now: 'Pressed.' }); };
function thing(i) {
  const rect = rectOf(i.id), here = () => thing(i);
  open({ name: 'thing', title: i.label, items: () => [
    { id: 'act', label: isWay(i.name) ? 'Go or open' : 'Use, take or talk', rect, activate: () => doing(i.label, () => clickOn(i.id, E.ACT), { now: isWay(i.name) ? 'Foster is going there.' : 'Foster is trying it.', choice: `${isWay(i.name) ? 'Go or open' : 'Use, take or talk'}: ${i.label}` }) },
    { id: 'look', label: 'Look at it', rect, activate: () => doing(i.label, () => clickOn(i.id, E.LOOK), { now: 'Foster is taking a look.', choice: `Look at ${i.label}` }) },
    { id: 'with', label: 'Use something I carry on it', rect, activate: () => carry({ on: i, from: here }) },
    back(root, `t${i.id}`),
  ] });
}
async function carry({ on = null, from = root } = {}) {
  await doing('Things I carry', E.openStrip, { rest: 0 }); busyUntil = Infinity;
  const leave = async () => { await doing('Back', E.closeStrip, { rest: 0 }); from('carry'); };
  if (!E.stripOpen(E.snapshot())) { busyUntil = 0; return root(); }
  const list = () => named(E.carried(E.snapshot())), use = (item, target) => doing(`${item.label} on ${target.label}`, async () => {
    if (!await clickOn(item.id, E.ACT)) return; await new Promise(r => setTimeout(r, 500)); await clickOn(target.id, E.LOOK);
  }, { now: 'Foster is trying it.', choice: `Use ${item.label} on ${target.label}` });
  const targets = item => open({ name: 'on', title: `Use ${item.label} on`, items: () => [
    ...list().filter(i => i.id !== item.id).map(i => ({ id: `c${i.id}`, label: i.label, note: 'I carry this', rect: rectOf(i.id), activate: () => use(item, i) })),
    ...things().map(i => ({ id: `t${i.id}`, label: i.label, rect: rectOf(i.id), activate: () => use(item, i) })), back(() => show()),
  ] });
  const one = item => open({ name: 'item', title: item.label, items: () => [
    { id: 'use', label: 'Use it on something', rect: rectOf(item.id), activate: () => targets(item) },
    { id: 'look', label: 'Look at it', rect: rectOf(item.id), activate: () => doing(item.label, () => clickOn(item.id, E.LOOK), { rest: 2500, now: 'Foster is taking a look.', choice: `Look at ${item.label}` }) }, back(() => show(`c${item.id}`)),
  ] });
  const show = keepId => open({ name: 'carry', title: on ? `Use what on ${on.label}?` : 'Things I carry', items: () => [
    ...list().map(i => ({ id: `c${i.id}`, label: i.label, rect: rectOf(i.id), activate: () => on ? use(i, on) : one(i) })),
    ...(list().length >= 11 ? [{ id: 'turn', label: 'More things', activate: async () => { await E.turnStrip(false); show(); } }] : []),
    { id: 'back', label: 'Back', tail: true, activate: leave },
  ] }, { keepId: keepId || null });
  show();
}
function walk() {
  const spots = walkSpots(E.snapshot()?.items ?? []);
  open({ name: 'walk', title: 'Walk or point', items: () => [
    ...spots.map(s => ({ id: s.id, label: s.label, rect: () => ({ x: s.x - 9, y: s.y - 9, w: 18, h: 18 }), activate: () => doing(s.label, () => E.click(s.x, s.y, E.LOOK), { rest: 600 }) })),
    { id: 'grid', label: 'Point anywhere', tail: true, activate: rows }, back(root, 'walk'),
  ] });
}
// Pointing: a row, a square in it, then what to do there. "Closer" splits the square again.
function rows() { open({ name: 'grid', title: 'Which row?', items: () => [...Array(6)].map((_, r) => ({ id: `r${r}`, label: `Row ${r + 1}`, rect: () => ({ x: 0, y: r * 200 / 6, w: 320, h: 200 / 6 }), activate: () => squares({ x: 0, y: r * 200 / 6, w: 320, h: 200 / 6 }) })).concat(back(walk)) }); }
function squares(row) {
  const pick = half => open({ name: 'grid', title: 'Which square?', items: () => [...Array(5)].map((_, c) => { const q = { x: half * 160 + c * 32, y: row.y, w: 32, h: row.h }; return { id: `q${half}${c}`, label: `Square ${half * 5 + c + 1}`, rect: () => q, activate: () => spot(q, () => pick(half)) }; }).concat(
    { id: 'half', label: half ? 'Left half' : 'Right half', activate: () => pick(1 - half) }, back(rows)) }); pick(0);
}
function spot(q, from) {
  const c = E.middle(q), rect = () => q, go = b => () => doing('There', () => E.click(c.x, c.y, b));
  open({ name: 'grid', title: 'What there?', items: () => [
    { id: 'go', label: 'Walk there, or look', rect, activate: go(E.LOOK) }, { id: 'act', label: 'Use, take or talk', rect, activate: go(E.ACT) },
    ...(q.w > 12 ? [{ id: 'near', label: 'Closer', rect, activate: () => open({ name: 'grid', title: 'Which part?', items: () => ['Top left', 'Top right', 'Bottom left', 'Bottom right'].map((label, k) => { const p = { x: q.x + (k % 2) * q.w / 2, y: q.y + (k >> 1) * q.h / 2, w: q.w / 2, h: q.h / 2 }; return { id: `p${k}`, label, rect: () => p, activate: () => spot(p, () => spot(q, from)) }; }).concat(back(() => spot(q, from))) }) }] : []),
    back(from),
  ] });
}
/* ---- conversation, scenes, and dying ---- */
const dialogue = dialogueHistory();
function repeatItem(done) {
  return dialogue.available ? [{ id: 'dialogue', label: 'Repeat last line', tail: true,
    activate: () => review(dialogue.snapshot(), 0, done) }] : [];
}
// Hold a stable page even if more dialogue arrives while reading.
function review(lines, index, done) {
  const read = n => review(lines, n, done), text = lines[index];
  const title = index === 0 ? 'Last line' : 'Earlier dialogue';
  const page = title + ' (' + (index + 1) + ' of ' + lines.length + ')';
  const defer = talking;
  open({ name: 'dialogue', title: page, text, say: defer ? null : text, deferred: defer, items: () => [
    { id: 'again', label: 'Read again', activate: () => read(index) },
    ...(index + 1 < lines.length ? [{ id: 'older', label: 'Earlier line', activate: () => read(index + 1) }] : []),
    ...(index > 0 ? [{ id: 'newer', label: 'Later line', activate: () => read(index - 1) }] : []),
    back(done),
  ] });
}
function talk() {
  const lines = E.scene(E.snapshot());
  open({ name: 'talk', live: true, title: 'What do you say?', items: () => [...lines.map((i, n) => ({ id: `s${i.id}`, label: i.name.trim() || `Line ${n + 1}`, line: i.name.trim() ? null : { x: 0, y: i.y, w: 200, h: i.h }, rect: () => i, activate: () => doing('…', () => clickOn(i.id, E.LOOK), { rest: 900 }) })), ...repeatItem(resume)] }, { say: `What do you say? ${lines.length} choices.` });
}
const busy = () => open({ name: 'busy', live: true, title: 'Watch and listen', quiet: true, items: () => [
  { id: 'line', label: 'Skip this line', activate: E.skipLine }, { id: 'scene', label: 'Skip this scene', note: 'Works in the opening film', activate: E.skipScene }, { id: 'menu', label: 'Menu', activate: () => menu() } ] });
const LOADING = 'The first time takes longest: it is a big game.';
const loading = () => open({ name: 'loading', live: true, title: 'Loading', text: started ? 'Fetching the next part of the game.' : LOADING, say: started ? 'Loading the next part.' : `Loading. ${LOADING}`, items: () => hub.embedded ? [{ id: 'exit', label: 'Exit game', quiet: true, activate: () => started ? leaveGame() : sure('Exit the game?', () => hub.exit(), resume) }] : [] });
const failed = m => { busyUntil = Infinity; open({ name: 'fail', title: m, text: 'Your last save is safe.', say: m, items: () => [{ id: 'retry', label: 'Try again', activate: () => restart(slots.started) }, ...exitItem()] }); };
function bar() {
  const on = view.name === 'loading' && !started; $('bar').hidden = !on; if (on) $('bar').firstElementChild.style.width = `${Math.round(pieces.part * 100)}%`;
  if (view.name === 'loading' && pieces.waiting && Date.now() - pieces.waiting > 30000) $('text').textContent = 'Still loading. The connection is slow.';
}
const dead = () => open({ name: 'dead', live: true, title: 'That went badly', text: 'Go back and try something else.', say: 'That went badly. Go back and try something else.', items: () => [
  ...goBackItems(4), { id: 'again', label: 'Start the game again', tail: true, activate: () => sure('Start again?', () => restart(false), dead) }, ...exitItem() ] });

/* ---- saving and going back ---- */
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'less than a minute ago' : m === 1 ? '1 minute ago' : m < 60 ? `${m} minutes ago` : m < 1440 ? `${Math.round(m / 60)} hours ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }); };
const MOMENTS = 8, OWN = 5;
let lastAuto = 0, lastKept = 0, lastPlace = null, momentScene = null, restoringMoment = false;
// Do not label a save from a scene entered after the engine wrote it. The
// moment must have been observed before the autosave timestamp. Unknown or
// legacy moments keep their old elapsed-time and place fallback.
function observeMomentScene() {
  const s = E.snapshot();
  if (kind() !== 'play' || !Number.isInteger(s?.screen)) { momentScene = null; return; }
  const place = s.screen, landmarks = landmarksFor(things());
  if (momentScene?.place !== place) momentScene = { place, since: Date.now(), landmarks };
  else if (!momentScene.landmarks.length && landmarks.length) momentScene = { place, since: Date.now(), landmarks };
  // Only a real, settled play screen whose choices have been presented can
  // contribute a landmark. Not a cutscene, a keypad, dialogue or loading.
  if (!document.hidden && view.name === 'play' && place !== 101 && view.sig === picture('play')) notebook = rememberLocation(notebook, place, landmarks, Date.now());
}
function rememberSavedContext(t) {
  if (!t || kind() === 'dead') return;
  const recorded = locationsAt(notebook, t);
  const spoken = dialogueSave(t, dialogue.snapshot(t));
  if (JSON.stringify(recorded) !== JSON.stringify(slots.notebook) || JSON.stringify(spoken) !== JSON.stringify(slots.dialogue)) { slots.notebook = recorded; slots.dialogue = spoken; saveSlots(); }
}
// Keeps a copy of the automatic save on reaching a new place, and once a minute.
function keepMoments() {
  if (restoringMoment) return; // do not attach the live branch to a save being restored
  const t = E.autosaveTime(); if (!t || t === lastAuto) return; const first = !lastAuto; lastAuto = t; if (kind() === 'dead') return;
  // Notebook entries are durable only up to the actual autosave timestamp.
  rememberSavedContext(t);
  if (!slots.started) { slots.started = true; saveSlots(); }
  const place = E.snapshot()?.screen ?? null; if (first && slots.list.some(s => !s.own) && Date.now() - lastKept < 60000) return;
  if (place === lastPlace && Date.now() - lastKept < 60000) return;
  put({ place, own: false }); lastPlace = place; lastKept = Date.now();
}
function put({ place, own }) {
  const context = momentContext(momentScene, lastChoice, E.autosaveTime(), place);
  const limit = own ? OWN : MOMENTS, same = slots.list.filter(s => s.own === own).sort((a, b) => a.at - b.at), id = same.length >= limit ? same[0].id : [...Array(limit)].map((_, i) => `${own ? 'own' : 'auto'}${i}`).find(i => !same.some(s => s.id === i));
  const t = E.autosaveTime(), spoken = dialogue.snapshot(t), keptAt = E.keep(id);
  slots.notebook = locationsAt(notebook, t); slots.dialogue = dialogueSave(t, spoken);
  slots.list = slots.list.filter(s => s.id !== id).concat({ id, at: Date.now(), place, own, ...context, notebook: slots.notebook, dialogue: dialogueSave(keptAt, spoken) }); saveSlots();
}
const goBackItems = n => {
  const list = distinctMoments(slots.list).filter(s => E.isKept(s.id)).sort((a, b) => b.at - a.at).slice(0, n);
  return list.map((s, i) => ({ id: s.id, ...momentWords(s, i, ago(s.at), list.length), activate: () => doing('Going back', async () => { restoringMoment = true; const spoken = savedDialogue(s.dialogue, E.keptTime(s.id)); let at; try { at = await E.useKept(s.id); } catch (e) { restoringMoment = false; console.warn(e); note('Could not go back', 'Your earlier save is still kept. Try again.', menu); return; } notebook = slots.notebook = locationsAt(s.notebook); slots.dialogue = dialogueSave(at, spoken); saveSlots(); restart(true); }, { rest: 1e6 }) }));
};
function restart(load) { try { sessionStorage.setItem('bass-start', load ? 'load' : 'new'); } catch { /* the title screen opens instead */ } location.hash = ''; location.reload(); }
function saveNow() {
  return doing('Saving', async () => {
    const ok = kind() === 'play' && await E.nextAutosave(); if (ok) { put({ place: E.snapshot()?.screen ?? null, own: true }); await E.flush(); }
    note(ok ? 'Saved' : 'Not saved', ok ? 'You can come back to this moment from Go back, in the menu.' : 'The game cannot save just now. Try again when you can move.', () => menu());
  }, { rest: 0 });
}
const sure = (title, yes, no) => open({ name: 'sure', title, say: title, items: () => [{ id: 'no', label: 'No', activate: () => no() }, { id: 'yes', label: 'Yes', activate: yes }] });
const note = (title, text, next) => open({ name: 'note', title, text, say: `${title}. ${text}`, items: () => [{ id: 'ok', label: 'Carry on', activate: () => next() }] });
// Frozen, read-only pages: no world action, pointer movement or save. The names
// come from the visited screen and are landmarks, not inferred room names.
function visited(from, entries = locationsAt(notebook).reverse(), index = 0) {
  const title = entries.length ? `Visited places (${index + 1} of ${entries.length})` : 'Visited places';
  const text = entries.length ? locationWords(entries[index]) : 'No places recorded yet. Only places you have already seen are added.';
  const defer = talking;
  open({ name: 'notebook', title, text, say: defer ? null : `${title}. ${text}`, deferred: defer, items: () => [
    ...(entries.length ? [{ id: 'again', label: 'Read again', activate: () => visited(from, entries, index) }] : []),
    ...(index + 1 < entries.length ? [{ id: 'older', label: 'Earlier place', activate: () => visited(from, entries, index + 1) }] : []),
    ...(index > 0 ? [{ id: 'newer', label: 'Later place', activate: () => visited(from, entries, index - 1) }] : []),
    back(from),
  ] });
}
const exitItem = () => hub.embedded ? [{ id: 'exit', label: 'Exit game', tail: true, activate: () => leaveGame() }] : [];
const leaveGame = () => sure('Exit the game?', () => doing('Saving and closing', async () => { if (kind() === 'play' && await E.nextAutosave(E.AUTOSAVE_SECONDS * 1000 + 2000)) rememberSavedContext(E.autosaveTime()); if (E.isRunning()) await E.flush().catch(() => {}); hub.exit(); }, { rest: 1e6 }), () => menu());
const resume = () => { busyUntil = 0; const k = keep; keep = null; if (k && kind() === 'play') return root(k.id, k.page); ({ play: root, talk, dead, busy, loading })[kind()](); };
const menu = keepId => open({ name: 'menu', title: 'Menu', items: () => [
  { id: 'resume', label: 'Back to the game', activate: resume }, ...(store.canSave ? [{ id: 'save', label: 'Save', activate: saveNow }] : []),
  ...repeatItem(() => menu('dialogue')),
  { id: 'goback', label: 'Go back', note: 'To an earlier moment', activate: () => open({ name: 'goback', title: 'Go back to when?', items: () => [...goBackItems(13), back(menu, 'goback')] }) },
  { id: 'notebook', label: 'Visited places', note: `${notebook.length} recorded`, speak: `Visited places. ${notebook.length} recorded.`, ariaLabel: `Visited places. ${notebook.length} recorded.`, activate: () => visited(() => menu('notebook')) },
  { id: 'how', label: 'How to play', activate: () => how(() => menu('how')) }, { id: 'set', label: 'Settings', activate: () => settings(() => menu('set')) }, ...exitItem(),
] }, { keepId: typeof keepId === 'string' ? keepId : null });

/* ---- title, help and settings ---- */
const carryOn = () => begin(true);
const title = keepId => { pieces.prepare(slots.started, true); open({ name: 'title', title: 'Beneath a Steel Sky', text: withOfflineNote('Revolution Software, 1994'), items: () => [
  ...(slots.started ? [{ id: 'on', label: 'Carry on', activate: carryOn }] : []),
  { id: 'new', label: 'New game', activate: () => slots.started ? sure('Start a new game?', () => begin(false), title) : begin(false) },
  { id: 'how', label: 'How to play', activate: () => how(() => title('how')) }, { id: 'set', label: 'Settings', activate: () => settings(() => title('set')) },
  { id: 'about', label: 'About', activate: () => note('About', 'Beneath a Steel Sky is © Revolution Software Ltd, who released it as freeware. This is the original, unmodified CD game.\n\nIt runs on ScummVM, free software under the GNU General Public License. The full credits and licences are on the credits page of this site.', () => title('about')) },
  ...(hub.embedded ? [{ id: 'exit', label: 'Exit game', activate: () => hub.exit() }] : []),
] }, { keepId: typeof keepId === 'string' ? keepId : null }); };
function how(next) {
  const pages = [lessonLine(setup(), shown().highlight), 'You are Robert Foster. Choose a thing in the picture, then choose to use it, look at it, or use something you carry on it.', 'When people talk, the choices wait. When it is your turn to speak, choose a line.', 'Foster can die. The game saves by itself, and Go back takes you to an earlier moment.'];
  const page = n => open({ name: 'how', title: 'How to play', text: pages[n], say: pages[n], items: () => [{ id: 'next', label: n < pages.length - 1 ? 'Next' : 'Done', activate: () => n < pages.length - 1 ? page(n + 1) : next() }] }); page(0);
}
function settings(next) {
  const cycle = (list, v) => list[(list.indexOf(v) + 1) % list.length], MUSIC = [160, 70, 0];
  const row = (id, label, value, change) => ({ id, label: `${label}: ${value()}`, activate: () => { change(); savePrefs(); look(); const s = { id, label: `${label}: ${value()}` }; draw(); scan.update(view.shown, { focusId: id, say: s.label }); } });
  open({ name: 'settings', title: 'Settings', text: withOfflineNote(hub.embedded ? 'Switch, speech and display settings are in the hub.' : ''), items: () => [
    row('music', 'Music', () => ['Normal', 'Quiet', 'Off'][MUSIC.indexOf(prefs.music)] || 'Normal', () => { prefs.music = cycle(MUSIC, prefs.music); }),
    row('lettering', 'Lettering', () => prefs.lettering === 'plain' ? 'Plain' : 'Game', () => { prefs.lettering = prefs.lettering === 'plain' ? 'game' : 'plain'; }),
    ...(hub.embedded ? [] : [
      row('mode', 'Switches', () => scanPrefs.mode === 'auto' ? 'One' : 'Two', () => { scanPrefs.mode = scanPrefs.mode === 'auto' ? 'manual' : 'auto'; scan.prefsChanged(); }),
      row('speed', 'Highlight moves every', () => `${scanPrefs.interval / 1000} seconds`, () => { scanPrefs.interval = cycle(ScanCore.INTERVALS, scanPrefs.interval); }),
      row('speech', 'Read choices aloud', () => voice.enabled ? 'On' : 'Off', () => { voice.enabled = !voice.enabled; }),
      row('large', 'Large words', () => prefs.largeText ? 'On' : 'Off', () => { prefs.largeText = !prefs.largeText; }),
      row('contrast', 'High contrast', () => prefs.highContrast ? 'On' : 'Off', () => { prefs.highContrast = !prefs.highContrast; }),
      row('colour', 'Highlight', () => prefs.highlight, () => { prefs.highlight = cycle(Object.keys(COLOURS), prefs.highlight); }),
    ]),
    { id: 'back', label: 'Back', tail: true, note: E.isRunning() ? 'Music changes next time you start' : '', activate: next },
  ] });
}
function begin(load) {
  const previousDialogue = slots.dialogue;
  $('game').dataset.view = 'play'; if (!load) { slots.list = slots.list.filter(s => s.own && s.id !== 'before'); slots.list.push({ id: 'before', at: Date.now(), place: null, own: true, notebook: locationsAt(slots.notebook) }); notebook = slots.notebook = []; slots.dialogue = null; saveSlots(); }
  busyUntil = Infinity; started = false; loading();
  pieces.prepare(load); E.start({ load: load && store.canSave, music: prefs.music, onStatus: () => {}, onFail: failed, onSavesReady(at, before) {
    // The engine has populated its file store but not yet begun speaking.
    // New game starts with no history; its "before" copy keeps the old one
    // only if we can match that dialogue to the source file.
    lastAuto = at;
    const spoken = savedDialogue(previousDialogue, at);
    if (load && store.canSave) dialogue.restore(spoken, at);
    else if (before) {
      const record = slots.list.find(s => s.id === 'before');
      if (record) { record.dialogue = dialogueSave(before, spoken); saveSlots(); }
    }
  } });
  const ready = setInterval(() => { bar(); if (E.snapshot() || pieces.first && !pieces.waiting && E.pictureShowing()) { clearInterval(ready); started = true; bar(); busyUntil = 0; } }, 200);
}

/* ---- following the game ---- */
let was = '', since = 0, asked = 0;
// With the newer engine the page knows when a voice is speaking and what it says: the words are shown large, and the highlight waits.
function listen() {
  const s = E.snapshot(), now = !!s?.talking, t = Date.now(); if (now) { $('said').textContent = s.said || ''; quietSince = t; }
  const hadLines = dialogue.available;
  dialogue.observe(s, !document.hidden);
  if (!hadLines && dialogue.available && ['talk', 'menu'].includes(view.name)) refresh();
  if (now === talking || !now && t - quietSince < 700) return; talking = now; $('said').hidden = !now; // a short gap between two lines does not count
  if (now) { speech.cancel(); scan.hold(); return; }
  const item = scan.state.items[scan.state.index], go = () => { if (!talking) scan.release(); };
  if (['dialogue', 'notebook'].includes(view.name) && view.deferred) {
    view.deferred = false; owed = false; speech.speak(view.name === 'notebook' ? `${view.title}. ${view.text}` : view.text, go); return;
  }
  if (owed && item && !item.quiet) { owed = false; speech.speak(item.speak || item.label, go); } else go();
}
setInterval(() => {
  if (!E.isRunning() || view.name === 'fail') return; if (pieces.failed) return failed('The game could not be downloaded.'); bar(); if (started) pieces.keepAll();
  if (!restoringMoment && store.canSave && Date.now() - asked > E.AUTOSAVE_SECONDS * 1000) { asked = Date.now(); E.askForSave(); }
  try { observeMomentScene(); if (store.canSave) keepMoments(); } catch (e) { console.warn(e); }
  mark();
  listen();
  const k = kind(); if (followDeath(k)) return;
  const sig = picture(k);
  if (sig !== was) { was = sig; since = Date.now(); }
  if (Date.now() < busyUntil || Date.now() - since < (k === 'busy' ? 700 : 350)) return;
  const free = view.live || view.name === 'doing' || view.name === 'loading';
  // Another scene, a conversation or a death interrupts whatever list is open, except the menus.
  if (free ? view.name !== k : k !== 'play' && ['thing', 'walk', 'grid', 'carry', 'item', 'on'].includes(view.name)) return resume();
  if (view.live && view.sig !== sig) { if (k === 'talk') talk(); else refresh(); }
}, 200);

/* ---- achievements: only the hub keeps them ---- */
if (hub.embedded) fetch('hub.config.json').then(r => r.json()).then(m => {
  let wait = 0;
  watch(window, id => {
    hub.award(id); if (hasAwards.has(id)) return; hasAwards.add(id);
    award = m.achievements.find(a => a.id === id)?.title ?? null; help(); clearTimeout(wait); wait = setTimeout(() => { award = null; help(); }, 8000);
  });
}).catch(e => console.warn(e));

/* ---- switches ---- */
const editable = e => e.target instanceof HTMLElement && e.target.matches('input,select');
for (const [type, f] of [['keydown', e => scan.keyDown(e.code, e.repeat)], ['keyup', e => scan.keyUp(e.code)]]) window.addEventListener(type, e => { if (editable(e) || !['Space', 'Enter', 'NumpadEnter'].includes(e.code)) return; e.preventDefault(); e.stopImmediatePropagation(); touch = false; pressed = Date.now(); E.wakeSound(); if (!followDeath()) f(e); help(); }, true);
window.addEventListener('pointerdown', e => { E.wakeSound(); if (e.pointerType === 'touch') { touch = true; help(); } }, true);
window.addEventListener('blur', () => scan.clearKeys()); document.addEventListener('visibilitychange', () => scan.visibility()); window.addEventListener('resize', mark);
$('canvas').addEventListener('contextmenu', e => e.preventDefault());

hub.start(); display = hub.display; look();
let go = null; try { go = sessionStorage.getItem('bass-start'); sessionStorage.removeItem('bass-start'); } catch { /* no session storage */ }
if (go) begin(go === 'load'); else title();
window.bassTest = { E, scan, get view() { return view; }, kind, slots, get notebook() { return notebook; }, dialogue };
