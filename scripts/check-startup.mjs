// Real-engine startup, not a simulated hotspot fixture. Reproduce the Hub's
// sandboxed same-origin iframe and a browser that never resolves its hardware MIDI prompt.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const root = resolve('_site');
const types = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.svg':'image/svg+xml','.otf':'font/otf'};
const server = createServer(async (req,res) => {
  let pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/switch/') {
    res.writeHead(200, {'Content-Type':'text/html'});
    return res.end('<iframe id="game" title="Beneath a Steel Sky" allow="autoplay; fullscreen" sandbox="allow-scripts allow-same-origin allow-pointer-lock" src="/bass/?hubProfile=0123456789abcdef0123456789abcdef" style="width:100vw;height:99vh;border:0"></iframe>');
  }
  if (!pathname.startsWith('/bass/')) {res.writeHead(404); return res.end();}
  const file = resolve(root, decodeURIComponent(pathname.slice(6)) || 'index.html');
  if (!file.startsWith(root+'/')) {res.writeHead(404); return res.end();}
  try {
    const bytes = await readFile(file), type = types[extname(file)] || 'application/octet-stream';
    const range = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
    if (range) {
      const a=+range[1], b=Math.min(+range[2],bytes.length-1);
      if (a>b) {res.writeHead(416);return res.end();}
      res.writeHead(206, {'Content-Type':type,'Content-Length':b-a+1,'Content-Range':`bytes ${a}-${b}/${bytes.length}`,'Accept-Ranges':'bytes'});
      res.end(bytes.subarray(a,b+1));
    } else {
      res.writeHead(200, {'Content-Type':type,'Content-Length':bytes.length,'Accept-Ranges':'bytes'});
      res.end(bytes);
    }
  } catch (e) {res.writeHead(e.code === 'ENOENT' ? 404 : 500);res.end();}
});
await new Promise(ok => server.listen(0,'127.0.0.1',ok));
const browser = await chromium.launch({headless:true});
const logs = [];
try {
  const p = await browser.newPage({viewport:{width:1366,height:768}});
  p.on('console', msg => {logs.push(msg.text());});
  p.on('pageerror', err => {logs.push(String(err));});
  await p.addInitScript(() => {
    window.midiProbeCount=0;
    Object.defineProperty(navigator,'requestMIDIAccess',{configurable:true,value:() => {
      window.midiProbeCount++;
      return new Promise(() => {}); // the real engine used to await forever
    }});
    localStorage.setItem('narbe-voice-settings',JSON.stringify({ttsEnabled:false}));
  });
  await p.goto(`http://127.0.0.1:${server.address().port}/switch/`,{waitUntil:'domcontentloaded'});
  const game=p.frameLocator('#game');
  await game.locator('#menu [data-id=new]').waitFor();
  const started=Date.now();
  await game.locator('#menu [data-id=new]').click();
  const room=game.locator('#menu [data-id=walk]');
  for (let i=0;i<10 && !await room.count();i++) {
    await game.locator('#menu [data-id=scene], #menu [data-id=walk]').first().waitFor({timeout:60000});
    if(await room.count()) break;
    const skip=game.locator('#menu [data-id=scene]');
    await skip.click();
    await p.waitForTimeout(1600);
  }
  await room.waitFor({timeout:45000});
  const child=p.frames().find(f=>f.url().includes('/bass/'));
  assert(child);
  assert.equal(await child.evaluate(()=>window.midiProbeCount),0,'must not request hardware MIDI permission');
  assert.equal(await child.evaluate(()=>window.midiOutputMap.size),0,'no external hardware devices');
  assert.match(await child.evaluate(()=>location.hash),/--speech-volume=255.*--sfx-volume=170.*--music-volume=160/,'original audio settings');
  // The original engine supplied a genuinely visited screen. Review without moving Foster.
  await child.waitForFunction(()=>bassTest.notebook.length>0);
  const firstVisit=await child.evaluate(()=>bassTest.notebook[0]);
  const visitedScreen=await child.evaluate(()=>bassTest.E.snapshot().screen);
  assert.equal(firstVisit.place,visitedScreen);
  await game.locator('[data-id=menu]').click();
  await game.locator('[data-id=notebook]').click();
  assert.match(await game.locator('#title').innerText(),/Visited places/);
  assert((await game.locator('#text').innerText()).includes(firstVisit.landmarks[0]));
  assert.equal(await child.evaluate(()=>bassTest.E.snapshot().screen),visitedScreen);
  await game.locator('[data-id=back]').click();
  await game.locator('[data-id=resume]').click();
  await room.waitFor();
  // Capture an authentic line in the original game, then bind that
  // history to a manual save and rewind after taking a room object.
  await game.getByRole('button',{name:'Notice',exact:true}).click();
  await game.getByRole('button',{name:'Look at it',exact:true}).click();
  await child.waitForFunction(()=>bassTest.dialogue.snapshot().length>0,null,{timeout:30000});
  await child.waitForFunction(()=>!bassTest.E.snapshot()?.talking,null,{timeout:30000});
  await game.locator('#said').waitFor({state:'hidden',timeout:30000});
  await room.waitFor({timeout:20000});
  await game.locator('[data-id=menu]').click();
  await game.locator('[data-id=save]').click();
  await game.locator('[data-id=ok]').waitFor({timeout:20000});
  assert.equal(await game.locator('#title').innerText(),'Saved');
  const savedDialogue=await child.evaluate(()=>bassTest.slots.list.find(s=>s.id==='own0').dialogue.lines);
  assert(savedDialogue.length>0);
  await game.locator('[data-id=ok]').click();
  await game.locator('[data-id=resume]').click();
  await child.waitForFunction(()=>!bassTest.E.snapshot()?.talking,null,{timeout:30000});
  await game.locator('#said').waitFor({state:'hidden',timeout:30000});
  await room.waitFor();
  const rung=game.getByRole('button',{name:'Rung',exact:true});
  await rung.click();
  await game.getByRole('button',{name:'Use, take or talk',exact:true}).click();
  await room.waitFor({timeout:20000});
  // Room controls can return while Foster is walking to the item. Wait for the
  // actual engine state to remove the rung, rather than sampling a transition.
  await rung.waitFor({state:'detached',timeout:20000});
  assert.equal(await rung.count(),0,'real rung removed after taking it');
  await room.waitFor();
  await game.locator('[data-id=menu]').click();
  await game.locator('[data-id=goback]').click();
  await game.locator('[data-id=own0]').click();
  await rung.waitFor({timeout:60000});
  assert.deepEqual(await child.evaluate(()=>bassTest.dialogue.snapshot()),savedDialogue,'rewind restores only dialogue from the corresponding real save');
  console.log('PASS real engine: Hub iframe, unresolved MIDI permission avoided, opening skipped, rung collected, save rewound with exact history in '+Math.round((Date.now()-started)/1000)+'s');
} catch(err) {
  console.error(logs.slice(-60).join('\n')); throw err;
} finally {await browser.close();server.close();}
