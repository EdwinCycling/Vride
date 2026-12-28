// Isolated Chrome smoke test. Requires Node 22 and a local Chrome executable.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';

const root=process.cwd(), profile=fs.mkdtempSync(path.join(os.tmpdir(),'vride-library-check-'));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
 '.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(p.split('/').some(s=>s.startsWith('.'))||/^\/(tools|node_modules|output|netlify)(\/|$)/.test(p)){res.writeHead(404).end();return;}
 const file=path.resolve(root,'.'+p);
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(error,bytes)=>{
  if(error){res.writeHead(404).end();return;}
  if(p==='/ride.html')bytes=Buffer.from(bytes.toString('utf8')
   .replace(/<script src="\/(?:account-bootstrap|account-ui)\.js"><\/script>/g,'')
   .replace(/<script type="module" src="\/firebase\/companion-desktop\.js"><\/script>/g,''));
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 });
});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const executable=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chrome=spawn(executable,['--headless=new','--no-sandbox','--disable-gpu-sandbox','--use-angle=swiftshader',
 '--enable-unsafe-swiftshader','--disable-background-networking','--remote-debugging-port=0',
 '--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore',windowsHide:true});
let ws;
try{
 let targets;
 for(let i=0;i<80;i++){try{
  const debug=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);
  targets=await(await fetch('http://127.0.0.1:'+debug+'/json/list')).json();break;
 }catch{await sleep(250);}}
 if(!targets?.length)throw Error('Chrome did not start');
 ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let sequence=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(m.error):p?.resolve(m.result);}
  else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
 };
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++sequence,timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},30000);
  pending.set(id,{resolve:v=>{clearTimeout(timeout);resolve(v);},reject:e=>{clearTimeout(timeout);reject(e);}});
  ws.send(JSON.stringify({id,method,params}));
 });
 const evaluate=async expression=>{
  const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??'Evaluation failed');
  return result.result.value;
 };
 const until=async expression=>{
  const deadline=Date.now()+150000;
  while(Date.now()<deadline){try{if(await evaluate(expression))return;}catch{}await sleep(500);}
  const state=await evaluate('({url:location.href,ready:document.readyState,activity:typeof window.beginIcsActivity,landing:document.getElementById("landing")?.className,dialog:document.getElementById("routeLibraryDialog")?.open,body:document.body?.innerText.slice(0,250)})').catch(()=>null);
  throw Error('Timed out: '+expression+' '+JSON.stringify({state,errors:errors.slice(-5)}));
 };
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 await send('Network.setBypassServiceWorker',{bypass:true});
 // Exercise ordinary non-WORLD entry as well as the optional test-trainer mode.
 if(process.env.VRIDE_TEST_TRAINER==='1')await send('Page.addScriptToEvaluateOnNewDocument',{source:"try{sessionStorage.setItem('icsa-test-trainer','1')}catch{}"});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/ride.html'});
 await until('typeof window.beginIcsActivity==="function" && !!document.getElementById("openRouteLibrary")');
 const startTime=Date.now();
 await evaluate('document.getElementById("openRouteLibrary").click()');
 await until('document.querySelectorAll(".rl-card").length>0');
 console.log('Route picker ready in '+(Date.now()-startTime)+' ms');
 const layout=await evaluate('(()=>{const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};return {dialog:box("#routeLibraryDialog"),search:box(".rl-search"),country:box(".rl-country-filter"),collections:[...document.querySelectorAll("[data-rl-collection]")].map(e=>e.dataset.rlCollection),cards:document.querySelectorAll(".rl-card").length}})()');
 console.log(JSON.stringify(layout));
 if(layout.dialog.w!==1440||layout.dialog.h!==900||Math.abs(layout.search.y-layout.country.y)>2||layout.cards>40||!layout.collections.includes('world')||!layout.collections.includes('marmotte'))throw Error('Desktop layout failed');
 const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('route-picker-desktop.png',Buffer.from(shot.data,'base64'));
 await evaluate('document.querySelector(".rl-more").click()');
 await until('document.querySelectorAll(".rl-card").length>40');
 await evaluate('(()=>{const s=document.querySelector(".rl-country-filter select");s.value="world-tour";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 await until('document.querySelectorAll(".rl-card").length>0');
 await evaluate('document.querySelector("[data-rl-collection=world]").click()');
 await until('document.querySelector("[data-rl-collection=world]").getAttribute("aria-pressed")==="true" && document.querySelectorAll(".rl-card").length>0');
 await evaluate('document.querySelector(".rl-card").click()');
 await until('!document.querySelector(".rl-detail").hidden');
 await evaluate('document.querySelector("[data-rl-action=back]").click()');
 await until('!document.querySelector(".rl-discover").hidden');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 const mobile=await evaluate('(()=>{const a=document.querySelector(".rl-search").getBoundingClientRect(),b=document.querySelector(".rl-country-filter").getBoundingClientRect(),d=document.querySelector("#routeLibraryDialog").getBoundingClientRect();return {searchY:a.y,countryY:b.y,width:d.width,height:d.height,scroll:document.querySelector(".rl-content").scrollWidth,client:document.querySelector(".rl-content").clientWidth}})()');
 console.log('Mobile '+JSON.stringify(mobile));
 if(mobile.width!==390||mobile.height!==844||mobile.countryY<=mobile.searchY||mobile.scroll>mobile.client)throw Error('Mobile layout failed');
 if(errors.length)throw Error('Page exceptions: '+JSON.stringify(errors.slice(-5)));
 console.log('Route picker browser checks passed');
}finally{
 ws?.close();chrome.kill();server.close();
 const resolved=path.resolve(profile),temp=path.resolve(os.tmpdir());
 if(path.dirname(resolved)===temp&&path.basename(resolved).startsWith('vride-library-check-')){
  await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),sleep(2000)]);
  try{fs.rmSync(resolved,{recursive:true,force:true,maxRetries:4,retryDelay:300});}catch{}
 }
}
