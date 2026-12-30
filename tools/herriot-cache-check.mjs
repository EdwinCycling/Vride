import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

// Check a real service-worker update in the same Chrome tab and profile.
const roots=process.argv.slice(2).map(p=>fs.realpathSync(p));
if(roots.length!==2)throw Error('Usage: node tools/herriot-cache-check.mjs old-public new-public');
const releases=roots.map(root=>{
 const version=fs.readFileSync(path.join(root,'version.js'),'utf8').match(/window\.VRIDE_VERSION = '([^']+)'/)[1];
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 return {version,cache:sw.match(/const CACHE = '([^']+)'/)[1],
  graph:sw.match(/'(\/assets\/world-map-graph\.js\?v=\d+)'/)[1],
  worker:sw.match(/'(\/assets\/route-catalogue-worker\.mjs\?v=\d+)'/)[1]};
});
assert.notEqual(releases[0].version,releases[1].version);
assert.notEqual(releases[0].cache,releases[1].cache);
let active=0;
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
 '.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),root=roots[active];
 // Bootstrap without loading the app's unrelated background services.
 if(p==='/__probe.html'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>Cache check</title><script src="/version.js"></script>');return;}
 if(p==='/favicon.ico'){res.writeHead(204).end();return;}
 const file=path.resolve(root,'.'+(p==='/'?'/index.html':p));
 if(!file.startsWith(root+path.sep)||p.split('/').some(s=>s.startsWith('.'))){res.writeHead(403).end();return;}
 fs.readFile(file,(err,b)=>{if(err){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(b);
 });
});
const sleep=n=>new Promise(r=>setTimeout(r,n));
await new Promise(r=>server.listen(0,'127.0.0.1',r));
// Windows CacheStorage may exceed MAX_PATH inside a long sandbox temp path.
const profileRoot=process.env.HERRIOT_CHROME_TEMP||
 (process.platform==='win32'&&fs.existsSync('C:/workspace')?'C:/workspace':os.tmpdir());
const profile=fs.mkdtempSync(path.join(profileRoot,'hc-'));
const chrome=spawn(process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',[
 '--headless=new','--no-sandbox','--disable-gpu-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
 '--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','about:blank'
],{stdio:'ignore',windowsHide:true});
let ws;
try{
 let targets;
 for(let i=0;i<80;i++)try{
  const port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);
  targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();break;
 }catch{await sleep(250);}
 if(!targets?.length)throw Error('Chrome did not start');
 ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(!m.id)return;const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(m.error):p?.resolve(m.result);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq,t=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},120000);
  pending.set(id,{resolve:v=>{clearTimeout(t);resolve(v);},reject:e=>{clearTimeout(t);reject(e);}});ws.send(JSON.stringify({id,method,params}));
 });
 const evaluate=async expression=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??'Evaluation failed');return r.result.value;
 };
 const call=(fn,...args)=>evaluate('('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')');
 const until=async(fn,...args)=>{
  const end=Date.now()+150000;
  while(Date.now()<end){try{if(await call(fn,...args))return;}catch{}await sleep(500);}
  const state=await call(async()=>({url:location.href,ready:document.readyState,controller:!!navigator.serviceWorker.controller,
   registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>({active:r.active?.state,installing:r.installing?.state})),
   caches:await caches.keys()})).catch(()=>null);
  throw Error('Timed out: '+fn.toString()+' '+JSON.stringify(state));
 };
 const url='http://127.0.0.1:'+server.address().port;
 await send('Runtime.enable');await send('Page.enable');await send('Page.navigate',{url:url+'/__probe.html'});
 await until(()=>location.pathname==='/__probe.html'&&document.readyState!=='loading');
 await call(async()=>{await navigator.serviceWorker.register('/sw.js');return true;});
 await until(async cache=>!!navigator.serviceWorker.controller&&await caches.has(cache),releases[0].cache);
 const old=await call(async graph=>{
  const version=await(await fetch('/version.js')).text();const r=await fetch(graph);
  if(!r.ok)throw Error('Old graph unavailable');await r.text();return version;
 },releases[0].graph);
 assert(old.includes(releases[0].version));
 await until(async(cache,graph)=>!!(await(await caches.open(cache)).match(graph)),releases[0].cache,releases[0].graph);
 active=1;
 await call(async()=>{window.__hadController=navigator.serviceWorker.controller;const r=await navigator.serviceWorker.getRegistration();await r.update();return true;});
 await until(async cache=>navigator.serviceWorker.controller!==window.__hadController&&await caches.has(cache),releases[1].cache);
 // An unsigned isolated browser correctly redirects the actual ride page to the login/landing page. Keep the same controlled tab, load the current public shell and exercise its real catalogue worker without bypassing account checks.
 await send('Page.navigate',{url:url+'/__probe.html?after=1'});
 await until(version=>location.pathname==='/__probe.html'&&location.search==='?after=1'&&window.VRIDE_VERSION===version&&!!navigator.serviceWorker.controller,releases[1].version);
 const result=await call(async workerUrl=>{
  const network=await(await fetch('/version.js')).text();const shell=await(await fetch('/ride.html')).text();const loaderPath=shell.match(/assets\/route-catalogue-loader\.mjs\?v=\d+/)?.[0];const loader=loaderPath?await(await fetch('/'+loaderPath)).text():'';const worker=await import(workerUrl);const rows=[];
  await worker.buildWorldCatalogue((kind,items)=>{if(kind==='base')rows.push(...items);});
  return {version:window.VRIDE_VERSION,network,selectedRoute:rows.some(r=>r.id==='herriot-grand-tour'),
   cacheKeys:await caches.keys(),controlled:!!navigator.serviceWorker.controller,shellVersion:shell.includes('/version.js'),shellWorker:loader.includes(workerUrl.split('/').pop())};
 },releases[1].worker);
 assert.equal(result.version,releases[1].version);assert(result.network.includes(result.version));assert(result.selectedRoute);
 assert(result.controlled);assert(result.shellVersion);assert(result.shellWorker);assert(result.cacheKeys.includes(releases[1].cache));delete result.network;
 console.log(JSON.stringify({before:{version:releases[0].version,cache:releases[0].cache},after:result},null,2));
}finally{
 ws?.close();chrome.kill();server.close();
 const p=path.resolve(profile),temp=path.resolve(profileRoot);
 if(path.dirname(p)===temp&&path.basename(p).startsWith('hc-')){
  await Promise.race([new Promise(r=>chrome.once('exit',r)),sleep(2000)]);
  try{fs.rmSync(p,{recursive:true,force:true,maxRetries:4,retryDelay:300});}catch{}
 }
}
