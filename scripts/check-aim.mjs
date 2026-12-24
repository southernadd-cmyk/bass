// Tries the click aim on every room in the game, from the engine's own data: node scripts/check-aim.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { aim, BUTTONS, clip, isClear, walkSpots } from '../site/js/aim.mjs';
const d = fs.readFileSync(path.resolve(import.meta.dirname, '../site/data/sky.cpt')); let p = 0;
const u16 = () => (p += 2, d.readUInt16LE(p - 2)), u32 = () => (p += 4, d.readUInt32LE(p - 4)), signed = v => v > 32767 ? v - 65536 : v;
// The layout that ScummVM's SkyCompact reads: lists of named records, then links between them.
assert.equal(u16(), 0); const lengths = [...Array(u16())].map(u16); u32();
const words = u32(), at = p; p += words * 2; const textSize = u32(), names = d.toString('latin1', p, p + textSize).split('\0'); p += textSize;
const records = new Map(); let q = 0, n = 0; const word = () => d.readUInt16LE(at + 2 * q++);
lengths.forEach((len, l) => { for (let e = 0; e < len; e++) { const size = word(); if (!size) continue; const type = word(), v = [...Array(size)].map(word); records.set(l << 12 | e, { type, v, title: names[n++] }); } });
for (let i = u16(); i > 0; i--) { const a = u16(), b = u16(); records.set(a, { ...records.get(b), title: names[n++] }); }
const item = id => { const r = records.get(id); if (r?.type !== 1 || r.v.length < 17) return null; const v = r.v; return { id, title: r.title, screen: v[3], status: v[1], x: v[6] + signed(v[13]) - 128, y: v[7] + signed(v[14]) - 136, w: v[15], h: v[16], click: v[12], name: v[9] ? r.title : '' }; };
function chain(id) { const out = [], seen = new Set(); while (records.has(id) && !seen.has(id)) { seen.add(id); const v = records.get(id).v; let k = 0; while (k < v.length && v[k] !== 0 && v[k] !== 0xffff) out.push(v[k++]); id = v[k] === 0xffff ? v[k + 1] : 0; } return out; }
let things = 0, hidden = 0, rooms = 0, spots = 0;
for (const [id, r] of records) {
  if (r.type === 1 || !/mouse/i.test(r.title)) continue; const all = chain(id).map(item).filter(i => i && i.w && i.h);
  for (const screen of new Set(all.map(i => i.screen))) for (const items of [all.filter(i => i.screen === screen && i.click && i.status & 16), all.filter(i => i.screen === screen && i.click)]) {
    let floor = false;
    for (const i of items) {
      const c = clip(i), where = aim(items, i), can = !!c && (() => { for (let y = c.y; y <= c.y + c.h; y++) for (let x = c.x; x <= c.x + c.w; x++) if (isClear(items, i, x, y)) return true; return false; })();
      assert.equal(!!where, can, `Room ${screen}: ${i.title} can be clicked: ${can}, but the aim says ${!!where}`);
      if (where) { assert(isClear(items, i, where.x, where.y) && where.x >= 0 && where.x < 320 && where.y >= 0 && where.y < 200, i.title); things++; } else hidden++;
      if (can && !i.name && !BUTTONS[i.id] && screen) floor = true;
      if (screen === 101 && /button/.test(i.title)) assert(BUTTONS[i.id], `${i.title} has no name`);
    }
    if (!screen) continue; const walks = walkSpots(items); rooms++; spots += walks.length;
    if (floor) assert(walks.length, `Room ${screen} has a floor but nowhere to walk`);
    assert.equal(new Set(walks.map(w => w.label)).size, walks.length, `Room ${screen}: two walking choices have the same name`);
    for (const w of walks) assert(w.x >= 0 && w.x < 320 && w.y >= 0 && w.y < 200, `Room ${screen}: ${w.label} is outside the picture`);
  }
}
assert(things > 700 && rooms > 100, `Only ${things} things in ${rooms} rooms were read`);
console.log(`PASS: ${things} things hit, ${hidden} hidden or outside the picture and so not offered, ${spots} walking places, in ${rooms} room layouts.`);
