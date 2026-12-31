// Save descriptions come only from the current, already encountered scene and
// choices the player actually made. They do not contain puzzle information.
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const short = (value, max) => { const s = clean(value); return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`; };
export function landmarksFor(items) {
  const names = [...new Set(items.filter(i => !i.button).map(i => short(i.name, 32)).filter(Boolean))];
  // Two landmarks are enough to distinguish the scene without a long scan label.
  return names.slice(0, 2);
}
export function momentContext(scene, choice, at, place) {
  if (!scene || scene.place !== place || scene.since > at) return {};
  const landmarks = scene.landmarks;
  const action = choice?.place === place && choice.at <= at && choice.at >= scene.since && choice.at >= at - 120000 ? short(choice.label, 56) : '';
  return { ...(landmarks.length ? { landmarks } : {}), ...(action ? { action } : {}) };
}
// A kept ID names a single file in the engine's save store. If old metadata
// refers to that ID more than once, only its latest metadata is truthful.
export function distinctMoments(list) {
  const newest = new Map();
  for (const slot of list) {
    const prior = newest.get(slot.id);
    if (!prior || slot.at >= prior.at) newest.set(slot.id, slot);
  }
  return [...newest.values()];
}
export function momentWords(slot, index, when, total = 1) {
  const type = slot.own ? 'My save' : index ? 'Go back further' : 'Go back';
  const landmarks = Array.isArray(slot.landmarks) ? landmarksFor(slot.landmarks.map(name => ({ name }))) : [];
  const where = landmarks.length ? `near ${landmarks.join(' and ')}` : slot.id === 'before' ? 'before starting a new game' : Number.isInteger(slot.place) ? `place ${slot.place}` : '';
  const label = where ? `${type}: ${where}` : type;
  const time = total > 1 ? `Moment ${index + 1} of ${total}. ${when}` : when;
  const action = short(slot.action, 56), note = action ? `${time}. Last choice: ${action}.` : time;
  return { label, note, speak: `${label}. ${note}`, ariaLabel: `${label}. ${note}` };
}
