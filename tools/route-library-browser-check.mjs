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
   .replace(/<script type="module" src="\/firebase\/companion-desktop\.js(?:\?[^"]*)?"><\/script>/g,'')
   // This smoke test exercises timing and navigation. Use a smaller terrain grid in the test server only.
   .replace('WORLD_ROUTE ? Math.min(900, Math.round(760 + sceneQuality * 100)) : 192','WORLD_ROUTE ? 96 : 96')
   // Accelerate the isolated test trainer to cover a full mountain course in headless Chrome.
   .replace('?5000:360, localTestSpeedValue','?5000:3600, localTestSpeedValue')
   // Skip GPU drawing in this navigation and timing smoke test.
   .replace('rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);','void frameNow;'));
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
 const until=async (expression,timeout=45000)=>{
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){try{if(await evaluate(expression))return;}catch{}await sleep(500);}
  const state=await evaluate('({url:location.href,ready:document.readyState,activity:typeof window.beginIcsActivity,landing:document.getElementById("landing")?.className,dialog:document.getElementById("routeLibraryDialog")?.open,ride:{distance:window.icsaActivity?.distanceMeters,duration:window.icsaActivity?.durationSeconds,trial:window.icsaActivity?.timeTrial?.status},boot:window.__ICSA_BOOT?.stage,progress:window.__ICSA_BOOT?.progress,failure:window.__ICSA_BOOT?.failure,view:document.querySelector("[name=view]")?.value,query:document.querySelector(".rl-search input")?.value,count:document.querySelector(".rl-count")?.textContent,ids:[...document.querySelectorAll("[data-rl-route]")].slice(0,5).map(x=>x.dataset.rlRoute),body:document.body?.innerText.slice(0,250)})').catch(()=>null);
  throw Error('Timed out: '+expression+' '+JSON.stringify({state,errors:errors.slice(-5)}));
 };
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"try{sessionStorage.setItem('icsa-test-trainer','1')}catch{}"});
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/ride.html?testTrainer=1&testSpeedKmh=3600'});
 await until('typeof window.beginIcsActivity==="function" && !!document.getElementById("openRouteLibrary")');
 await evaluate('document.getElementById("openRouteLibrary").click()');
 await until('!!document.querySelector("[data-rl-route]")');
 await evaluate('(()=>{const s=document.querySelector(".rl-country-filter select");s.value="FR";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 await until('document.querySelectorAll(".rl-card").length>0 && [...document.querySelectorAll(".rl-card")].every(c=>c.querySelector("[aria-label=Frankrijk]"))');
 console.log('Country filter and flags passed');
 await evaluate('document.querySelector("[data-rl-action=reset]").click();document.querySelector("[data-rl-view=time-trial]").click()');
 await until('document.querySelectorAll(".rl-card").length>0 && [...document.querySelectorAll(".rl-card")].every(c=>c.querySelector(".rl-time-badge"))');
 console.log('Time trial filter passed');
 await evaluate('document.querySelector("[data-rl-view=all]").click();document.querySelector("[data-rl-action=reset]")?.click();document.querySelector("[data-rl-view=climb]").click()');
 await until('!!document.querySelector("[data-rl-route=sim-glandon-north-forward-half-1]")');
 await evaluate('document.querySelector("[data-rl-route=sim-glandon-north-forward-half-1]").click()');
 await until('document.querySelector(".rl-detail h3")?.textContent.includes("Glandon")');
 await evaluate('document.querySelector("[data-rl-action=back]").click();document.querySelector("[data-rl-action=gpx]").click()');
 await until('!!document.getElementById("gpxImportDialog")?.open');
 await evaluate('document.getElementById("cancelGpxImport").click()');
 await until('!!document.getElementById("routeLibraryDialog")?.open');
 console.log('Glandon detail and separate GPX flow passed');
 await evaluate('document.querySelector("[data-rl-view=climb]").click()');
 await evaluate('(()=>{const q=document.querySelector(".rl-search input");q.value="Stelvio";q.dispatchEvent(new Event("input",{bubbles:true}));})()');
 await until('!!document.querySelector("[data-rl-route=tt-mountain-stelvio-ai-climb-main-a-up]")');
 await evaluate('document.querySelector("[data-rl-route=tt-mountain-stelvio-ai-climb-main-a-up]").click()');
 await until('document.querySelector(".rl-detail h3")?.textContent.includes("Stelvio")');
 await until('!!document.querySelector("[data-rl-action=start]") && !!document.querySelector("[data-rl-action=start-trial]")');
 console.log('Stelvio ride and time trial choices passed');
 await evaluate('document.querySelector("[data-rl-action=back]").click();document.querySelector("[data-rl-view=time-trial]").click();document.querySelector("[data-rl-trial-category=mountain]").click();');
 await until('document.querySelector("[data-rl-trial-category=mountain]")?.getAttribute("aria-pressed")==="true" && !document.querySelector(".rl-trial-tools").hidden');
 await evaluate('(()=>{const q=document.querySelector(".rl-search input");q.value="Stelvio";q.dispatchEvent(new Event("input",{bubbles:true}));})()');
 await until('!!document.querySelector("[data-rl-route=tt-mountain-stelvio-ai-climb-main-a-up]")');
 await evaluate('document.querySelector("[data-rl-route=tt-mountain-stelvio-ai-climb-main-a-up]").click()');
 await until('!!document.querySelector("[data-rl-action=start-trial]") && !!document.querySelector(".rl-trial-records")');
 await evaluate('document.querySelector("[data-rl-action=start-trial]").click()').catch(()=>{});
 await until('new URLSearchParams(location.search).get("timed")==="1" && !!document.getElementById("indoorRideSetupDialog")?.open',600000);
 await evaluate('document.getElementById("startRide").click()');
 await until('!!window.icsaActivity?.timeTrial || !document.getElementById("pedalStartNow")?.hidden');
 await evaluate('if(!document.getElementById("pedalStartNow")?.hidden)document.getElementById("pedalStartNow").click()');
 await until('!!window.icsaActivity?.timeTrial && !document.getElementById("timeTrialHud").hidden');
 console.log('Timed mountain HUD passed');
 await until('!!window.vrideGetWorldTimeTrialRecords?.().get("tt-mountain-stelvio-ai-climb-main-a-up")',150000);
 console.log('Timed mountain finish and saved personal record passed');
 if(errors.length)throw Error('Page exceptions: '+JSON.stringify(errors.slice(-5)));
}finally{
 ws?.close();chrome.kill();server.close();
 const resolved=path.resolve(profile),temp=path.resolve(os.tmpdir());
 if(path.dirname(resolved)===temp&&path.basename(resolved).startsWith('vride-library-check-')){
  await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),sleep(2000)]);
  try{fs.rmSync(resolved,{recursive:true,force:true,maxRetries:4,retryDelay:300});}catch{}
 }
}
