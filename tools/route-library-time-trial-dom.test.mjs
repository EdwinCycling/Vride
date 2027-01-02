import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';
import {HILL_GATE_PUBLIC_REVISION,hillGateAtlasGraph,hillGateRenderedGraph} from '../assets/hill-gate-graph-provider.mjs';
import {PINE_TRAILHEAD_PUBLIC_REVISION,createPineTrailheadRoundabout,pineTrailheadAtlasGraph} from '../assets/pine-trailhead-roundabout.mjs';
import {windyBayCatalogueGraph} from '../assets/windy-bay-graph-provider.mjs';
import {worldLibraryRoutes,isRideSelectionOption,isTimeTrialRoute} from '../assets/route-library-data.mjs';
import {summarizeWorldCircuit} from '../assets/world-route-comparison.js';
import {sienaNativeCatalogue} from '../assets/siena-native-route.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fileFetch=async url=>new Response(await fs.readFile(fileURLToPath(url)));
const siena=await sienaNativeCatalogue({fetcher:fileFetch});
const physical=buildWorldRouteGeometry(WORLD_MAP_GRAPH);harmonizeWorldRouteElevations(physical);
let graph=WORLD_MAP_GRAPH;
if(HILL_GATE_PUBLIC_REVISION){
 const hill=hillGateRenderedGraph(physical,true);
 let rendered=hill;graph=hillGateAtlasGraph(WORLD_MAP_GRAPH,hill);
 if(PINE_TRAILHEAD_PUBLIC_REVISION){rendered=createPineTrailheadRoundabout(hill);graph=pineTrailheadAtlasGraph(graph,rendered);}
 graph=windyBayCatalogueGraph(graph,rendered);
}
const trials=worldLibraryRoutes({graph,definitions:WORLD_TIME_TRIALS,
 compile:compileWorldTimeTrial,summarize:summarizeWorldCircuit});
assert.equal(trials.length,192);
assert.equal(trials.filter(isRideSelectionOption).length,192);
const timed=trials.filter(isTimeTrialRoute);
assert.equal(timed.length,181);
assert.equal(trials.filter(r=>!isTimeTrialRoute(r)&&r.type==='descent').length,11);
const baseline=process.argv.find(a=>a.startsWith('--baseline='))?.slice(11);
const original=baseline?execFileSync('git',['show',baseline+':assets/route-library.mjs'],{cwd:root}):null;
const fixture='<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/assets/route-library.css?v=19"><style>body{font:15px Arial;background:#101b22}</style><dialog id="routeLibraryDialog"></dialog><script type="module">'+
 "const {mountRouteLibrary}=await import('/assets/route-library.mjs?fixture='+location.search);"+
 "const {siena,trials}=await (await fetch('/fixture-data')).json();let complete,finished=false;window.finishLoad=()=>complete();"+
 "const lib=mountRouteLibrary({dialog:document.querySelector('dialog'),getInitialRoutes:async()=>siena,getRoutes:async progress=>{if(finished)return [...siena,...trials];progress([...siena,...trials.slice(0,12)]);return await new Promise(resolve=>{complete=()=>{finished=true;resolve([...siena,...trials]);};});},onStart:(r,o)=>{window.started={id:r.id,timeTrial:o.timeTrial};}});"+
 "window.lib=lib;window.fixtureReady=true;await lib.open();</script>";
const data=JSON.stringify({siena,trials});
const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/fixture'){res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);return;}
  if(pathname==='/fixture-data'){res.writeHead(200,{'Content-Type':'application/json'}).end(data);return;}
  if(pathname==='/assets/route-library.mjs'&&original){res.writeHead(200,{'Content-Type':'text/javascript'}).end(original);return;}
  // The independent Limburg catalogue is irrelevant to selector state.
  if(pathname==='/assets/limburg-matrix/catalogue.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'}).end('export async function loadMatrixCatalogue(){return [];}');return;}
  if(!pathname.startsWith('/assets/'))throw Error('Not an asset');
  const file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep))throw Error('Outside root');
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(await fs.readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'vride-tt-dom-'));
const chrome=spawn(process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
 ['--headless=new','--disable-gpu','--disable-webgl','--disable-software-rasterizer','--disable-background-networking',
 '--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--window-size=1440,1000','about:blank'],
 {stdio:['ignore','ignore','pipe'],windowsHide:true});
let chromeError='';chrome.stderr.on('data',b=>{chromeError=(chromeError+b.toString()).slice(-4000);});
chrome.on('error',e=>{chromeError+=e.message;});
chrome.on('exit',(code,signal)=>{chromeError+=' exit='+code+' signal='+signal;});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let ws;
try{
 let targets;
 for(let i=0;i<80;i++){
  if(chrome.exitCode!==null)throw Error('Chrome exited: '+chromeError);
  try{const port=Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
   targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();break;}catch{await sleep(250);}
 }
 assert.ok(targets?.length,'Chrome did not start: '+chromeError);
 ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}
  else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},15000);
  pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
  ws.send(JSON.stringify({id,method,params}));
 });
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const until=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(150);}
  throw Error('Timed out: '+expression+' '+JSON.stringify(errors));};
 const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
 const state=()=>evaluate("({view:document.querySelector('[name=view]').value,collection:document.querySelector('[name=collection]').value,category:document.querySelector('[name=trialCategory]').value,q:document.querySelector('[name=q]').value,country:document.querySelector('[name=country]').value,type:document.querySelector('[name=type]').value,count:document.querySelector('.rl-count').textContent})");
 const shot=async name=>{if(!process.argv.includes('--screenshots'))return;
  const dir=path.join(root,'.vride-local','tt-selector-qa');await fs.mkdir(dir,{recursive:true});
  const {data}=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(dir,name+'.png'),Buffer.from(data,'base64'));};
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/fixture'});
 await until("!!window.fixtureReady && !!document.querySelector('[data-rl-collection=siena]') && typeof window.finishLoad==='function'");
 await click('[data-rl-collection=siena]');assert.equal((await state()).collection,'siena');
 await click('[data-rl-view=time-trial]');await sleep(200);
 if(baseline){await evaluate('window.finishLoad()');await until("document.querySelector('.rl-count').textContent==='0 tijdritten'");assert.equal((await state()).collection,'siena');await shot('01-baseline');console.log('Baseline reproduced:',await state());}
 else {
  assert.equal((await state()).collection,'');await shot('02-time-trials-loading');
  await evaluate('window.finishLoad()');await until("document.querySelector('.rl-count').textContent==='181 tijdritten'");
  await shot('03-time-trials');console.log('Full time-trial tab:',await state());
  await click('[data-rl-trial-category=mountain]');assert.equal((await state()).category,'mountain');
  await click('[data-rl-action=reset]');assert.equal((await state()).category,'');assert.equal((await state()).view,'time-trial');
  assert.match((await state()).count,/^181 tijdritten/);
  await click('.rl-more');
  assert.ok(await evaluate("document.querySelectorAll('[data-rl-route]').length>12"));
  const id=await evaluate("document.querySelector('[data-rl-route]').dataset.rlRoute");
  await click('[data-rl-route="'+id+'"]');await until("!!document.querySelector('[data-rl-action=start-trial]')");
  await click('[data-rl-action=start-trial]');await until('!!window.started');
  assert.deepEqual(await evaluate('window.started'),{id,timeTrial:true});
  await evaluate('window.lib.open()');await until("document.querySelector('dialog').open");
  await click('[data-rl-view=all]');assert.equal((await state()).view,'');assert.equal((await state()).category,'');
  await evaluate("(()=>{const q=document.querySelector('[name=q]');q.value='Stelvio AI · 1e helft';q.dispatchEvent(new Event('input',{bubbles:true}));})()");
  await evaluate("(()=>{const t=document.querySelector('[name=type]'),c=document.querySelector('[name=country]');t.value='climb';c.value='IT';t.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await sleep(200);await click('[data-rl-view=time-trial]');assert.equal((await state()).q,'Stelvio AI · 1e helft');
  assert.equal((await state()).country,'IT');assert.equal((await state()).type,'climb');
  assert.doesNotMatch((await state()).count,/^0 tijdritten/);
  await until("!!document.querySelector('[data-rl-route=tt-mountain-stelvio-ai-climb-main-a-up]')");
  await click('[data-rl-route=tt-mountain-stelvio-ai-climb-main-a-up]');
  await until("!!document.querySelector('[data-rl-action=start-trial]')");
  await click('[data-rl-action=start-trial]');
  assert.equal((await evaluate('window.started')).id,'tt-mountain-stelvio-ai-climb-main-a-up');
  await evaluate('window.lib.open()');await until("document.querySelector('dialog').open");
  await click('[data-rl-action=reset]');assert.equal((await state()).q,'');assert.equal((await state()).country,'');assert.equal((await state()).type,'');
  await click('[data-rl-view=all]');assert.match((await state()).count,/^197 routes/);
  await click('[data-rl-collection=siena]');await evaluate("window.lib.open(null,{view:'time-trial'})");
  assert.equal((await state()).collection,'');assert.equal((await state()).view,'time-trial');
  assert.equal(errors.length,0,JSON.stringify(errors));
  console.log('PASS: 192 curated rows in All, 181 timed, 11 descents; filter, detail/start callback and reopen.');
 }
}finally{
 ws?.close();chrome.kill();server.close();
 await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),sleep(2000)]);
 const resolved=path.resolve(profile);
 if(path.dirname(resolved)===path.resolve(os.tmpdir())&&path.basename(resolved).startsWith('vride-tt-dom-'))
  await fs.rm(resolved,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});
}
