// Checks the built site: node scripts/check.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const out = path.resolve(import.meta.dirname, '../_site'), read = f => fs.readFileSync(path.join(out, f));
for (const f of ['scummvm.js', ...fs.readdirSync(path.join(out, 'js')).map(f => `js/${f}`)]) execFileSync(process.execPath, ['--check', path.join(out, f)]);
assert(WebAssembly.validate(read('scummvm.wasm')), 'Invalid engine');
const indexes = dir => { for (const [name, size] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, 'index.json'))))) { const f = path.join(dir, name); if (typeof size === 'object') indexes(f); else assert.equal(fs.statSync(f).size, size, f); } };
indexes(path.join(out, 'data'));
for (const f of ['data/sky.cpt', 'data/games/sky-cd/readme.txt', 'COPYING.txt', 'COPYRIGHT.txt', 'credits.html', 'cover.webp', 'font/beneath-a-steel-sky-inset.otf', 'font/license.txt', 'font/readme.txt']) assert(read(f).length, f);
assert.equal(read('data/games/sky-cd/sky.dsk').length, 72429382);
const m = JSON.parse(read('hub.config.json')); assert.equal(m.id, 'bass'); assert.equal(m.profileSaves, 1); assert(m.description.length <= 200); assert.equal(m.hubs.benny, false);
const page = String(read('index.html')); for (const [, f] of page.matchAll(/(?:src|href)="([^":#]+)"/g)) assert(fs.existsSync(path.join(out, f)), `${f} is missing`);
assert.equal(Number(/SIZE = (\d+)/.exec(read('js/pieces.js'))[1]), read('data/games/sky-cd/sky.dsk').length); assert.equal(Number(/WASM = (\d+)/.exec(read('js/pieces.js'))[1]), read('scummvm.wasm').length);
await import('./check-aim.mjs');
await import('./check-awards.mjs');
await import('./check-controls.mjs');
await import('./check-moments.mjs');
await import('./check-dialogue.mjs');
console.log('PASS: engine, scripts, file indexes, CD files, licences and hub description.');
