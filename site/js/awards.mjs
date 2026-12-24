// Achievements for the hub. Each is recognised from what the engine tells the page: the room Foster is in, who is there, or a line being spoken.
// The titles and descriptions are in hub.config.json, in the same order. scripts/check-awards.mjs tries every one against the game's own data.
const from = (a, b) => s => s.screen >= a && s.screen <= b, there = id => s => s.items.some(i => i.id === id), line = text => s => s.said === text;
export const JOEY = 1, KEN = 20911; // the engine's own numbers for them
export const AWARDS = [
  { id: 'fire-exit', story: true, when: from(1, 1) },
  { id: 'good-as-new', story: true, when: there(JOEY) },
  { id: 'fresh-air', story: true, when: from(5, 18) },
  { id: 'clocking-on', when: from(12, 12) },
  { id: 'handle-with-care', when: from(17, 17) },
  { id: 'going-down', story: true, when: from(19, 27) },
  { id: 'nosing-around', when: from(22, 22) },
  { id: 'hole-in-the-head', when: line('You now have a Schriebmann port.') },
  { id: 'jacked-in', when: from(90, 96) },
  { id: 'down-to-earth', story: true, when: from(30, 34) },
  { id: 'dog-paddle', when: line('Poor Spunky is in the LAKE!') },
  { id: 'order-order', when: from(42, 42) },
  { id: 'members-only', story: true, when: from(36, 36) },
  { id: 'mind-the-gap', story: true, when: from(44, 66) },
  { id: 'crystal-clear', when: from(96, 96) },
  { id: 'its-alive', story: true, when: from(67, 80) },
  { id: 'best-body-yet', story: true, when: there(KEN) },
  { id: 'family-reunion', story: true, when: from(81, 81) },
  { id: 'clear-skies', when: line('Goodbye, friends... and THANKS!') },
  { id: 'long-live-linc', when: line('I am LINC.') },
];
// Those marked story always come one after another. Someone carrying on from an older save has done the ones before.
export function earned(s) {
  if (!s || !Array.isArray(s.items)) return [];
  const now = AWARDS.filter(a => (s.items.length || s.said) && a.when(s)), last = Math.max(-1, ...now.filter(a => a.story).map(a => AWARDS.indexOf(a)));
  return AWARDS.filter((a, i) => now.includes(a) || a.story && i < last).map(a => a.id);
}
// Looks at every change the engine reports, so that a short line is not missed. tell(id) is called once for each.
export function watch(win, tell) {
  const told = new Set(); let now = win.__skyHotspots;
  const look = () => { try { for (const id of earned(now)) if (!told.has(id)) { told.add(id); tell(id); } } catch (e) { console.warn(e); } };
  Object.defineProperty(win, '__skyHotspots', { configurable: true, get: () => now, set: v => { now = v; look(); } }); look();
}
