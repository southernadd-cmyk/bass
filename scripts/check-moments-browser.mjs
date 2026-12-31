// Actual title/game/menu entry point; deterministic engine boundary with real
// wrapper save and restore calls. No original assets or game engine changed.
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {chromium} from 'playwright';
const entry = 'https://bass-moments.test/bass/', root = resolve('site');
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.svg':'image/svg+xml','.otf':'font/otf','.woff':'font/woff','.woff2':'font/woff2'};
const browser = await chromium.launch({headless:true});
try {
  const p = await browser.newPage({viewport:{width:1272,height:664}, serviceWorkers:'block'});
  await p.route(entry + '**', async route => {
    if (route.request().url() === entry + 'scummvm.js') return route.fulfill({contentType:'text/javascript', body:`
      const files = new Map(), dirs = new Set();
      const auto = '/home/web_user/saves/SKY-VM.000';
      window.FS = {syncfs:(_populate, cb)=>cb?.(), stat:f=>{if (dirs.has(f)) return {}; if (!files.has(f)) throw Error('No save'); return {mtime:files.get(f).time};}, mkdir:f=>dirs.add(f), readFile:f=>{if (!files.has(f)) throw Error('No file'); return files.get(f).data;}, writeFile:(f,data)=>files.set(f,{data,time:Date.now()})};
      window.Module.onRuntimeInitialized();
      window.__skyHotspots = {screen:100, mode:0, items:[
        {id:801,name:'Metal door',x:20,y:20,w:24,h:22}, {id:802,name:'Control panel',x:70,y:60,w:30,h:25},
        {id:803,name:'Storage locker',x:255,y:132,w:30,h:35}
      ]};
      window.bassPieces.keepAll=()=>{};
      setInterval(()=>{if (window.__skySaveWanted) { window.__skySaveWanted=false; FS.writeFile(auto, new Uint8Array([100])); }}, 350);
    `});
    const file = resolve(root, decodeURIComponent(new URL(route.request().url()).pathname.slice('/bass/'.length)) || 'index.html');
    if (!file.startsWith(root + '/')) return route.abort();
    try { if (!(await stat(file)).isFile()) return route.abort(); await route.fulfill({body:await readFile(file),contentType:mime[extname(file)] || 'application/octet-stream'}); } catch (e) { if(e.code==='ENOENT') await route.abort(); else throw e; }
  });
  await p.addInitScript(()=>localStorage.setItem('bass-prefs', JSON.stringify({game:{music:0,largeText:false},voice:{enabled:false},scan:{mode:'manual',filter:50,interval:1000,parking:'off'}})));
  const press = async key => {await p.keyboard.press(key);await p.waitForTimeout(85);};
  const choose = async id => {
    for (let n=0;n<12;n++) {
      if (await p.locator('#menu button.sel').getAttribute('data-id',{timeout:200}).catch(()=>null) === id) {await press('Enter');return;}
      await press('Space');
    }
    throw new Error('Could not select '+id);
  };
  await p.goto(entry,{waitUntil:'domcontentloaded'});
  await p.locator('#menu [data-id=new]').waitFor(); await choose('new');
  await p.locator('#menu [data-id=walk]').waitFor({timeout:30000});
  await choose('t802'); await p.locator('#menu [data-id=look]').waitFor(); await choose('look');
  await p.locator('#menu [data-id=walk]').waitFor({timeout:10000});
  await choose('menu'); await p.locator('#menu [data-id=save]').waitFor(); await choose('save');
  await p.locator('#menu [data-id=ok]').waitFor({timeout:15000});
  assert.equal(await p.locator('#title').innerText(),'Saved'); await choose('ok');
  await p.locator('#menu [data-id=goback]').waitFor(); await choose('goback');
  const save = p.locator('#menu [data-id=own0]'); await save.waitFor();
  assert.match(await save.innerText(),/My save: near Metal door and Control panel/);
  assert.match(await save.innerText(),/Last choice: Look at Control panel/);
  assert.match(await save.getAttribute('aria-label'),/Last choice: Look at Control panel/);
  assert.equal(await p.evaluate(()=>bassTest.slots.list.find(s=>s.id==='own0').action),'Look at Control panel');
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('bass-slots')).list.find(s=>s.id==='own0').place),100);
  await choose('back'); await p.locator('#menu [data-id=resume]').waitFor(); await choose('resume');
  await p.locator('#menu [data-id=walk]').waitFor();
  console.log('PASS actual entry point: switch-operated look, manual save, named Go back moment and return');
} finally {await browser.close();}
