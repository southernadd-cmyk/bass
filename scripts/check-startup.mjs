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
  const rung=game.getByRole('button',{name:'Rung',exact:true});
  await rung.click();
  await game.getByRole('button',{name:'Use, take or talk',exact:true}).click();
  await room.waitFor({timeout:20000});
  // Room controls can return while Foster is walking to the item. Wait for the
  // actual engine state to remove the rung, rather than sampling a transition.
  await rung.waitFor({state:'detached',timeout:20000});
  assert.equal(await rung.count(),0,'real rung removed after taking it');
  console.log('PASS real engine: Hub iframe, unresolved MIDI permission avoided, opening skipped and rung collected in '+Math.round((Date.now()-started)/1000)+'s');
  // Test dialogue on a separate fresh real engine. The original pickup test
  // deliberately retains its original action order: looking at the notice
  // first changes the player's position and can make the rung unreachable.
  await p.close();
  const q = await browser.newPage({viewport:{width:1366,height:768}});
  q.on('console', msg => {logs.push(msg.text());});
  q.on('pageerror', err => {logs.push(String(err));});
  await q.addInitScript(() => {
    Object.defineProperty(navigator,'requestMIDIAccess',{configurable:true,value:()=>new Promise(()=>{})});
    localStorage.setItem('narbe-voice-settings',JSON.stringify({ttsEnabled:false}));
  });
  await q.goto(`http://127.0.0.1:${server.address().port}/switch/`,{waitUntil:'domcontentloaded'});
  const dialogGame=q.frameLocator('#game'), dialogRoom=dialogGame.locator('#menu [data-id=walk]');
  await dialogGame.locator('#menu [data-id=new]').click();
  for (let i=0;i<10 && !await dialogRoom.count();i++) {
    await dialogGame.locator('#menu [data-id=scene], #menu [data-id=walk]').first().waitFor({timeout:60000});
    if(await dialogRoom.count()) break;
    await dialogGame.locator('#menu [data-id=scene]').click();
    await q.waitForTimeout(1600);
  }
  await dialogRoom.waitFor({timeout:45000});
  const dialogChild=q.frames().find(f=>f.url().includes('/bass/'));
  assert(dialogChild);
  const hearNotice=async () => {
    const previous=await dialogChild.evaluate(()=>bassTest.dialogue.snapshot().length);
    await dialogGame.getByRole('button',{name:'Notice',exact:true}).click();
    await dialogGame.getByRole('button',{name:'Look at it',exact:true}).click();
    await dialogChild.waitForFunction(n=>bassTest.dialogue.snapshot().length>n,previous,{timeout:30000});
    await dialogChild.waitForFunction(()=>!bassTest.E.snapshot()?.talking,null,{timeout:30000});
    await dialogGame.locator('#said').waitFor({state:'hidden',timeout:30000});
    await dialogRoom.waitFor({timeout:20000});
  };
  await hearNotice();
  await dialogGame.locator('[data-id=menu]').click();
  await dialogGame.locator('[data-id=save]').click();
  await dialogGame.locator('[data-id=ok]').waitFor({timeout:20000});
  assert.equal(await dialogGame.locator('#title').innerText(),'Saved');
  const saved=await dialogChild.evaluate(()=>bassTest.slots.list.find(s=>s.id==='own0').dialogue);
  const savedDialogue=saved.lines;
  assert(savedDialogue.length>0);
  assert.equal(saved.at,await dialogChild.evaluate(()=>bassTest.E.keptTime('own0')),'history belongs to the real kept file');
  // Several utterances may follow a save. The stored lines must have been
  // observed before the kept-file timestamp, not equal the later live history.
  const observedAtSave=await dialogChild.evaluate(at=>bassTest.dialogue.snapshot(at),saved.at);
  assert.deepEqual(observedAtSave.slice(-savedDialogue.length),savedDialogue,'saved lines were already observed');
  await dialogGame.locator('[data-id=ok]').click();
  await dialogGame.locator('[data-id=resume]').click();
  await dialogRoom.waitFor();
  // The Notice may naturally continue speaking after the save. Otherwise look
  // again to generate another genuine utterance, even if the words repeat.
  if ((await dialogChild.evaluate(()=>bassTest.dialogue.snapshot().length))===savedDialogue.length) await hearNotice();
  assert((await dialogChild.evaluate(()=>bassTest.dialogue.snapshot().length))>savedDialogue.length,'genuinely observed future dialogue');
  // The parent survives the iframe reload and observes the exact metadata
  // written when Go back restores its kept file. Later speech is allowed to
  // enter live history, but must not appear at this restored file timestamp.
  await q.evaluate(()=> {
    window.rewindRecords=[];
    addEventListener('storage',e=>{
      if(e.key==='switch-hub-save-v1:0123456789abcdef0123456789abcdef:bass:slots' && e.newValue) {
        const record=JSON.parse(e.newValue).dialogue;
        if(record) window.rewindRecords.push(record);
      }
    });
  });
  await dialogGame.locator('[data-id=menu]').click();
  await dialogGame.locator('[data-id=goback]').click();
  const beforeRewind=await dialogChild.evaluate(()=>Date.now());
  // Slow persistence and an already-pending ordinary autosave reproduced
  // the old world overwriting the desired rewind before reload.
  await dialogChild.evaluate(()=>{
    const sync=FS.syncfs;
    FS.syncfs=function(populate,cb){
      if(populate!==false)return sync.call(this,populate,cb);
      return sync.call(this,populate,e=>setTimeout(()=>cb?.(e),1800));
    };
    window.__skySaveWanted=true;
  });
  await dialogGame.locator('[data-id=own0]').click();
  const restoredRecord=await (await q.waitForFunction(({beforeRewind,savedDialogue})=>window.rewindRecords.find(r=>r.at>=beforeRewind && JSON.stringify(r.lines)===JSON.stringify(savedDialogue)),{beforeRewind,savedDialogue},{timeout:60000})).jsonValue();
  await dialogChild.waitForFunction(()=>location.hash.includes('--save-slot=0') && window.bassTest?.view?.name==='play',null,{timeout:60000});
  await dialogRoom.waitFor();
  assert.deepEqual(await dialogChild.evaluate(at=>bassTest.dialogue.snapshot(at),restoredRecord.at),savedDialogue,'rewind restores only dialogue from the corresponding real save, excluding later utterances');
  console.log('PASS real engine: separate fresh game, observed Notice dialogue, saved, observed later original-engine dialogue, exact save rewind');
} catch(err) {
  console.error(logs.slice(-60).join('\n')); throw err;
} finally {await browser.close();server.close();}
