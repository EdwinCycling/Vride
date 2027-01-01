 // Local Chrome smoke test for route loading and the final indoor setup.
 import http from 'node:http';
 import fs from 'node:fs';
 import path from 'node:path';
 import os from 'node:os';
 import {spawn} from 'node:child_process';
 const root=process.cwd();
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'vride-indoor-ui-'));
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.wasm':'application/wasm'};
 const server=http.createServer((req,res)=>{
   const url=new URL(req.url,'http://127.0.0.1'),p=decodeURIComponent(url.pathname);
   const file=path.resolve(root,'.'+p);
   if(!file.startsWith(root+path.sep)||p.split('/').some(s=>s.startsWith('.'))){res.writeHead(403).end();return;}
   fs.readFile(file,(error,bytes)=>{
     if(error){res.writeHead(404).end();return;}
     if(p==='/ride.html')bytes=Buffer.from(bytes.toString('utf8').replace(/<script src="\/(?:account-bootstrap|account-ui)\.js"><\/script>/g,'').replace(/<script type="module" src="\/firebase\/companion-desktop\.js[^"]*"><\/script>/g,''));
     const send=()=>res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
     if(p==='/ride.html'&&url.search) setTimeout(send,900); else send();
   });
 });
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const chrome=spawn(process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ['--headless=new','--no-sandbox','--disable-gpu-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
   '--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],
  {stdio:'ignore',windowsHide:true});
 let ws;
 try{
  let targets;
  for(let i=0;i<100;i++){try{
    const port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);
    targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();break;
  }catch{await sleep(250);}}
  if(!targets?.length)throw Error('Chrome did not start');
  console.log('Chrome connected');
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(m.error):p?.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq,t=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},90000);
    pending.set(id,{resolve:v=>{clearTimeout(t);resolve(v);},reject:e=>{clearTimeout(t);reject(e);}});
    ws.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'Evaluation failed');return r.result.value;};
  const until=async expression=>{
    const deadline=Date.now()+90000; console.log('Waiting for '+expression);
    while(Date.now()<deadline){try{if(await evaluate(expression))return;}catch{}await sleep(400);}
    throw Error('Timed out '+expression+' '+JSON.stringify(await evaluate('({url:location.href,setup:document.querySelector("#indoorRideSetupDialog")?.open,loading:document.querySelector("#indoorRouteLoadingDialog")?.open,body:document.body?.innerText.slice(0,350)})').catch(()=>null))+' '+JSON.stringify(errors.slice(-4)));
  };
  const metrics=async(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const shot=async name=>{
    if(!process.env.VRIDE_UI_CAPTURE_DIR)return;
    const data=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(process.env.VRIDE_UI_CAPTURE_DIR,name+'.png'),Buffer.from(data.data,'base64'));
  };
  await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
  await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Page.addScriptToEvaluateOnNewDocument',{source: [
   '(function(){function sample(){try{if(sessionStorage.getItem("indoor-ui-check-active")){',
   'const l=document.getElementById("landing"),m=document.getElementById("indoorRouteLoadingDialog"),s=document.getElementById("indoorRideSetupDialog");',
   'const visible=!!l&&getComputedStyle(l).visibility!=="hidden"&&getComputedStyle(l).display!=="none"&&l.getClientRects().length>0;',
   'const state=JSON.stringify({modal:!!m?.open,setup:!!s?.open,landing:visible,boot:!!window.__vrideIndoorReload,message:m?.querySelector("[data-loading-message]")?.textContent});',
   'const prev=JSON.parse(sessionStorage.getItem("indoor-ui-check-samples")||"[]");if(prev.at(-1)!==state&&prev.length<100){prev.push(state);sessionStorage.setItem("indoor-ui-check-samples",JSON.stringify(prev));}',
   '}}catch{}requestAnimationFrame(sample);}requestAnimationFrame(sample);})();'
  ].join('')});
  await metrics(1440,900);
  console.log('Opening local ride page');
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/ride.html'});
  await until('typeof window.beginIcsActivity==="function"&&!!document.getElementById("openRouteLibrary")');
  console.log('Launcher ready');
  await evaluate('document.getElementById("openRouteLibrary").click()');
  await until('!!document.querySelector(".rl-card")');
  console.log('First route',await evaluate('document.querySelector(".rl-card")?.dataset.rlRoute'));
  await evaluate('document.querySelector(".rl-card").click()');
  await until('!!document.querySelector("[data-rl-action=start],[data-rl-action=start-trial]")');
  console.log('Route details ready');
  await evaluate('sessionStorage.setItem("indoor-ui-check-active","1");document.querySelector("[data-rl-action=start],[data-rl-action=start-trial]").click()');
  await until('document.getElementById("indoorRouteLoadingDialog")?.open||document.getElementById("indoorRideSetupDialog")?.open');
  await until('document.getElementById("indoorRideSetupDialog")?.open');
  const samples=await evaluate('JSON.parse(sessionStorage.getItem("indoor-ui-check-samples")||"[]").map(JSON.parse)');
  if(!samples.some(s=>s.modal)||!samples.some(s=>s.boot&&s.modal))throw Error('Missing loading modal across navigation '+JSON.stringify(samples));
  if(samples.some(s=>s.boot&&s.landing&&!s.setup&&!s.modal))throw Error('Launcher flashed during route load');
  const layout=await evaluate('(()=>{const q=s=>document.querySelector(s),r=s=>{const b=q(s).getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};return {dialog:r("#indoorRideSetupDialog"),left:r(".indoor-ride-overview"),right:r(".indoor-setup-devices"),body:r(".indoor-setup-body"),footer:r(".indoor-setup-footer"),bodyScroll:q(".indoor-setup-body").scrollWidth-q(".indoor-setup-body").clientWidth,history:!!q("#indoorRideSetupDialog [data-vride-open-history]"),options:q("#indoorQuickRideOptions").open}})()');
  if(layout.left.x>=layout.right.x||layout.bodyScroll>1||layout.history||layout.options)throw Error('Desktop layout '+JSON.stringify(layout));
  await shot('indoor-desktop');
  await metrics(390,760);
  const mobile=await evaluate('(()=>{const b=document.querySelector(".indoor-setup-body"),f=document.querySelector(".indoor-setup-footer").getBoundingClientRect();return {overflow:b.scrollWidth-b.clientWidth,footerBottom:f.bottom,viewport:innerHeight}})()');
  if(mobile.overflow>1||mobile.footerBottom>mobile.viewport+1)throw Error('Mobile layout '+JSON.stringify(mobile));
  await shot('indoor-mobile');
  await metrics(1440,900);
  await evaluate('document.getElementById("indoorBackToRoutes").click()');
  await until('document.getElementById("routeLibraryDialog")?.open&&!document.querySelector(".rl-detail")?.hidden');
  await until('!!document.querySelector("[data-rl-action=start],[data-rl-action=start-trial]")');
  await evaluate('document.querySelector("[data-rl-action=start],[data-rl-action=start-trial]").click()');
  await until('document.getElementById("indoorRideSetupDialog")?.open');
  await evaluate('document.getElementById("closeIndoorSetup").click()');
  await until('!document.getElementById("indoorRideSetupDialog")?.open&&!document.getElementById("landing").classList.contains("hidden")');
  console.log('Indoor browser check passed',JSON.stringify({layout,mobile,samples,errors:errors.slice(-3)}));
 }finally{
  ws?.close();chrome.kill();server.close();
  // Only remove the temporary profile created by this test.
  if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('vride-indoor-ui-'))fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
 }
 
