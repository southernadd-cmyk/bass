// A screen's announcement must not outlive the screen: node scripts/check-announcer.mjs
// The announcer is a screen-reader-only live region. Whatever it last said stays in the
// page's text, so a screen reader (or anything else reading the page) keeps finding the
// loading line long after the game has started. This drives the real page through the
// loading screen with a deterministic engine boundary, then checks the region.
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {chromium} from 'playwright';

const entry = 'https://bass-announcer.test/bass/', root = resolve('site');
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.svg':'image/svg+xml','.otf':'font/otf','.woff':'font/woff','.woff2':'font/woff2'};
const LOADING = 'first time takes longest';
const browser = await chromium.launch({headless:true});
try {
  const page = await browser.newPage({viewport:{width:1272,height:664}, serviceWorkers:'block'});
  await page.route(entry + '**', async route => {
    if (route.request().url() === entry + 'scummvm.js') {
      // The same deterministic engine boundary the reflow check uses, with the start
      // held back so the loading screen is genuinely shown and announced.
      return route.fulfill({contentType:'text/javascript', body:`
        window.FS = {syncfs:()=>{},stat:()=>{throw Error('No save');}};
        setTimeout(()=>window.Module.onRuntimeInitialized(),600);
        window.__skyHotspots = {screen:100, mode:0, items:[
          {id:801,name:'Metal door',x:20,y:20,w:24,h:22},
          {id:802,name:'Control panel',x:70,y:60,w:30,h:25},
          {id:803,name:'Overhead walkway',x:175,y:43,w:36,h:25},
          {id:804,name:'Storage locker',x:255,y:132,w:30,h:35},
          {id:805,name:'Emergency exit',x:100,y:120,w:43,h:35}
        ]};
        window.bassPieces.keepAll=()=>{};
      `});
    }
    const file = resolve(root, decodeURIComponent(new URL(route.request().url()).pathname.slice('/bass/'.length)) || 'index.html');
    if (!file.startsWith(root + '/')) return route.abort();
    try {
      if (!(await stat(file)).isFile()) return route.continue();
      await route.fulfill({body:await readFile(file), contentType:mime[extname(file)] || 'application/octet-stream'});
    } catch (error) { if (error.code === 'ENOENT') await route.abort(); else throw error; }
  });
  await page.addInitScript(() => {
    localStorage.setItem('bass-prefs', JSON.stringify({
      game:{music:0,largeText:false},voice:{enabled:false},
      scan:{mode:'manual',filter:50,interval:1000,parking:'off'}
    }));
  });
  const announcer = () => page.evaluate(() => document.getElementById('announcer').textContent);
  const press = async key => { await page.keyboard.press(key); await page.waitForTimeout(85); };
  const choose = async id => {
    for (let i = 0; i < 10; i++) {
      if (await page.locator('#menu button.sel').getAttribute('data-id', {timeout:200}).catch(() => null) === id) { await press('Enter'); return; }
      await press('Space');
    }
    throw new Error('Could not select ' + id);
  };

  await page.goto(entry, {waitUntil:'domcontentloaded'});
  await page.locator('#menu [data-id=new]').waitFor();
  await choose('new');
  // The loading screen says so, in the announcer as well as on the page.
  await page.waitForFunction(text => document.getElementById('announcer').textContent.toLowerCase().includes(text), LOADING, {timeout:5000});
  console.log('PASS the loading screen is announced');
  // Once the picture starts, the loading line must not be left behind in the region,
  // and the screen that replaced it still announces its own first choice.
  await page.locator('#menu [data-id=walk]').waitFor({timeout:30000});
  await page.waitForTimeout(300);
  const left = await announcer();
  assert.doesNotMatch(left.toLowerCase(), new RegExp(LOADING), 'the loading announcement outlived the loading screen: ' + JSON.stringify(left));
  console.log('PASS the loading announcement is cleared when the game starts (' + JSON.stringify(left) + ')');
  // A choice still announces itself after the screen has changed.
  await press('Space');
  await page.waitForTimeout(300);
  const now = await announcer();
  assert.match(now, /door|panel|walkway|locker|exit/i, 'a choice announced nothing after the screen changed: ' + JSON.stringify(now));
  console.log('PASS choices still announce themselves (' + JSON.stringify(now) + ')');
} finally { await browser.close(); }
