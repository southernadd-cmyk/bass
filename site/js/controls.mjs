// Control guidance describes physical switch roles, never their HID mapping.
// The hub/input layer still translates the player's switch presses as before.
export function helpLine(c, { parked = false, braked = false } = {}) {
  if (c.touch) return 'Tap what you want.';
  if (!c.auto) return 'Next switch: move. Hold Next: go back. Select switch: choose.';
  if (parked) return 'Parked. Press your switch to start scanning.';
  if (braked) return 'Paused. Press your optional pause switch again to resume, or your select switch to choose.';
  return 'Wait for the highlight. Press your switch to choose.';
}
export function lessonLine(c, colour = 'yellow') {
  if (c.touch) return 'Tap a choice beside the picture, or tap the picture itself.';
  if (!c.auto) return `The Next switch moves the ${colour} highlight. The Select switch chooses. Hold Next to go back.`;
  return c.parking !== 'off' ? `Press your switch to start the ${colour} highlight moving. When it is on what you want, press your switch again.`
    : `The ${colour} highlight moves by itself. When it is on what you want, press your switch.`;
}
export const modeNote = c => c.auto ? 'The highlight moves by itself' : 'Next switch moves, Select switch chooses';
