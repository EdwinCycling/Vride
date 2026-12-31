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
  const respond=()=>res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
  const delay=Number(process.env.VRIDE_SLOW_CATALOGUE_MS)||0;
  if(delay&&/^\/assets\/route-catalogue\/(base|trials|beta|simulations)-/.test(p))setTimeout(respond,delay);
  else respond();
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
 if(process.env.VRIDE_TEST_LANGUAGE)await evaluate('window.ICSA_I18N?.setLanguage('+JSON.stringify(process.env.VRIDE_TEST_LANGUAGE)+')');
 const beforeResources=await evaluate('performance.getEntriesByType("resource").length');const startTime=Date.now();
 await evaluate(`window.__pickerLoadSamples=[];new MutationObserver(()=>{const n=document.querySelector('.rl-load-notice'),p=n?.querySelector('[role=progressbar]');if(!n||n.hidden||!p||p.hidden)return;const sample=[n.querySelector('.rl-load-label')?.textContent,p.getAttribute('aria-valuenow'),p.getAttribute('aria-valuemax')].join('|');if(window.__pickerLoadSamples.at(-1)!==sample)window.__pickerLoadSamples.push(sample);}).observe(document.getElementById('routeLibraryDialog'),{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','aria-valuenow']});document.getElementById('openRouteLibrary').click();`);
 await until('document.querySelectorAll(".rl-card").length>0');
 await until('document.querySelector(".rl-load-notice")?.hidden===true');
 if(Number(process.env.VRIDE_SLOW_CATALOGUE_MS)>0){
  const samples=await evaluate('window.__pickerLoadSamples');
  if(!samples.some(s=>{const [,n,total]=s.split('|');return Number(n)>0&&Number(n)<Number(total);}))throw Error('Missing measured loading progress '+JSON.stringify(samples));
  console.log('Measured loading updates '+samples.length+'; '+samples[0]);
 }
 console.log('Route picker ready in '+(Date.now()-startTime)+' ms');
 const layout=await evaluate('(()=>{const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};return {dialog:box("#routeLibraryDialog"),search:box(".rl-search"),country:box(".rl-country-filter"),collections:[...document.querySelectorAll("[data-rl-collection]")].map(e=>e.dataset.rlCollection),cards:document.querySelectorAll(".rl-card").length}})()');
 console.log(JSON.stringify(layout));
 if(await evaluate('!!document.querySelector("[data-rl-action=map]")||!document.querySelector(".route-card[data-route=world-map]").hidden'))throw Error('World atlas entry still visible');
 console.log('Initial resource count '+await evaluate('performance.getEntriesByType("resource").length')+' before '+beforeResources);
 const recommended=await evaluate('[...document.querySelectorAll(".rl-card")].slice(0,6).map(x=>x.dataset.rlRoute)');console.log('First six '+JSON.stringify(recommended));
 if(!['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken','sim-sellaronda-forward','sim-sellaronda-reverse','sim-marmotte-glandon','sim-marmotte-croix'].every((id,i)=>recommended[i]===id))throw Error('Recommended route order regression');
 if(layout.dialog.w!==1440||layout.dialog.h!==900||Math.abs(layout.search.y-layout.country.y)>2||layout.cards>12||!layout.collections.includes('world')||!layout.collections.includes('marmotte')||!layout.collections.includes('specials')||layout.collections.includes('france'))throw Error('Desktop layout failed');
 const herriot=layout.collections.filter(id=>id.startsWith('herriot-'));
 if(herriot.length!==1||herriot[0]!=='herriot-country')throw Error('Expected one James Herriot collection');
 await evaluate('document.querySelector("[data-rl-collection=herriot-country]").click()');
 await until('document.querySelector("[data-rl-collection=herriot-country]")?.getAttribute("aria-pressed")==="true"');
 while(await evaluate('!!document.querySelector(".rl-more")&&!document.querySelector(".rl-more").hidden'))await evaluate('document.querySelector(".rl-more").click()');
 if(!await evaluate('!!document.querySelector(".rl-card[data-rl-route^=herriot-short-]")'))throw Error('Short Herriot routes missing from unified collection');
 await evaluate('document.querySelector("[data-rl-collection=herriot-country]").click()');
 const interactionMs=await evaluate(`(()=>{const s=document.querySelector('[data-rl-sort]'),start=performance.now();for(let i=0;i<20;i++){s.value=i%2?'eta-asc':'eta-desc';s.dispatchEvent(new Event('change',{bubbles:true}));}s.value='';s.dispatchEvent(new Event('change',{bubbles:true}));return (performance.now()-start)/21;})()`);console.log('Mean filter/sort render '+interactionMs.toFixed(2)+' ms');
 const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('route-picker-desktop.png',Buffer.from(shot.data,'base64'));
 await evaluate('document.querySelector(".rl-more").click()');
 await until('document.querySelectorAll(".rl-card").length>12');
 const firstPage=await evaluate('document.querySelectorAll(".rl-card").length');
 while(await evaluate('!!document.querySelector(".rl-more")&&!document.querySelector(".rl-more").hidden'))await evaluate('document.querySelector(".rl-more").click()');
 const catalogue=await evaluate(`(()=>{const cards=[...document.querySelectorAll('.rl-card')];return {total:cards.length,displayed:Number(document.querySelector('.rl-count').textContent.split(' ')[0]),unique:new Set(cards.map(x=>x.dataset.rlRoute)).size,withoutFlag:cards.filter(x=>!x.querySelector('.rl-country')).map(x=>x.dataset.rlRoute),withoutArtwork:cards.filter(x=>!x.querySelector('.rl-tile-art svg,.rl-tile-art img')).map(x=>x.dataset.rlRoute),profileArtwork:cards.filter(x=>x.querySelector('.rl-tile-art svg[aria-label^="Hoogteprofiel"]')).length,resources:performance.getEntriesByType('resource').length,track:cards.find(x=>x.dataset.rlRoute==='track-one')?.textContent};})()`);
 console.log('Catalogue '+JSON.stringify(catalogue)+'; pages '+layout.cards+' → '+firstPage);
 const groups=await evaluate(`(()=>{let current='';return [...document.querySelectorAll('.rl-group-heading,.rl-card')].map(e=>{if(e.matches('.rl-group-heading')){current=e.textContent;return null;}return {group:current,id:e.dataset.rlRoute,distance:e.dataset.rlDistance===''?null:Number(e.dataset.rlDistance)};}).filter(Boolean)})()`);
 const shortIds=groups.filter(x=>x.group.startsWith('Korte ritten')).map(x=>x.id);
 const promoted=groups.filter(x=>['Aanbevolen ritten','Volledige ritten'].includes(x.group));console.log('Recommended/full '+promoted.length+'; min exact metres '+Math.min(...promoted.map(x=>x.distance))+'; short rides grouped last '+shortIds.length);if(promoted.some(x=>x.id!=='track-one'&&(x.distance===null||x.distance<8000)))throw Error('Promoted route shorter than 8 km');if(shortIds.includes('track-one')||!shortIds.includes('live-profile-flat')||!groups.find(x=>x.id==='track-one')?.group.startsWith('Aanbevolen'))throw Error('Short ride prominence regression');
 const descriptions=await evaluate(`[...document.querySelectorAll('.rl-card')].map(x=>[x.dataset.rlRoute,x.title])`);
 const banned=/berijdbare simulatie|controleer echte wegen|virtueel aangevuld|testtraject|QA|geometry revision/i;
 if(descriptions.length!==catalogue.total||descriptions.some(([id,copy])=>!copy||banned.test(copy)))throw Error('Missing or technical route description');
 console.log('Editorial descriptions '+descriptions.length+'; featured samples '+JSON.stringify(descriptions.slice(0,6)));
 for(const id of ['sim-coast-hoeken-noordwijk','sim-marmotte-glandon','sim-glandon-north-forward-part-2','coral-passage','track-one','pine-mtb','live-profile-wall']){
  await evaluate('document.querySelector('+JSON.stringify('[data-rl-route="'+id+'"]')+').click()');
  await until('!document.querySelector(".rl-detail").hidden');
  const detail=await evaluate(`({copy:document.querySelector('.rl-hero>div>p:not(.rl-eyebrow)')?.textContent,provenance:document.querySelector('.rl-provenance')?.textContent})`);
  if(!detail.copy||banned.test(detail.copy)||!detail.provenance)throw Error('Editorial detail '+id+' '+JSON.stringify(detail));
  console.log('Editorial detail '+id+': '+detail.copy);
  await evaluate('document.querySelector("[data-rl-action=back]").click()');
  await until('!document.querySelector(".rl-discover").hidden');
 }
 if(catalogue.total!==catalogue.unique||catalogue.total!==catalogue.displayed||catalogue.total<330||catalogue.withoutFlag.length||catalogue.withoutArtwork.length||!catalogue.track?.includes('Papendal')||!catalogue.track?.includes('Nederland'))throw Error('Catalogue preview/flag check failed');
 await evaluate('document.querySelector("[data-rl-collection=specials]").click()');
 await until('document.querySelector("[data-rl-collection=specials]").getAttribute("aria-pressed")==="true"');
 const specials=await evaluate('document.querySelector(".rl-count").textContent');console.log('Specials '+specials);
 const highlightIds=await evaluate('[...document.querySelectorAll(".rl-card")].slice(0,8).map(x=>x.dataset.rlRoute)');console.log('Highlighted specials '+JSON.stringify(highlightIds));
 if(!['windy-ride','coral-passage','emerald-canopy','fjord-frost','mountain-of-death','track-one','sahara','pine-mtb'].every((id,i)=>highlightIds[i]===id))throw Error('Special highlights order regression');
 while(await evaluate('!!document.querySelector(".rl-more")&&!document.querySelector(".rl-more").hidden'))await evaluate('document.querySelector(".rl-more").click()');
 const specialIds=await evaluate('[...document.querySelectorAll(".rl-card")].map(x=>x.dataset.rlRoute)');
 for(const id of ['windy-ride','coral-passage','emerald-canopy','fjord-frost','mountain-of-death','track-one'])if(!specialIds.includes(id))throw Error('Missing special '+id);
 await evaluate('document.querySelector("[data-rl-collection=specials]").click()');
 await evaluate('(()=>{const sort=document.querySelector("[data-rl-sort]");sort.value="eta-asc";sort.dispatchEvent(new Event("change",{bubbles:true}));})()');
 await until('document.querySelector(".rl-group-heading")?.textContent==="Kortste duur eerst"');
 while(await evaluate('!!document.querySelector(".rl-more")&&!document.querySelector(".rl-more").hidden'))await evaluate('document.querySelector(".rl-more").click()');
 const eta=await evaluate(`[...document.querySelectorAll('.rl-card')].map(x=>x.querySelector('.rl-eta-ribbon')?.dataset.rlEta??null)`);console.log('Sorted ETA sample '+JSON.stringify(eta.slice(0,5))+'..'+JSON.stringify(eta.slice(-5)));
 const seconds=t=>t===null?Infinity:Number(t);
 if(eta.some((value,i)=>i>0&&seconds(value)<seconds(eta[i-1])))throw Error('ETA page ordering regression');
 await evaluate('(()=>{const sort=document.querySelector("[data-rl-sort]");sort.value="";sort.dispatchEvent(new Event("change",{bubbles:true}));})()');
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
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await evaluate('(()=>{const q=document.querySelector("input[name=q]");q.value="Coral Passage";q.dispatchEvent(new Event("input",{bubbles:true}));})()');
 await until('!!document.querySelector('+JSON.stringify('[data-rl-route="coral-passage"]')+')');
 await evaluate('document.querySelector('+JSON.stringify('[data-rl-route="coral-passage"]')+').click()');
 await until('!document.querySelector(".rl-detail").hidden');
 await evaluate('document.querySelector("[data-rl-action=start]").click()');
 await until('document.querySelector("#indoorRideSetupDialog")?.open');
 const prepared=await evaluate('({name:document.querySelector("#indoorSummaryName").textContent,atlas:document.querySelector("#worldMapDialog").open})');
 if(prepared.atlas||!prepared.name.includes("Coral Passage"))throw Error('Existing WORLD circuit preparation regression '+JSON.stringify(prepared));
 console.log('WORLD circuit prepared without atlas '+JSON.stringify(prepared));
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
