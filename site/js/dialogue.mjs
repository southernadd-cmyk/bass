// A snapshot is polled many times during a single utterance. Only record
// displayed subtitles, never reply buttons or stale idle text.
const LIMIT = 12;
const words = lines => Array.isArray(lines) ? lines.filter(s => typeof s === 'string' && s.trim()).slice(0, LIMIT) : [];
export function dialogueSave(at, lines) {
  return Number.isFinite(at) && at > 0 ? { at, lines: words(lines) } : null;
}
// Metadata belongs to a specific file timestamp. Missing or mismatched
// metadata is intentionally empty (legacy saves, interrupted writes).
export function savedDialogue(record, at) {
  return record && Number.isFinite(at) && at > 0 && record.at === at ? words(record.lines) : [];
}
export function dialogueHistory() {
  let lines = [];
  let lastCount = null, previous = '';
  return {
    observe(s, visible, at = Date.now()) {
      const text = s?.talking && typeof s.said === 'string' ? s.said.trim() : '';
      const count = Number.isInteger(s?.saidCount) ? s.saidCount : null;
      const fresh = count === null ? text !== previous : count !== lastCount;
      previous = text;
      if (!text) return;
      lastCount = count;
      if (!visible || !fresh) return;
      lines.unshift({ text, at });
      if (lines.length > LIMIT) lines.pop();
    },
    restore(restored, at) {
      lines = words(restored).map(text => ({ text, at }));
      lastCount = null; previous = '';
    },
    get available() { return lines.length > 0; },
    snapshot: (at = Infinity) => lines.filter(line => line.at <= at).map(line => line.text),
  };
}
