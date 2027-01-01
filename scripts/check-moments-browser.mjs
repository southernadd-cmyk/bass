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
      const files = new Map(), dirs = new Set(), fileKey = 'fixture-files:' + (window.bassStore.profile.id || 'standalone');
      const auto = '/home/web_user/saves/SKY-VM.000';
      window.FS = {syncfs:(populate, cb)=>setTimeout(()=>{
        if (populate) { const data=JSON.parse(localStorage.getItem(fileKey)||'{}'); for(const [f,v] of Object.entries(data)) files.set(f,{data:new Uint8Array(v.data),time:v.time}); }
        else localStorage.setItem(fileKey,JSON.stringify(Object.fromEntries([...files].map(([f,v])=>[f,{data:Array.from(typeof v.data==='string'?new TextEncoder().encode(v.data):v.data),time:v.time}]))));
        cb?.();
      }, window.delayFixtureFlush || 0), stat:f=>{if (dirs.has(f)) return {}; if (!files.has(f)) throw Error('No save'); return {mtime:files.get(f).time};}, mkdir:f=>dirs.add(f), readFile:(f,o)=>{if (!files.has(f)) throw Error('No file'); const data=files.get(f).data; return o?.encoding==='utf8' && typeof data!=='string'?new TextDecoder().decode(data):data;}, writeFile:(f,data)=>files.set(f,{data,time:Date.now()})};
      window.Module.onRuntimeInitialized();
      window.FS.syncfs(true,()=>{
      window.fixtureLoadedAuto=files.get(auto)?.data[0];
      window.__skyHotspots = {screen:100, mode:0, items:[
        {id:801,name:'Metal door',x:20,y:20,w:24,h:22}, {id:802,name:'Control panel',x:70,y:60,w:30,h:25},
        {id:803,name:'Storage locker',x:255,y:132,w:30,h:35}
      ]};
      window.bassPieces.keepAll=()=>{};
      setInterval(()=>{if (window.__skySaveWanted) { window.__skySaveWanted=false; FS.writeFile(auto, new Uint8Array([window.__skyHotspots.screen])); FS.syncfs(false,()=>{}); }}, 350);
      });
    `});
    const file = resolve(root, decodeURIComponent(new URL(route.request().url()).pathname.slice('/bass/'.length)) || 'index.html');
    if (!file.startsWith(root + '/')) return route.abort();
    try { if (!(await stat(file)).isFile()) return route.abort(); await route.fulfill({body:await readFile(file),contentType:mime[extname(file)] || 'application/octet-stream'}); } catch (e) { if(e.code==='ENOENT') await route.abort(); else throw e; }
  });
  await p.addInitScript(()=>{
    const auto = !!sessionStorage.getItem('auto-test');
    window.heard = [];
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[], cancel(){}, speak(u){window.heard.push(u.text); setTimeout(()=>u.onend?.(),10);}}});
    localStorage.setItem('bass-prefs', JSON.stringify({game:{music:0,largeText:false},voice:{enabled:auto},scan:{mode:auto?'auto':'manual',filter:50,interval:1000,parking:'off',wait:true}}));
  });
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
  // The current actual play screen is captured only after its choices render.
  await p.waitForFunction(()=>bassTest.notebook.some(r=>r.place===100));
  await p.evaluate(()=>{window.__skyHotspots={screen:106,mode:0,items:[
    {id:806,name:'Lift door',x:30,y:30,w:24,h:22}, {id:807,name:'Stairs',x:70,y:60,w:30,h:25}
  ]};});
  await p.locator('[data-id=t806]').waitFor();
  await p.waitForFunction(()=>bassTest.notebook.some(r=>r.place===106));
  await choose('menu'); await choose('notebook');
  assert.equal(await p.locator('#title').innerText(),'Visited places (1 of 2)');
  assert.match(await p.locator('#text').innerText(),/Lift door and Stairs/);
  const beforeVisit = await p.evaluate(()=>JSON.stringify(window.__skyHotspots));
  await choose('older');
  assert.match(await p.locator('#text').innerText(),/Metal door and Control panel/);
  assert.equal(await p.locator('[data-id=older]').count(),0);
  await choose('newer'); await choose('again');
  assert.match(await p.locator('#announcer').innerText(),/Lift door and Stairs/);
  assert.equal(await p.evaluate(()=>JSON.stringify(window.__skyHotspots)),beforeVisit,'review must never move Foster or change the picture');
  await p.setViewportSize({width:390,height:780});
  const sideFits = await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.getElementById('side').scrollWidth<=document.getElementById('side').clientWidth+1);
  assert(sideFits,'notebook fits compact view');
  await p.setViewportSize({width:1272,height:664});
  await choose('back'); await choose('save');
  await p.locator('#menu [data-id=ok]').waitFor({timeout:15000});
  assert.equal(await p.locator('#title').innerText(),'Saved');
  assert.deepEqual(await p.evaluate(()=>bassTest.slots.list.find(s=>s.id==='own0').notebook.map(r=>r.place)),[100]);
  assert.deepEqual(await p.evaluate(()=>bassTest.slots.notebook.map(r=>r.place)),[100,106]);
  await choose('ok'); await choose('goback');
  await p.evaluate(()=>{window.delayFixtureFlush=900;});
  await choose('own0');
  await p.waitForFunction(()=>location.hash.includes('--save-slot=0') && window.bassTest?.view?.name==='play',null,{timeout:30000});
  await p.locator('#menu [data-id=walk]').waitFor({timeout:30000});
  await p.waitForFunction(()=>bassTest.notebook.some(r=>r.place===100));
  assert.deepEqual(await p.evaluate(()=>bassTest.notebook.map(r=>r.place)),[100],'rewinding must discard future branch discoveries');
  console.log('PASS observed locations, read-only navigation, compact layout, autosave snapshot and rewind branch isolation');

  // Two records of one file used to arise on repeated New game, while separate
  // automatic files may genuinely be different even with identical time/place.
  await p.evaluate(() => {
    const list = bassTest.slots.list, at = Date.now();
    for (const id of ['before','auto6','auto7']) {
      FS.writeFile('/home/web_user/kept/' + id + '.sav', new Uint8Array([id === 'auto6' ? 6 : id === 'auto7' ? 7 : 8]));
      if (id !== 'before') list.push({ id, at, own: false, place: 0 });
    }
    list.push({ id: 'before', at: at - 60000, own: true, place: null });
    list.push({ id: 'before', at, own: true, place: null });
  });
  await choose('menu'); await choose('goback');
  assert.equal(await p.locator('[data-id=before]').count(), 1, 'one real before file gets one choice');
  const first = p.locator('[data-id=auto6]'), second = p.locator('[data-id=auto7]');
  assert.equal(await first.count(), 1); assert.equal(await second.count(), 1);
  assert.notEqual(await first.getAttribute('aria-label'), await second.getAttribute('aria-label'), 'distinct saves in one minute must be distinguishable');
  assert.deepEqual(await p.evaluate(()=>['auto6','auto7'].map(id=>FS.readFile('/home/web_user/kept/'+id+'.sav')[0])), [6,7]);
  await choose('back'); await choose('resume');
  await p.locator('[data-id=t801]').waitFor(); await choose('t801'); await press('Space');
  assert.equal(await p.locator('#menu .sel').getAttribute('data-id'), 'act');
  // The real engine signals death using these two hotspots. Inject the signal
  // while the old action is held down; its release must not do an old action
  // or choose a rewind. Do not infer death from an arbitrary visual scene.
  const beforeDeath = await p.evaluate(()=>JSON.parse(JSON.stringify(window.__skyHotspots)));
  await p.keyboard.down('Enter');
  await p.evaluate(()=>{window.__skyHotspots={screen:0,mode:0,items:[
    {id:999,name:'Restore game',x:10,y:10,w:20,h:20},
    {id:998,name:'Restart',x:30,y:10,w:20,h:20}
  ]};});
  await p.keyboard.up('Enter');
  await p.waitForFunction(()=>document.querySelector('#title').textContent==='That went badly');
  assert.equal(await p.locator('#menu .sel').count(),0,'death starts at the neutral blank');
  assert.equal(await p.locator('[data-id=act]').count(),0,'old choice is gone at engine death signal');
  await press('Space');
  assert.equal(await p.locator('#menu .sel').count(),1,'next advances the new death menu');
  await p.evaluate(s=>{window.__skyHotspots=s},beforeDeath);
  await p.locator('[data-id=walk]').waitFor();
  console.log('PASS unique rewind records, distinct labels, and death transition with held switch');
  await choose('menu');
  assert.equal(await p.locator('[data-id=dialogue]').count(),0);
  const speak = async (saidCount, said) => {
    await p.evaluate(({saidCount,said})=>Object.assign(window.__skyHotspots,{talking:true,saidCount,said}),{saidCount,said});
    await p.waitForFunction(text=>document.getElementById('said').textContent===text,said);
  };
  await speak(1,'A small clue.');
  await speak(2,'Another clue.');
  await p.evaluate(()=>{window.__skyHotspots.talking=false;});
  await p.locator('#said').waitFor({state:'hidden'});
  await choose('dialogue');
  assert.equal(await p.locator('#text').innerText(),'Another clue.');
  assert.equal(await p.locator('#announcer').innerText(),'Another clue.');
  await choose('older');
  assert.equal(await p.locator('#text').innerText(),'A small clue.');
  assert.equal(await p.locator('[data-id=older]').count(),0);
  await choose('newer'); await choose('again');
  assert.equal(await p.locator('#announcer').innerText(),'Another clue.');
  await choose('back'); await choose('resume');
  await p.evaluate(()=>{window.__skyHotspots.mode=5;});
  await p.locator('[data-id=s801]').waitFor();
  await choose('dialogue');
  assert.equal(await p.locator('#text').innerText(),'Another clue.');
  await choose('back'); await p.locator('[data-id=s801]').waitFor();
  assert.equal(await p.evaluate(()=>window.__skyHotspots.mode),5);
  console.log('PASS dialogue replay, history navigation and safe return to unanswered choices');
  // Save the known dialogue, then hear a later line and autosave before rewinding.
  await p.evaluate(()=>{window.__skyHotspots.mode=0;});
  await p.locator('[data-id=walk]').waitFor();
  await choose('menu'); await choose('save');
  await p.locator('[data-id=ok]').waitFor({timeout:15000});
  assert.equal(await p.locator('#title').innerText(),'Saved');
  const savedDialogueMoment = await p.evaluate(()=>bassTest.slots.list.filter(s=>s.own && s.dialogue?.lines.includes('Another clue.')).sort((a,b)=>b.at-a.at)[0]);
  assert.deepEqual(savedDialogueMoment.dialogue.lines,['Another clue.','A small clue.']);
  await choose('ok'); await choose('resume');
  await speak(3,'Future branch clue.');
  await p.evaluate(()=>{window.__skyHotspots.talking=false;window.__skySaveWanted=true;});
  await p.waitForFunction(()=>bassTest.slots.dialogue?.lines.includes('Future branch clue.'));
  await choose('menu'); await choose('goback');
  // Force a competing write once during the actual rewind flush, as a
  // queued autosave might do. Recovery must retry rather than silently
  // bind the kept dialogue to the wrong world file.
  await p.evaluate(()=>{
    const sync=FS.syncfs; let once=true;
    FS.syncfs=function(populate,cb){
      if(populate!==false || !once || bassTest.view?.title!=='Going back') return sync.call(this,populate,cb);
      once=false;
      return sync.call(this,populate,e=>{
        FS.writeFile('/home/web_user/saves/SKY-VM.000',new Uint8Array([255]));
        sessionStorage.setItem('rewind-race-injected','1');
        cb(e);
      });
    };
  });
  await choose(savedDialogueMoment.id);
  await p.waitForFunction(()=>location.hash.includes('--save-slot=0') && window.bassTest?.view?.name==='play',null,{timeout:30000});
  await p.locator('[data-id=walk]').waitFor();
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('rewind-race-injected')),'1','competing rewind write was genuinely injected');
  assert.equal(await p.evaluate(()=>window.fixtureLoadedAuto),100,'restored world file remains the kept save');
  assert.deepEqual(await p.evaluate(()=>bassTest.dialogue.snapshot()),['Another clue.','A small clue.']);
  await choose('menu'); await choose('dialogue');
  assert.equal(await p.locator('#text').innerText(),'Another clue.');
  await choose('back'); await choose('resume');
  // Reload the restored automatic save and ensure its history is bound to that file.
  await p.evaluate(()=>bassTest.E.flush());
  await p.reload({waitUntil:'domcontentloaded'}); await p.locator('[data-id=on]').waitFor();
  await choose('on'); await p.locator('[data-id=walk]').waitFor();
  assert.deepEqual(await p.evaluate(()=>bassTest.dialogue.snapshot()),['Another clue.','A small clue.']);
  console.log('PASS saved dialogue, later autosave, rewind without future clues and Carry on');
  // New session, automatic scanning, no Next switch, simulated browser speech.
  await p.setViewportSize({width:390,height:780});
  await p.evaluate(()=>{
    // Existing saves can contain duplicate metadata from old New game sessions.
    const data = JSON.parse(localStorage.getItem('bass-slots'));
    data.list.push({id:'before',own:true,place:null,at:Date.now()-10000},
      {id:'before',own:true,place:null,at:Date.now()});
    localStorage.setItem('bass-slots', JSON.stringify(data));
    sessionStorage.setItem('auto-test','1');
  });
  await p.reload({waitUntil:'domcontentloaded'});
  const select = async id => {
    await p.locator('#menu [data-id='+id+'].sel').waitFor({timeout:15000});
    await press('Enter');
  };
  assert.equal(await p.evaluate(()=>bassTest.slots.list.filter(s=>s.id==='before').length),1);
  await select('new');
  if (await p.locator('[data-id=yes]').count()) await select('yes');
  await p.locator('[data-id=walk]').waitFor();
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('bass-slots')).list.filter(s=>s.id==='before').length),1,'another New game keeps one before record');
  await p.evaluate(()=>{window.__skyHotspots.mode=5;});
  await p.locator('[data-id=s801]').waitFor();
  assert.equal(await p.locator('[data-id=dialogue]').count(),0);
  assert(!await p.evaluate(()=>bassTest.notebook.some(r=>r.place===106)),'new game does not inherit past notebook');
  await speak(1,'One switch clue.');
  await p.evaluate(()=>{window.__skyHotspots.talking=false;});
  await select('dialogue');
  assert.equal(await p.evaluate(()=>window.heard.at(-1)),'One switch clue.');
  await select('back');
  await p.locator('[data-id=s801]').waitFor();
  console.log('PASS fresh history, automatic scanning and synthetic speech');
} finally {await browser.close();}
