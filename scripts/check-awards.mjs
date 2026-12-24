// The achievements: the list the hub reads, and the rules that earn them. node scripts/check-awards.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { AWARDS, earned, JOEY, KEN, watch } from '../site/js/awards.mjs';
const site = path.resolve(import.meta.dirname, '../site'), list = JSON.parse(fs.readFileSync(path.join(site, 'hub.config.json'))).achievements;
assert.deepEqual(list.map(a => a.id), AWARDS.map(a => a.id)); assert.equal(new Set(list.map(a => a.id)).size, list.length);
for (const a of list) assert(/^[a-z0-9][a-z0-9_-]{0,79}$/.test(a.id) && a.title.trim() && a.title.length <= 80 && a.description.trim() && a.description.length <= 200, a.id);
const s = (screen, ids = [99], said = '') => ({ screen, said, items: ids.map(id => ({ id })) }), only = (x, ids) => assert.deepEqual(earned(x), ids);
only(null, []); only(s(1, []), []); only(s(0), []); only(s(2), []); only(s(4), []); only(s(101), []); only(s(1), ['fire-exit']); only(s(2, [JOEY]), ['fire-exit', 'good-as-new']);
only(s(17), ['fire-exit', 'good-as-new', 'fresh-air', 'handle-with-care']); assert(earned(s(27, [], 'You now have a Schriebmann port.')).includes('hole-in-the-head'));
assert(!earned(s(31)).includes('jacked-in')); assert(earned(s(76, [KEN])).includes('best-body-yet')); only(s(85, [], 'I am LINC.'), ['long-live-linc']); only(s(82, [], 'Goodbye, friends... and THANKS!'), ['clear-skies']);
const win = {}, told = []; watch(win, id => told.push(id)); win.__skyHotspots = s(1); win.__skyHotspots = s(2, [JOEY]); win.__skyHotspots = s(1); assert.deepEqual(told, ['fire-exit', 'good-as-new']); assert.equal(win.__skyHotspots.screen, 1);
console.log(`PASS: ${list.length} achievements.`);
