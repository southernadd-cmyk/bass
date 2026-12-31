// Session only. A snapshot is polled many times during a single utterance.
// Only record displayed subtitles, never reply buttons or stale idle text.
export function dialogueHistory() {
  const lines = [];
  let lastCount = null, previous = '';
  return {
    observe(s, visible) {
      const text = s?.talking && typeof s.said === 'string' ? s.said.trim() : '';
      const count = Number.isInteger(s?.saidCount) ? s.saidCount : null;
      const fresh = count === null ? text !== previous : count !== lastCount;
      previous = text;
      if (!text) return;
      lastCount = count;
      if (!visible || !fresh) return;
      lines.unshift(text);
      if (lines.length > 12) lines.pop();
    },
    get available() { return lines.length > 0; },
    snapshot: () => lines.slice(),
  };
}
