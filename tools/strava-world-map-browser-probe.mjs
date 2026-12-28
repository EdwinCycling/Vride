import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Isolated browser probe. All route data and map tiles in this probe are synthetic.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const chrome=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const html=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/assets/vendor/leaflet/leaflet.css">
<div id="hub"></div><script type="module">
import {mountExploreHub} from '/assets/explore-hub.mjs';
import {loopWaypoints,routeMetrics} from '/assets/outdoor-routing-model.mjs';
function encode(points){let a=0,b=0,out='';const put=n=>{n=n<0?~(n<<1):n<<1;while(n>=32){out+=String.fromCharCode((32|n&31)+63);n>>=5;}out+=String.fromCharCode(n+63);};
for(const [lat,lon] of points){const x=Math.round(lat*1e5),y=Math.round(lon*1e5);put(x-a);put(y-b);a=x;b=y;}return out;}
const line=encode([[52.04,4.35],[52.05,4.36],[52.06,4.38],[52.07,4.4]]);
const rides=[{id:'strava-export-1',startedAt:'2024-02-01T10:00:00Z',name:'Oud',polyline:line},
 {id:'strava-export-2',startedAt:'2025-02-01T10:00:00Z',name:'Nieuw',polyline:encode([[52.08,4.42],[52.09,4.44],[52.10,4.45]])}];
const state={phase:'ready',rides,loaded:2,revision:1};const feed={subscribe(fn){fn(state);return()=>{};}};
const calls=[];window.vrideFirebaseAuth={authorizedFetch:async (url,options)=>{
 calls.push({url,body:options?.body});if(url==='/api/outdoor-route'){
  const q=JSON.parse(options.body),points=q.mode==='loop'?loopWaypoints(q.points[0],q.targetKm,270):q.points;
  const r=routeMetrics(points.map(p=>[...p,10]));
  return Response.json({source:'Testbron',warning:'',routes:[{...r,durationMinutes:20,source:'Testbron'}]});
 }
 return Response.json({routes:[{id:'7',name:'Bewaarde ronde',polyline:line,distanceMeters:42000,elevationMeters:100}],hasMore:false});}};
mountExploreHub(document.querySelector('#hub'),{ownerId:'A',getOwner:()=> 'A',stravaMapFeed:feed,getHeatmapYears:async()=>[2025,2024],getGpsServices:()=>({derived:{aggregatePeriod:async years=>({heatmap:{zoom:17,cells:[{x:67000,y:43000,intensity:1}]},coverage:{indexedRides:years.length,gpsRides:years.length}})}})});
window.probe={calls,openPlanner(){document.querySelector('[data-page=plan]').click();}};
</script>`;
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
const server=createServer(async(req,res)=>{try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(html);return;}
  const file=path.resolve(root,'.'+pathname);if(!file.startsWith(path.join(root,'assets')+path.sep))throw Error();
  const body=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(body);
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profileRoot=path.join(root,'.vride-local');
await mkdir(profileRoot,{recursive:true});
const profile=await mkdtemp(path.join(profileRoot,'vride-map-probe-'));
const proc=spawn(chrome,['--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
try{
  const active=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!existsSync(active);i++)await sleep(100);
  const port=Number((await readFile(active,'utf8')).split('\n')[0]);
  const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0,tiles=0;const pending=new Map(),errors=[];
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(m.error):p?.resolve(m.result);}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    else if(m.method==='Fetch.requestPaused'){tiles++;void send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,
      responseHeaders:[{name:'Content-Type',value:'image/png'}],body:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aX8AAAAASUVORK5CYII='}).catch(()=>{});}};
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
  const until=async expression=>{for(let i=0;i<100;i++){if(await ev(expression).catch(()=>false))return;await sleep(100);}throw Error('Timed out: '+expression+' '+errors.join(','));};
  await send('Runtime.enable');await send('Page.enable');await send('Fetch.enable',{patterns:[{urlPattern:'https://tile.openstreetmap.org/*'}]});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  await until('!!window.probe && !!document.querySelector(".swm-map .leaflet-vride-land-pane canvas")');
  await until('(()=>{const c=document.querySelector(".swm-map .leaflet-vride-heat-pane canvas");if(!c)return false;const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;return d.some((x,i)=>i%4===3&&x>0)})()');
  assert.equal(await ev('window.probe.calls.length'),0);
  await ev('(()=>{const y=document.querySelector(".swm-filters select");y.value="2024";y.dispatchEvent(new Event("change"));})()');
  await until('document.querySelector(".swm-filters select").value==="2024" && document.querySelector(".swm-filters select").options.length===3 && !document.querySelector(".swm-filters select").disabled');
  await until('(()=>{const c=document.querySelector(".swm-map .leaflet-vride-heat-pane canvas");if(!c)return false;const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;return d.some((x,i)=>i%4===3&&x>0)})()');
  assert.equal(await ev('window.probe.calls.length'),0);
  assert.equal(await ev('!!document.querySelector(".swm-side")'),false);
  assert.equal(await ev('document.querySelectorAll(".swm-map .leaflet-tile").length'),0);
  assert.equal(tiles,0,'private heatmap must not request external tiles before opt-in');
  await ev('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Toon straatkaart (OpenStreetMap)").click()');
  await until('!!document.querySelector(".swm-map .leaflet-tile")');
  await until('document.querySelector(".swm-filters button[aria-pressed]").getAttribute("aria-pressed")==="true"');
  await ev('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Toon lokale wereldkaart").click()');
  await until('document.querySelectorAll(".swm-map .leaflet-tile").length===0 && !!document.querySelector(".swm-map .leaflet-vride-land-pane canvas")');
  await ev('window.probe.openPlanner()');await until('!!document.querySelector(".swm-planner .swm-map")');
  const clickMap=async fraction=>{
    const pos=await ev('(()=>{const m=document.querySelector(".swm-planner .swm-map");m.scrollIntoView({block:"center"});const r=m.getBoundingClientRect();return {x:r.left+r.width*'+fraction+',y:r.top+r.height*.5};})()');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...pos,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...pos,button:'left',clickCount:1});
  };
  const calculate='Array.from(document.querySelectorAll(".swm-planner button")).find(b=>b.textContent==="Bereken fietsroute")';
  assert.equal(await ev(calculate+'.disabled'),true);
  assert.equal(await ev('document.querySelector(".swm-map-guide strong").textContent'),'Kies je startpunt');
  await clickMap(.45);
  await until('!('+calculate+').disabled');
  assert.equal(await ev('document.querySelector(".swm-map-guide strong").textContent'),'Startpunt gekozen');
  await ev('('+calculate+').click()');
  await until('document.querySelector(".swm-planner").textContent.includes("Download GPX")');
  const loop=await ev('JSON.parse(window.probe.calls.find(c=>c.url==="/api/outdoor-route").body)');
  assert.equal(loop.mode,'loop');assert.equal(loop.points.length,1);
  await ev('Array.from(document.querySelectorAll(".swm-planner button")).find(b=>b.textContent==="Laatste punt wissen").click()');
  await until('('+calculate+').disabled');
  await ev('(()=>{const s=document.querySelector(".swm-planner select");s.value="via";s.dispatchEvent(new Event("change"));})()');
  await clickMap(.45);await clickMap(.55);
  await until('document.querySelector(".swm-planner-side").textContent.includes("2/8 punten")');
  assert.equal(await ev('window.probe.calls.length'),1);
  await ev('Array.from(document.querySelectorAll(".swm-planner button")).find(b=>b.textContent==="Bereken fietsroute").click()');
  await until('document.querySelector(".swm-planner").textContent.includes("Download GPX")');
  const sent=await ev('JSON.parse(window.probe.calls.filter(c=>c.url==="/api/outdoor-route").at(-1).body)');
  assert.equal(sent.mode,'via');assert.equal(sent.points.length,2);assert.equal(sent.sendToRouter,true);
  await ev('Array.from(document.querySelectorAll(".swm-root nav button")).find(b=>b.textContent==="Opgeslagen Strava-routes").click()');
  await until('document.querySelector(".swm-planner select").options.length===2');
  await ev('(()=>{const s=document.querySelector(".swm-planner select");s.value="7";s.dispatchEvent(new Event("change"));})()');
  await until('document.querySelector(".swm-plan-details").textContent.includes("42 km")');
  await ev('document.querySelector(".swm-planner input[type=checkbox]").click()');
  await until('document.querySelector(".swm-plan-details").textContent.includes("Onbekend")');
  assert.ok(tiles>0);assert.deepEqual(errors,[]);
  console.log('PASS: OSM tiles, heatmap, year filter, new route selection and calculation, saved routes and reverse direction');
}finally{
  ws?.close();proc.kill();server.close();await sleep(500);
  if(path.dirname(path.resolve(profile))===path.resolve(profileRoot)&&path.basename(profile).startsWith('vride-map-probe-'))
    await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
