// Real ScummVM engine and staged offline snapshot. The small parent fixture
// follows the Hub protocol; the separate integration test uses the full Hub.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('_site'),manifest=JSON.parse(await readFile(resolve(root,'offline-manifest.json'),'utf8'));
const profile='0123456789abcdef0123456789abcdef',hits=[];
const fixture=`<!doctype html><html><body><button id="launch">Launch</button><div id="holder"></div><script>
window.launch=()=>{const frame=document.createElement('iframe');frame.id='game';frame.title='Beneath a Steel Sky';frame.sandbox='allow-scripts allow-same-origin allow-pointer-lock';frame.allow='autoplay; fullscreen';frame.style='width:100%;height:90vh;border:0';frame.src='/bass/?hubOffline=1&hubOfflineVersion=${manifest.version}&hubProfile=${profile}';document.getElementById('holder').replaceChildren(frame);};
addEventListener('message',e=>{const f=document.querySelector('#game');if(e.origin!==location.origin||e.source!==f?.contentWindow)return;
if(e.data?.type==='narbe-scan-settings-request')f.contentWindow.postMessage({type:'narbe-scan-settings-changed',settings:{autoScan:false,scanInterval:1000,parking:'off',waitForSpeech:true,inputSensitivity:50}},location.origin);
if(e.data?.type==='narbe-voice-settings-request')f.contentWindow.postMessage({type:'narbe-voice-settings-changed',settings:{ttsEnabled:true,voiceName:'Cloud'}},location.origin);
if(e.data?.action==='focusBackButton'){f.remove();document.getElementById('launch').focus();}});
</script></body></html>`;
const parentWorker="self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open('bass-fixture-shell');await c.add('/switch/');await self.skipWaiting()})()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.match('/switch/'))})";
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.svg':'image/svg+xml','.otf':'font/otf'};
const server=createServer(async(req,res)=>{const p=new URL(req.url,'http://localhost').pathname;hits.push(p);const out=(code,type,data)=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});res.end(data)};
if(p==='/switch/')return out(200,'text/html',fixture);if(p==='/switch/worker.js')return out(200,'text/javascript',parentWorker);if(!p.startsWith('/bass/'))return out(404,'text/plain','not found');
const f=resolve(root,decodeURIComponent(p.slice(6))||'index.html');if(!f.startsWith(root+'/'))return out(404,'text/plain','not found');
try{out(200,types[extname(f)]||'application/octet-stream',await readFile(f))}catch{out(404,'text/plain','not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1366,height:768}});
let tab;const errors=[];
try{
 await context.addInitScript(()=>{if(!location.pathname.startsWith('/bass/'))return;window.spoken=[];Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:function(t){this.text=t}});Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{name:'Cloud',lang:'en-GB',localService:false}],cancel(){},speak(u){spoken.push(u.voice?.name);setTimeout(()=>u.onend?.(),0)},addEventListener(){}}});Object.defineProperty(navigator,'requestMIDIAccess',{configurable:true,value:()=>new Promise(()=>{})})});
 const attach=async()=>{tab=await context.newPage();tab.on('pageerror',e=>errors.push(e.message));await tab.goto(origin+'/switch/');};
 await attach();
 // Same manifest/hash checks and pointer layout as the real Hub installer.
 await tab.evaluate(async()=>{const root=new URL('/bass/',location.origin),get=p=>fetch(new URL(p,root),{cache:'no-store'}),sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
 const m=await(await get('offline-manifest.json')).json();if(await sha(new TextEncoder().encode(JSON.stringify(m.files)))!==m.version)throw Error('manifest hash');
 const cacheName='switch-hub-offline-v1:bass:'+m.version,cache=await caches.open(cacheName);
 for(const f of m.files){const r=await get(f.path),data=await r.clone().arrayBuffer();if(!r.ok||data.byteLength!==f.bytes||await sha(data)!==f.sha256)throw Error('invalid '+f.path);await cache.put(new URL(f.path,root).href,r)}
 const game=await(await cache.match(new URL('hub.config.json',root))).json();
 await(await caches.open('switch-hub-offline-meta-v1')).put(new URL('offline-installed.json',root).href,new Response(JSON.stringify({...m,cacheName,game:{...game,path:'/bass/'}})));
 const reg=await navigator.serviceWorker.register(new URL('offline-worker.js',root),{scope:'/bass/'});const start=Date.now();while(!reg.active||reg.active.state!=='activated'){if(Date.now()-start>15000)throw Error('worker activation');await new Promise(r=>setTimeout(r,100))}
 await navigator.serviceWorker.register('/switch/worker.js',{scope:'/switch/'});await navigator.serviceWorker.ready;
 });
 await context.setOffline(true);const before=hits.length;
 async function launch(){await tab.evaluate(()=>launch());await tab.frameLocator('#game').locator('#menu button').first().waitFor({timeout:60000});const f=tab.frames().find(f=>f.url().includes('/bass/'));await f.locator('#title').click();assert.match(await f.locator('#text').innerText(),/Offline choice speech is unavailable/);return f}
 async function choose(f,id){const b=f.locator('#menu button[data-id="'+id+'"]');await b.waitFor({timeout:60000});for(let n=0;!(await b.evaluate(e=>e.classList.contains('sel')));n++){assert(n<25,'unreachable '+id);await tab.keyboard.press('Space',{delay:35});await tab.waitForTimeout(160)}await tab.keyboard.press('Enter',{delay:35});await tab.waitForTimeout(300)}
 let f=await launch();await choose(f,'new');const room=f.locator('#menu [data-id=walk]');
 for(let i=0;i<10&&!await room.count();i++){await f.locator('#menu [data-id=scene], #menu [data-id=walk]').first().waitFor({timeout:90000});if(await room.count())break;await choose(f,'scene');await tab.waitForTimeout(1600)}
 await room.waitFor({timeout:90000});const place=await f.evaluate(()=>bassTest.E.snapshot().screen),rung=f.getByRole('button',{name:'Rung',exact:true});await choose(f,await rung.getAttribute('data-id'));await choose(f,'act');await room.waitFor();await rung.waitFor({state:'detached',timeout:30000});
 await choose(f,'menu');await choose(f,'save');await f.locator('#menu [data-id=ok]').waitFor({timeout:60000});assert.equal(await f.locator('#title').innerText(),'Saved');
 const kept=await f.evaluate(()=>bassTest.E.keptTime('own0'));assert(kept>0);await choose(f,'ok');await choose(f,'exit');await choose(f,'yes');await tab.locator('#game').waitFor({state:'detached',timeout:60000});
 const cdp=await context.newCDPSession(tab);await cdp.send('ServiceWorker.enable');await cdp.send('ServiceWorker.stopAllWorkers');await cdp.detach();await tab.close();await attach();
 f=await launch();await choose(f,'on');await f.locator('#menu [data-id=walk]').waitFor({timeout:90000});assert.equal(await f.evaluate(()=>bassTest.E.snapshot().screen),place);assert.equal(await f.evaluate(()=>bassTest.E.keptTime('own0')),kept);assert.equal(await f.getByRole('button',{name:'Rung',exact:true}).count(),0);
 assert.deepEqual(await f.evaluate(()=>spoken),[]);assert(!(await f.evaluate(()=>caches.keys())).includes('bass-cd-1'));assert(!hits.slice(before).some(p=>p.startsWith('/bass/')&&!p.endsWith('/offline-worker.js')),JSON.stringify(hits.slice(before)));assert.deepEqual(errors,[]);
 console.log('PASS actual engine offline: verified snapshot, Rung, save and exit, worker-stop cold resume, no duplicate cache/network');
}finally{await context.close();await browser.close();server.close()}
