// The site as GitHub Pages serves it, for testing: node tools/serve.mjs [port] [hub folder]
// The game at /bass/, its CD files from .asset-cache/cd, and (if given) a copy of the hub at /switch/.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), site = path.join(root, 'site'), cd = path.join(root, '.asset-cache/cd'), port = Number(process.argv[2]) || 8162, hub = process.argv[3] && path.resolve(process.argv[3]);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const index = d => Object.fromEntries(fs.readdirSync(d, { withFileTypes: true }).filter(e => e.name !== 'index.json').map(e => [e.name, e.isDirectory() ? {} : fs.statSync(path.join(d, e.name)).size]));
http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), send = (type, b) => { r.writeHead(200, { 'content-type': type || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(b); }, json = o => send(types['.json'], JSON.stringify(o));
  if (p === '/bass/data/index.json') return json({ ...index(path.join(site, 'data')), games: {} });
  if (p === '/bass/data/games/index.json') return json({ 'sky-cd': {} });
  if (p === '/bass/data/games/sky-cd/index.json') return json(index(cd));
  if (hub && p === '/bass/hub.config.json') { const m = JSON.parse(fs.readFileSync(path.join(site, 'hub.config.json'))); m.hubs.switch = true; return json(m); } // only here, the game counts as listed
  if (p === '/switch/catalogue-index.json') return json([{ id: 'bass', path: '/bass/' }]);
  const [dir, rest] = p.startsWith('/bass/data/games/sky-cd/') ? [cd, path.basename(p)] : p.startsWith('/bass/') ? [site, p.slice(6)] : hub && p.startsWith('/switch/') ? [hub, p.slice(8)] : [];
  const f = dir && path.join(dir, rest || 'index.html'); if (!f || !f.startsWith(dir + path.sep)) { r.writeHead(404); return r.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { r.writeHead(404); return r.end(); }
    const m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''); if (!m) return send(types[path.extname(f)], b);
    const part = b.subarray(+m[1], +m[2] + 1); r.writeHead(206, { 'content-type': 'application/octet-stream', 'content-length': part.length, 'content-range': `bytes ${m[1]}-${+m[1] + part.length - 1}/${b.length}`, 'cache-control': 'no-store' }); r.end(part);
  });
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/bass/`));
