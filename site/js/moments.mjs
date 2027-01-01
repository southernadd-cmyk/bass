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

// A small journal of distinct, actually observed locations. A snapshot cut at
// an autosave time excludes places reached later; snapshots also accompany
// kept save files, so rewinding or starting again never imports later clues.
// Older saves without a notebook begin recording from the restored visit.
const LIMIT = 256;
export function locationsAt(records, time = Infinity) {
  const seen = new Set(), list = [];
  if (!Array.isArray(records)) return list;
  for (const r of records) {
    if (!Number.isSafeInteger(r?.place) || r.place < 0 || !Number.isFinite(r.at) || r.at < 0 || r.at > time || seen.has(r.place) || !Array.isArray(r.landmarks)) continue;
    const landmarks = landmarksFor(r.landmarks.map(name => ({ name })));
    if (!landmarks.length) continue;
    seen.add(r.place);
    list.push({ place: r.place, at: r.at, landmarks });
    if (list.length === LIMIT) break;
  }
  return list;
}
export function rememberLocation(records, place, landmarks, at) {
  if (records.length >= LIMIT || records.some(r => r.place === place)) return records;
  const added = locationsAt([{ place, landmarks, at }]);
  return added.length ? [...records, ...added] : records;
}
export const locationWords = r => `Near ${r.landmarks.join(' and ')}. A place you have already seen.`;
