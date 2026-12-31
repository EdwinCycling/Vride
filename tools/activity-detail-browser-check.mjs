// Isolated Chrome check of the actual detail renderer and its pointer/keyboard controls.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

function fixture() {
  import('/assets/activity-detail-dashboard.js?v=8').then(({renderRideDetail}) => {
    const samples = Array.from({length:1201}, (_,elapsed) => ({
      elapsed,distanceMeters:elapsed*10,elevation:elapsed*.3,power:200+elapsed%20,
      speed:36,heartRate:140,cadence:90
    }));
    document.getElementById('activityResultsDialog').showModal();
    renderRideDetail(document.getElementById('detail'), {source:'vride',samples,durationSeconds:1200}, {t:s=>s});
    window.fixtureReady = true;
  }).catch(error => { window.fixtureError = String(error); });
}
const html = '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<link rel="stylesheet" href="/assets/activity-detail-dashboard.css?v=6"></head><body>' +
  '<dialog id="activityResultsDialog"><header>Ride details</header><section class="analysis-scroll activity-analysis">' +
  '<section id="detail"></section></section><footer>Close</footer></dialog><script type="module">(' +
  fixture.toString() + ')()</script></body></html>';
const root = process.cwd();
const server = http.createServer((req,res) => {
  const url = new URL(req.url,'http://localhost'), name = url.pathname;
  if (name === '/') { res.writeHead(200,{'Content-Type':'text/html'}).end(html); return; }
  const file = path.resolve(root,'.'+name);
  if (!name.startsWith('/assets/') || !file.startsWith(path.join(root,'assets')+path.sep)) {
    res.writeHead(404).end(); return;
  }
  fs.readFile(file,(error,bytes) => {
    if (error) { res.writeHead(404).end(); return; }
    const type = path.extname(file)==='.css'?'text/css':'text/javascript';
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(bytes);
  });
});
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile = fs.mkdtempSync(path.join(os.tmpdir(),'vride-detail-check-'));
const chrome = spawn(process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',[
  '--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking',
  '--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','about:blank'
],{stdio:'ignore',windowsHide:true});
let ws;
try {
  let targets;
  for(let i=0;i<80;i++){
    try {
      const port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);
      targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json(); break;
    } catch { await sleep(250); }
  }
  if(!targets?.length) throw Error('Chrome did not start');
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let sequence=0;
  const pending=new Map(), errors=[];
  ws.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(m.error):p?.resolve(m.result);}
    else if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence, timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},15000);
    pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
    ws.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression=>{
    const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||'Evaluation failed');
    return result.result.value;
  };
  const click=async selector=>{
    const p=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)throw Error("Missing element");e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});
  };
  await send('Runtime.enable');await send('Page.enable');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  for(let i=0;i<100;i++){if(await evaluate('!!window.fixtureReady'))break;await sleep(150);}
  assert.equal(await evaluate('!!window.fixtureReady'),true, String(await evaluate('window.fixtureError')));
  await click('[data-effort="distance:0"]');
  assert.equal(await evaluate('document.querySelector("#detail-interval-distance").hidden'),false);
  assert.equal(await evaluate('document.querySelector("[data-effort=\\"distance:0\\"]")?.getAttribute("aria-pressed")'),'true');
  assert.equal(await evaluate('document.querySelector("[data-detail-band]").getAttribute("visibility")'),'visible');
  assert.ok(await evaluate('Number(document.querySelector("[data-detail-band]").getAttribute("width"))>0'));
  await click('[data-effort="climb:0"]');
  assert.equal(await evaluate('document.querySelector("#detail-interval-distance").hidden'),true);
  assert.equal(await evaluate('document.querySelector("#detail-interval-climb").hidden'),false);
  assert.match(await evaluate('document.querySelector("#detail-interval-climb").textContent'),/Selected climb/);
  await click('#detail-interval-climb [data-interval-show-chart]');
  assert.equal(await evaluate('document.activeElement.id'),'analysisScrubber');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:760,deviceScaleFactor:1,mobile:false});
  await click('[data-effort="power:0"]');
  assert.equal(await evaluate('document.querySelector("#detail-interval-power").hidden'),false);
  assert.ok(await evaluate('(()=>{const e=document.querySelector("#detail-interval-power");return e.scrollWidth<=e.clientWidth+1;})()'));
  await click('#detail-interval-power [data-interval-clear]');
  assert.equal(await evaluate('document.querySelector("[data-detail-band]").getAttribute("visibility")'),'hidden');
  assert.equal(await evaluate('document.activeElement.dataset.effort'),'power:0');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  assert.equal(await evaluate('document.querySelector("#detail-interval-power").hidden'),false);
  assert.deepEqual(errors,[]);
  console.log('Detail interval pointer, keyboard, chart and mobile checks passed');
} finally {
  ws?.close();chrome.kill();server.close();
  await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),sleep(2000)]);
  const resolved=path.resolve(profile), temp=path.resolve(os.tmpdir());
  if(path.dirname(resolved)===temp && path.basename(resolved).startsWith('vride-detail-check-')) {
    try {fs.rmSync(resolved,{recursive:true,force:true,maxRetries:4,retryDelay:300});} catch {}
  }
}
