// Which things in the picture can be clicked, and exactly where. Positions are in game dots: 320 across, 200 down.
// The game takes the first thing in its list that covers the pointer, edges included. scripts/check-aim.mjs tries this on every room.
const covers = (i, x, y) => x >= i.x && x <= i.x + i.w && y >= i.y && y <= i.y + i.h;
export const isClear = (items, item, x, y) => items.find(i => covers(i, x, y))?.id === item.id;
// The part inside the picture, or null. Some floors reach thousands of dots below it, and things not in use are parked outside.
export function clip(i) {
  const l = Math.max(0, i.x), t = Math.max(0, i.y), r = Math.min(319, i.x + i.w), b = Math.min(199, i.y + i.h);
  return i.x >= 320 || i.y >= 200 || r < l || b < t ? null : { ...i, x: l, y: t, w: r - l, h: b - t };
}
const STEPS = [.5, .35, .65, .2, .8, .05, .95];
// A point that the game counts as this thing, near its middle if possible; null if it is all hidden or outside the picture.
export function aim(items, item, across = STEPS) {
  const c = clip(item); if (!c) return null; const top = Math.min(4, c.y + c.h), t = Math.max(top, c.y), h = c.y + c.h - t;
  for (const v of STEPS) for (const n of across) { const x = Math.round(c.x + c.w * n), y = Math.round(t + h * v); if (isClear(items, item, x, y)) return { x, y }; }
  if (across === STEPS) for (let y = t; y <= c.y + c.h; y++) for (let x = c.x; x <= c.x + c.w; x++) if (isClear(items, item, x, y)) return { x, y };
  return null;
}
// Controls that the game leaves without a name.
export const BUTTONS = { 24810: 'Information', 122: 'Cancel', ...Object.fromEntries([...Array(10)].map((_, n) => [123 + n, `Number ${n}`])) };
const STONES = Object.fromEntries([24586, 24592, 24593, 24594, 24595, 24596, 24597, 24598, 24599].map((id, n) => [id, `${['Front', 'Middle', 'Back'][Math.floor(n / 3)]} stone, ${['left', 'middle', 'right'][n % 3]}`]));
const third = (n, words) => words[n < .36 ? 0 : n < .64 ? 1 : 2];
// Places to walk to: three on a wide floor, one on a narrow one.
export function walkSpots(items) {
  const floors = items.filter(i => !i.name.trim() && !BUTTONS[i.id] && clip(i)), out = [], used = {};
  for (const f of floors) {
    const c = clip(f), wide = c.w >= 90 && !STONES[f.id];
    for (const n of wide ? [.12, .5, .88] : [.5]) {
      const p = aim(items, f, wide ? [n, n - .05, n + .05, n - .1, n + .1] : STEPS); if (!p) continue;
      const at = STONES[f.id] ? `Walk to ${STONES[f.id].toLowerCase()}` : `Walk ${third(p.x / 320, ['left', 'middle', 'right'])}${floors.length > 1 ? `, ${third(p.y / 200, ['top', 'halfway down', 'bottom'])}` : ''}`;
      used[at] = (used[at] || 0) + 1; out.push({ id: `w${f.id}-${n}`, ...p, label: used[at] > 1 ? `${at} ${used[at]}` : at });
    }
  }
  return out;
}
