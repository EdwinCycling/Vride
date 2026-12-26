// Local, disposable Chrome probe. The diagnostic scene hook is injected only
// into the loopback response and never enters a public build.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

const root=process.cwd(), tmp=os.tmpdir(), shots=path.join(root,'output','ride-ui-probe'), port=18793, debug=18794;
fs.mkdirSync(shots,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp',
  '.svg':'image/svg+xml','.glb':'model/gltf-binary'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'), p=decodeURIComponent(url.pathname);
  if(p.split('/').some(s=>s.startsWith('.'))||/^\/(?:tools|node_modules|output|netlify)(?:\/|$)/.test(p)){
    res.writeHead(404).end();return;
  }
  const file=path.resolve(root,'.'+(p==='/'?'/index.html':p));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(err,bytes)=>{
    if(err){res.writeHead(404).end();return;}
    if(p==='/ride.html')bytes=Buffer.from(bytes.toString('utf8')
      .replace(/<script src="\/(?:account-bootstrap|account-ui)\.js"><\/script>/g,'')
      .replace(/<script type="module" src="\/firebase\/companion-desktop\.js"><\/script>/g,'')
      .replace(/tick\(\);\s*\/\/ Open the ordinary picker/,
      'window.__qaScene={scene,camera,renderer,THREE,rig};tick();\n// Open the ordinary picker')
      .replace('async function getLibraryRoutes() {',"async function getLibraryRoutes() { console.log('FLOWTRACE start');")
      .replace('  const graph=map.WORLD_MAP_GRAPH;',"  console.log('FLOWTRACE imports'); const graph=map.WORLD_MAP_GRAPH;")
      .replace('  const beta=await import(',"  console.log('FLOWTRACE before beta'); const beta=await import(")
      .replace('  const simulations=await import(',"  console.log('FLOWTRACE beta done'); const simulations=await import(")
      .replace('  libraryRows=[...simulations,',"  console.log('FLOWTRACE simulations done'); libraryRows=[...simulations,"));

    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream',
      'Cache-Control':'no-store'}).end(bytes);
  });
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>server.listen(port,'127.0.0.1',r));
const executable=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chrome=spawn(executable,['--headless=new','--no-sandbox','--disable-gpu-sandbox',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader','--remote-debugging-port='+debug,
  '--user-data-dir='+path.join(tmp,'vride-probe-'+Date.now()),'--no-first-run',
  '--no-default-browser-check','about:blank'],{stdio:'ignore'});
let ws;
try{
  let targets;
  for(let i=0;i<80;i++){try{targets=await(await fetch('http://127.0.0.1:'+debug+'/json/list')).json();break;}catch{await sleep(250);}}
  if(!targets?.length)throw Error('No Chrome target');
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;
  const pending=new Map(),errors=[];
  ws.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(m.error):p?.resolve(m.result);}
    else if(m.method==='Runtime.consoleAPICalled'&&m.params.args[0]?.value?.startsWith?.('FLOWTRACE'))console.log(m.params.args[0].value);
    else if(m.method==='Runtime.consoleAPICalled'&&['warning','error'].includes(m.params.type))errors.push('Console: '+m.params.args.map(a=>a.description??a.value).join(' '));

    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
    else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(m.params.entry.text);
    else if(m.method==='Network.loadingFailed')errors.push('Network: '+m.params.errorText);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq,timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},20000);
    pending.set(id,{resolve:value=>{clearTimeout(timeout);resolve(value);},reject:error=>{clearTimeout(timeout);reject(error);}});ws.send(JSON.stringify({id,method,params}));

  });
  const ev=async expression=>{
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??'eval error');
    return r.result.value;
  };
  await send('Runtime.enable');await send('Page.enable');await send('Log.enable');await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"try{sessionStorage.setItem('icsa-test-trainer','1')}catch{}"});
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  const query=process.argv[2]||'course=custom&simRoute=sim-glandon-north-forward&testTrainer=1';
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/ride.html?'+query});
  let ready=false;
  for(let i=0;i<120;i++){
    try{ready=await ev('!!window.__qaScene && !!window.ride');if(ready)break;}catch{}
    if(await ev('!!window.__ICSA_BOOT?.failure').catch(()=>false)){console.log('PAGE ERROR',errors.slice(-3));break;}
    await sleep(500);
  }
  if(!ready){console.log('BOOT STATE',await ev('({url:location.href,state:document.readyState,scene:!!window.__qaScene,ride:!!window.ride,boot:window.__ICSA_BOOT,body:document.body?.innerText.slice(0,350),scripts:document.scripts.length})'));throw Error('Not ready '+JSON.stringify(errors));}
  console.log('READY',await ev('({s:window.ride.s,landing:document.getElementById("landing").className})'));
  if(process.env.PROBE_START_FLOW){
    const until=async(expression,attempts=60)=>{const deadline=Date.now()+attempts*500;while(Date.now()<deadline){try{if(await ev(expression))return;}catch{}await sleep(500);}const state=await ev('({url:location.href,cards:document.querySelectorAll("[data-rl-route]").length,dialog:document.getElementById("routeLibraryDialog")?.open,dialogText:document.getElementById("routeLibraryDialog")?.innerText.slice(0,1200),detail:document.querySelector(".rl-detail")?.innerText.slice(0,200),body:document.body.innerText.slice(0,200)})').catch(()=>null);throw Error('Timed out: '+expression+' '+JSON.stringify({state,errors:errors.slice(-5)}));};
    await ev('document.getElementById("openRouteLibrary").click();true');
    console.log('FLOW library opened');
    await until('!!document.querySelector(\'[data-rl-route="tt-coast-sprint"]\')',180);
    await ev('document.querySelector(\'[data-rl-route="tt-coast-sprint"]\').click();true');
    console.log('FLOW route selected');
    await until('!!document.querySelector(\'[data-rl-action="start"]\')');
    await ev('document.querySelector(\'[data-quick-pacer-add]\').click();true');
    await until('document.querySelectorAll("[data-quick-pacer-id]").length>=2');
    console.log('FLOW quick pacer added');
    await ev('document.querySelector(\'[data-rl-action="start"]\').click();true').catch(()=>{});
    await until('new URLSearchParams(location.search).get("trial")==="tt-coast-sprint" && !!document.getElementById("indoorRideSetupDialog")?.open && !!window.beginIcsActivity');
    console.log('FLOW route loaded and setup restored');
    if(await ev('!!window.icsaActivity'))throw Error('Ride started during preparation');
    const before=await ev('localStorage.getItem("icsa-activities-v1")');
    await ev('document.getElementById("startRide").click();true');
    await until('!!window.icsaActivity || !document.getElementById("pedalStartPrompt").hidden');
    if(!await ev('!!window.icsaActivity'))await ev('document.getElementById("pedalStartNow").click();true');
    await until('!!window.icsaActivity');
    await ev('document.getElementById("endRide").click();document.getElementById("endRideWithoutSave").click();true');
    await until('!window.icsaActivity && !!document.getElementById("activityResultsDialog")?.open');
    const after=await ev('localStorage.getItem("icsa-activities-v1")');
    if(before!==after)throw Error('Unsaved test ride changed saved history');
    console.log('START FLOW PASS: route loaded before pairing, quick pacers, warm-up, ride and end without saving');
    console.log('ERRORS',JSON.stringify(errors.slice(0,12)));
  }else{

  await ev('document.getElementById("startRide").click()');await sleep(1500);
  const stations=(process.env.PROBE_STATIONS||'0,100,1000,5000').split(',').map(Number);
  for(const s of stations){
    await ev('window.ride.s='+s+';true');await sleep(700);
    const proof=await ev(`(()=>{const {scene,camera,THREE}=window.__qaScene;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
      const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,0),camera);
      return ray.intersectObjects(scene.children,true).slice(0,8).map(h=>({name:h.object.name,type:h.object.type,
        d:h.distance,material:h.object.material?.type,transparent:h.object.material?.transparent,parent:h.object.parent?.name}));})()`);
    const shot=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(shots,'vride-probe-'+s+'.png'),Buffer.from(shot.data,'base64'));
    console.log('STATION',s,JSON.stringify(proof));
  }
  for(const weather of (process.env.PROBE_WEATHER||'').split(',').filter(Boolean)){
    await ev('window.ride.weather('+JSON.stringify(weather)+',true);true');await sleep(1200);
    const shot=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(shots,'weather-'+weather+'.png'),Buffer.from(shot.data,'base64'));
    console.log('WEATHER',weather);
  }
  console.log('HUD',await ev('({clock:document.getElementById("rideTimeClock")?.textContent.trim(),sources:!!document.getElementById("panelSources"),metricsScroll:getComputedStyle(document.querySelector(".ride-dock-info")).overflowY,metricGroups:document.querySelectorAll("#metrics .metric-group").length})'));
  if(process.env.PROBE_LIBRARY){
    await ev('document.getElementById("openRouteLibrary").click();true');
    let cards=[];
    for(let i=0;i<60;i++){
      await sleep(500);
      cards=await ev('[...document.querySelectorAll("[data-rl-route]")].map(e=>({id:e.dataset.rlRoute,text:e.innerText}))');
      if(cards.length)break;
    }
    const part=cards.find(c=>c.id.includes('glandon-north-forward-part-2'));
    console.log('LIBRARY',JSON.stringify({count:cards.length,part}));
    if(!part)throw Error('Glandon climb part missing from route selection');
    await ev(`document.querySelector('[data-rl-route="${part.id}"]').click();true`);await sleep(600);
    console.log('DETAIL',await ev('document.querySelector(".rl-detail")?.innerText.slice(0,600)||document.querySelector("#routeLibraryDialog")?.innerText.slice(0,600)'));
    const shot=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(shots,'route-detail.png'),Buffer.from(shot.data,'base64'));
  }
  console.log('ERRORS',JSON.stringify(errors.slice(0,12)));
  }

}finally{ws?.close();chrome.kill();server.close();}
