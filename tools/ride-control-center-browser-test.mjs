// Loopback-only Chrome test with the existing local test trainer.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const root=process.cwd(), profile=fs.mkdtempSync(path.join(os.tmpdir(),'vride-menu-test-'));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.glb':'model/gltf-binary'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'), name=decodeURIComponent(url.pathname);
  const file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep)||name.split('/').some(s=>s.startsWith('.'))){res.writeHead(403).end();return;}
  fs.readFile(file,(err,bytes)=>{
    if(err){res.writeHead(404).end();return;}
    if(name==='/ride.html')bytes=Buffer.from(bytes.toString('utf8')
      .replace('rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);','/* UI test skips the GPU draw. */')
      .replace(/<script src="\/(?:account-bootstrap|account-ui)\.js"><\/script>/g,'')
      .replace(/<script type="module" src="\/firebase\/companion-desktop\.js"><\/script>/g,''));
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
  });
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const debug=18795, port=server.address().port, chrome=spawn(process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ['--headless=new','--no-sandbox','--disable-gpu-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
   '--remote-debugging-port='+debug,'--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],
  {stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try {
  let targets;
  for(let i=0;i<80;i++){try{targets=await(await fetch('http://127.0.0.1:'+debug+'/json/list')).json();break;}catch{await sleep(250);}}
  if(!targets?.length)throw Error('Chrome debug target unavailable');
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(p){clearTimeout(p.timer);m.error?p.reject(m.error):p.resolve(m.result);}}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},20000);
    pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
  });
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'Evaluation failed');return r.result.value;};
  const until=async expression=>{for(let i=0;i<180;i++){try{if(await ev(expression))return;}catch{}await sleep(500);}
    throw Error('Timed out: '+expression+'; errors '+JSON.stringify(errors.slice(-5)));};
  await send('Runtime.enable');await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/ride.html?course=track&testTrainer=1'});
  await until('!!window.vrideCompanionStartRide && !!document.getElementById("rideControlCenter")');
  console.log('READY');
  const before=await ev('localStorage.getItem("icsa-activities-v1")');
  await ev('window.vrideCompanionStartRide();true');
  await until('!!window.icsaActivity || !document.getElementById("pedalStartPrompt").hidden');
  if(!await ev('!!window.icsaActivity'))await ev('document.getElementById("pedalStartNow").click();true');
  await until('!!window.icsaActivity');
  console.log('RIDE STARTED');
  await ev('document.getElementById("showAllMetrics").click();true');
  await until('document.getElementById("rideControlCenter").open');
  for(const tab of ['computer','selected','all','climb','map','controls']){
    await ev('document.getElementById("rc-tab-'+tab+'").click();true');
    await sleep(600);
    assert.equal(await ev('document.getElementById("rc-tab-'+tab+'").getAttribute("aria-selected")'),'true',tab);
    console.log('TAB',tab);
    if(['computer','selected','all'].includes(tab))assert.ok(await ev('document.querySelectorAll(".rc-card").length>0'),tab+' has metrics');
    if(tab==='climb')assert.equal(await ev('document.querySelectorAll(".rc-climb-stats .rc-card").length'),4);
    if(tab==='map'){
      assert.equal(await ev('!!document.querySelector(".rc-map #rideGpxMap:not([hidden])")'),true,'map is mounted');
      await ev('document.querySelector(".rc-map-tools button:last-child").click();true');
      assert.equal(await ev('document.getElementById("rideGpxMap").dataset.manualZoom'),'1');
      await ev('document.querySelector(".rc-map-tools button:nth-child(2)").click();true');
    }
  }
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:760,deviceScaleFactor:1,mobile:false});
  await ev('document.getElementById("rc-tab-selected").click();true');await sleep(600);
  assert.equal(await ev('document.getElementById("rideControlCenter").scrollWidth<=document.getElementById("rideControlCenter").clientWidth+1'),true,'mobile fits horizontally');
  await ev('document.getElementById("rc-tab-controls").click();true');
  await ev('document.querySelectorAll("[data-pacer]")[1].click();true');
  assert.equal(await ev('JSON.parse(localStorage.getItem("vride-settings-v1")).pacerPowerPercent'),105);
  await ev('document.querySelector(".rc-close").click();document.querySelectorAll("[data-ride-steer]")[0].click();true');
  assert.equal(await ev('JSON.parse(localStorage.getItem("vride-settings-v1")).lanePosition'),'left');
  await ev('document.querySelectorAll("[data-ride-steer]")[1].click();true');
  assert.equal(await ev('JSON.parse(localStorage.getItem("vride-settings-v1")).lanePosition'),'right');
  await ev('document.getElementById("endRide").click();document.getElementById("endRideWithoutSave").click();true');
  await until('!window.icsaActivity && !document.getElementById("landing").classList.contains("hidden")');
  assert.equal(await ev('localStorage.getItem("icsa-activities-v1")'),before);
  assert.equal(await ev('document.getElementById("rideFinishNotice").hidden'),false);
  await ev('document.getElementById("openLastRideResult").click();true');
  await until('document.getElementById("activityResultsDialog").open');
  console.log('PASS: start, six tabs, pacer +5%, left/right, end without saving, launcher and optional summary');
  console.log('Runtime exceptions:',JSON.stringify(errors.slice(0,8)));
} finally { ws?.close();chrome.kill();server.close(); }
