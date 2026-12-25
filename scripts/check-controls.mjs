import assert from 'node:assert/strict';
import { helpLine, lessonLine, modeNote } from '../site/js/controls.mjs';

const auto = { auto: true, brake: true, parking: 'off', next: 'KeyX', select: 'MouseLeft' };
for (const text of [helpLine(auto), lessonLine(auto), modeNote(auto)]) {
  assert.doesNotMatch(text, /Space|Enter|KeyX|MouseLeft|Next|pause/i);
}
assert.match(helpLine(auto), /Press your switch/);
assert.match(helpLine(auto, { parked: true }), /Press your switch to start/);
assert.match(helpLine(auto, { braked: true }), /optional pause switch/);
assert.match(lessonLine({...auto, parking:'auto'}), /Press your switch to start/);
const manual = {...auto, auto:false};
for (const text of [helpLine(manual), lessonLine(manual), modeNote(manual)]) {
  assert.match(text, /Next switch/);
  assert.match(text, /Select switch/);
  assert.doesNotMatch(text, /Space|Enter|KeyX|MouseLeft/i);
}
assert.match(helpLine(manual), /Hold Next/);
assert.match(helpLine({...auto,touch:true}), /Tap/);
console.log('PASS switch role guidance');
