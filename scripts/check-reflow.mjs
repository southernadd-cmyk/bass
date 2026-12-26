import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const live = process.env.BASS_LIVE === '1';
const entry = live ? 'https://southernadd-cmyk.github.io/bass/' : 'https://bass-reflow.test/bass/';
const root = resolve('site');
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.svg':'image/svg+xml','.otf':'font/otf','.woff':'font/woff','.woff2':'font/woff2'};
const browser = await chromium.launch({headless:true});
try {
  const p = await browser.newPage({viewport:{width:1272,height:664}, serviceWorkers:'block'});
  // Exercise the exact checked-out entry point and wrapper. Default CI uses
  // a deterministic engine-boundary fixture; optional live mode gets game
  // data from the game's own published Pages site.
  await p.route(entry + '**', async route => {
    if (!live && route.request().url() === entry + 'scummvm.js') {
      // Deterministic engine boundary: the actual entry page, wrapper, menus,
      // hotspot filtering, choice rendering and scanner all run unchanged.
      return route.fulfill({contentType:'text/javascript', body:`
        window.FS = {syncfs:()=>{},stat:()=>{throw Error('No save');}};
        window.Module.onRuntimeInitialized();
        window.__skyHotspots = {screen:100, mode:0, items:[
          {id:801,name:'Metal door',x:20,y:20,w:24,h:22},
          {id:802,name:'Control panel',x:70,y:60,w:30,h:25},
          {id:803,name:'Overhead walkway',x:175,y:43,w:36,h:25},
          {id:804,name:'Storage locker',x:255,y:132,w:30,h:35},
          {id:805,name:'Emergency exit',x:100,y:120,w:43,h:35},
          {id:806,name:'',x:0,y:75,w:319,h:42},
          {id:807,name:'',x:0,y:167,w:319,h:32}
        ]};
        window.bassPieces.keepAll=()=>{};
      `});
    }
    const file = resolve(root, decodeURIComponent(new URL(route.request().url()).pathname.slice('/bass/'.length)) || 'index.html');
    if (!file.startsWith(root + '/')) return route.abort();
    try {
      if (!(await stat(file)).isFile()) return route.continue();
      await route.fulfill({body:await readFile(file), contentType:mime[extname(file)] || 'application/octet-stream'});
    } catch (err) { if (err.code === 'ENOENT') { if (live) await route.continue(); else await route.abort(); } else throw err; }
  });
  await p.addInitScript(() => {
    const automatic = sessionStorage.getItem('test-auto') === '1';
    localStorage.setItem('bass-prefs', JSON.stringify({
      game:{music:0,largeText:automatic},voice:{enabled:false},
      scan:{mode:automatic?'auto':'manual',filter:50,interval:1000,parking:'off'}
    }));
  });
  await p.goto(entry, {waitUntil:'domcontentloaded'});
  const buttons = p.locator('#menu button');
  const selected = p.locator('#menu button.sel');
  const press = async k => { await p.keyboard.press(k); await p.waitForTimeout(85); };
  const choose = async (id) => {
    for(let i=0;i<10;i++) {
      if(await selected.getAttribute('data-id',{timeout:200}).catch(()=>null) === id) {await press('Enter');return;}
      await press('Space');
    }
    throw new Error('Could not select ' + id);
  };
  await p.locator('#menu [data-id=new]').waitFor();
  await choose('new');
  for (let i=0;i<8 && !await p.locator('#menu [data-id=walk]').count();i++) {
    await p.locator('#menu [data-id=scene], #menu [data-id=walk]').first().waitFor({timeout:180000});
    if(await p.locator('#menu [data-id=scene]').count()) {
      await choose('scene'); await p.waitForTimeout(1800);
    }
  }
  await p.locator('#menu [data-id=walk]').waitFor({timeout:180000});
  await p.evaluate(()=>document.fonts.ready);
  const modes = [
    {w:1272,h:664,name:'desktop'},
    {w:845,h:430,name:'compact'},
    {w:312,h:647,name:'narrow'},
    {w:1272,h:664,name:'200% text',large:true},
    {w:312,h:647,name:'narrow, 200% text',large:true},
    {w:845,h:430,name:'text spacing',spacing:true}
  ];
  async function setMode(m) {
    await p.setViewportSize({width:m.w,height:m.h});
    await p.evaluate(({large,spacing})=>{
      for(const e of document.querySelectorAll('[data-test-font]')) {
        e.style.fontSize=e.dataset.testFont;
        delete e.dataset.testFont;
      }
      document.getElementById('test-spacing')?.remove();
      if (large) for(const [e,size] of [...document.querySelectorAll('h1,#side p,#menu button,#menu b,#menu small,#credits')].filter(e=>e.getClientRects().length).map(e=>[e,parseFloat(getComputedStyle(e).fontSize)])){
        e.dataset.testFont=e.style.fontSize;
        e.style.setProperty('font-size',size*2+'px','important');
      }
      if(spacing){const e=document.createElement('style');e.id='test-spacing';e.textContent='*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';document.head.append(e);}
    },m);
    await p.waitForTimeout(100);
  }
  async function checkMenu(name) {
    for(const mode of modes) {
      await setMode(mode);
      const count=await buttons.count(), seen=new Set();
      const stage=await p.locator('#stage').boundingBox();
      for(let i=0;i<count+2;i++) {
        await press('Space');
        if(!await selected.count()) continue;
        const probe=await p.evaluate(()=>{
          const b=document.querySelector('#menu button.sel'), side=document.getElementById('side'), r=b.getBoundingClientRect(), s=side.getBoundingClientRect();
          const labels=[];
          const walker=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);
          for(let n=walker.nextNode();n;n=walker.nextNode()){
            if(!n.textContent.trim()) continue;
            const range=document.createRange();range.selectNodeContents(n);
            for(const t of range.getClientRects()) labels.push(t.left >= r.left-1 && t.right<=r.right+1 && t.top>=r.top-1 && t.bottom<=r.bottom+1);
          }
          return {id:b.dataset.id,label:b.innerText,w:r.width,h:r.height,within:r.top>=s.top-1 && r.bottom<=s.top+side.clientHeight+1, hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),labels,documentWidth:document.documentElement.scrollWidth,outerScroll:window.scrollY,sideWidth:side.scrollWidth,sideClient:side.clientWidth};
        });
        const context=name+' / '+mode.name+' / '+probe.label;
        assert(probe.within,context+' offscreen');
        assert(probe.hit,context+' obscured');
        assert(probe.w>=42 && probe.h>=42,context+' small');
        assert(probe.labels.every(Boolean),context+' clipped');
        assert(probe.documentWidth<=mode.w && probe.outerScroll===0 && probe.sideWidth<=probe.sideClient+1,context+' page/column overflow');
        seen.add(probe.id);
        assert.deepEqual(await p.locator('#stage').boundingBox(),stage,context+' stage moved');
      }
      assert.equal(seen.size,count,name+' '+mode.name+' not every choice reached');
      console.log('PASS '+name+' '+mode.name+' ('+count+' targets)');
    }
    await setMode(modes[0]);
  }
  await checkMenu('room actions');
  await choose('walk');
  await p.locator('#menu [data-id=grid]').waitFor();
  assert.equal(await buttons.count(),7,'walk has seven choices including navigation');
  await checkMenu('walk or point');
  await choose('grid');
  await p.locator('#menu [data-id=r0]').waitFor();
  await checkMenu('map rows');
  await choose('r5');
  await p.locator('#menu [data-id=q00]').waitFor();
  console.log('PASS last map row opens its squares');
  if (!live) {
    // One-switch mode and genuine user-selected large lettering, not a
    // synthetic scanner state. The browser emulates a Select switch.
    await p.evaluate(()=>sessionStorage.setItem('test-auto','1'));
    await p.setViewportSize({width:312,height:647});
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('#menu [data-id=new].sel').waitFor({timeout:12000});
    await press('Enter');
    // Existing standalone save prompts may appear after a reload.
    const yes=p.locator('#menu [data-id=yes]');
    if (await yes.count()) {await yes.and(selected).waitFor({timeout:12000});await press('Enter');}
    await p.locator('#menu [data-id=walk]').waitFor({timeout:12000});
    const walk=p.locator('#menu [data-id=walk].sel');
    await walk.waitFor({timeout:12000});
    assert(await walk.evaluate(b=>{
      const r=b.getBoundingClientRect(),s=document.getElementById('side').getBoundingClientRect();
      return r.top>=s.top && r.bottom<=s.bottom && parseFloat(getComputedStyle(b).fontSize)>=30 && !document.body.classList.contains('tight');
    }),'large lettering is preserved and auto-highlight revealed');
    await press('Enter');
    await p.locator('#menu [data-id=grid].sel').waitFor({timeout:12000});
    await press('Enter');
    await p.locator('#menu [data-id=r5].sel').waitFor({timeout:12000});
    await press('Enter');
    await p.locator('#menu [data-id=q00]').waitFor();
    console.log('PASS one-switch large lettering selects the final map row at 312px');
  }
} finally {await browser.close();}
