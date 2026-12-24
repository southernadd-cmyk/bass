// Every instruction that names a switch, worded for this player's own setup. No screen code.
// The hub turns a player's chosen keys or clicks into Space and Enter before a game sees them, so
// the game has to look up what the player really presses.
const usable = id => typeof id === 'string' && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(id);
export function keyName(id) { // the same names the hub uses
  if (/^Mouse(Left|Middle|Right)$/.test(id)) return `${id.slice(5)} click`;
  return id.replace(/^(?:Key|Digit)(?=.$)/, '').replace(/^Arrow(\w+)$/, '$1 arrow').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/^./, c => c.toUpperCase());
}
// The names of the two switches. On the hub: the player's choice, or plain words if it cannot be read.
export function switchNames(embedded, read) {
  if (!embedded) return { next: 'Space', select: 'Enter' };
  try {
    const p = JSON.parse(read());
    if (p && typeof p === 'object') {
      if (p.nextKey === undefined && p.selectKey === undefined) return { next: 'Space', select: 'Enter' };
      if (usable(p.nextKey) && usable(p.selectKey) && p.nextKey !== p.selectKey) return { next: keyName(p.nextKey), select: keyName(p.selectKey) };
    }
  } catch { /* not readable: use the plain words */ }
  return { next: 'Your move switch', select: 'Your select switch' };
}
const inside = n => / click$|^Your /.test(n) ? n[0].toLowerCase() + n.slice(1) : n; // part-way through a sentence
const press = n => / click$/.test(n) ? inside(n) : `press ${inside(n)}`;
const cap = t => t[0].toUpperCase() + t.slice(1);

// c: { auto, brake, parking, touch, next, select }
export function helpLine(c, { parked = false, braked = false } = {}) {
  if (c.touch) return 'Tap what you want.';
  if (!c.auto) return `${c.next}: next. Hold ${inside(c.next)}: go back. ${c.select}: choose.`;
  if (parked) return `Parked. ${c.select}: start the highlight moving.`;
  if (braked) return `Paused. ${c.next} again: carry on. ${c.select}: choose.`;
  return `${c.select}: choose.${c.brake ? ` ${c.next}: pause.` : ''}`;
}
export function lessonLine(c, colour = 'yellow') {
  if (c.touch) return 'Tap a choice beside the picture, or tap the picture itself.';
  if (!c.auto) return `${c.next} moves the ${colour} highlight. ${c.select} chooses. Hold ${inside(c.next)} to go back.`;
  const start = c.parking !== 'off' ? `${cap(press(c.select))} to start the ${colour} highlight moving. When it is on what you want, ${press(c.select)} again.`
    : `The ${colour} highlight moves by itself. When it is on what you want, ${press(c.select)}.`;
  return `${start}${c.brake ? ` ${c.next} pauses it.` : ''}`;
}
export const modeNote = c => c.auto ? 'The highlight moves by itself' : `${c.next} moves, ${inside(c.select)} chooses`;
