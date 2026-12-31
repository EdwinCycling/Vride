// Isolated Chrome smoke test. Requires Node 22 and a local Chrome executable.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {HERRIOT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {DARROWBY_CROSSROADS_SITES,DARROWBY_CROSSROADS_WALLS} from '../assets/james-herriot-darrowby-crossroads-plan.mjs';
const crossroads=process.env.HERRIOT_CROSSROADS==='1';
const collieProduction=process.env.HERRIOT_COLLIE_PRODUCTION_CHECK==='1',collie=process.env.HERRIOT_COLLIE_QA==='1'||collieProduction,collieGroup=collie&&process.env.HERRIOT_COLLIE_GROUP==='1';
const rareSurvey=process.env.HERRIOT_RARE_SURVEY==='1',rareStage=process.env.HERRIOT_RARE_STAGE==='1',rareNear=process.env.HERRIOT_RARE_NEAR==='1',rare=process.env.HERRIOT_RARE==='1'||rareSurvey||rareStage;
const hardwareGpu=process.env.HERRIOT_NATIVE_GPU==='1';
const rareNormal=process.env.HERRIOT_RARE_NORMAL==='1',rareNormalFull=rareNormal&&process.env.HERRIOT_RARE_NORMAL_FULL==='1';
const productionCheck=process.env.HERRIOT_RARE_PRODUCTION_CHECK==='1',productionGroup=productionCheck&&process.env.HERRIOT_RARE_PRODUCTION_GROUP==='1';
if(rareSurvey&&rareStage)throw Error('Choose diagnostic survey or reverse staging, not both');
if(rareNear&&!rareStage)throw Error('Closer bird variant requires reverse staging');
if(rareNormal&&(!rareStage||!rareNear||!hardwareGpu))throw Error('Normal-lifecycle smoke requires reverse detailed hardware staging');
if(productionCheck&&(!rareStage||!rareNear||!hardwareGpu||rareSurvey))throw Error('Production pilot QA requires reverse D85+ hardware, no survey');
if(crossroads&&(process.env.HERRIOT_PILOT==='1'||process.env.HERRIOT_CONTINUOUS==='1'))throw Error('Choose a single QA mode');
const pilot=process.env.HERRIOT_PILOT==='1',detail=Number(process.env.HERRIOT_DETAIL??60);
if(!Number.isFinite(detail)||detail<0||detail>100)throw Error('Invalid HERRIOT_DETAIL');
if(collie&&(!hardwareGpu||detail<85||rare||crossroads))throw Error('Collie QA needs D85+ real GPU and dedicated mode');
if(rareNear&&detail<55)throw Error('Closer bird variant requires detailed wall');
if(rareNear&&!hardwareGpu)throw Error('D85 closer native QA requires HERRIOT_NATIVE_GPU=1 (no software fallback)');

const root=process.cwd(), profile=fs.mkdtempSync(path.join(os.tmpdir(),'vride-herriot-check-'));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
 '.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(p.split('/').some(s=>s.startsWith('.'))||/^\/(tools|node_modules|output|netlify)(\/|$)/.test(p)){res.writeHead(404).end();return;}
 const file=path.resolve(root,'.'+p);
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(error,bytes)=>{
  if(error){res.writeHead(404).end();return;}
  // Local read-only owner diagnostics: never alter the measured acceptance
  // predicate, only annotate its actual rejection point and source mesh.
  if(process.env.HERRIOT_OBSTACLE_DIAGNOSTIC==='1'&&p.endsWith('.mjs')){
   let js=bytes.toString('utf8'),changed=false;
   const replace=(a,b)=>{if(!js.includes(a))throw Error('Missing diagnostic source hook '+p+' '+a.slice(0,60));js=js.replace(a,b);changed=true;};
   const log=`const k=globalThis.__herriotProbeKey;if(k&&/darrowby-|askrigg-|reeth-|upper-manor-|market-yard-|buttertubs-community-|swale-flock|swaledale-beck/.test(k)){const history=globalThis.__herriotProbeHistory??=([]);if(history.filter(x=>x.key===k).length<100)history.push({key:k,...`;
   const record=x=>`{${log}${x}});}}`;
   if(p.endsWith('/herriot-placement.mjs')){
    replace('const key=physicalKey(site),reject=reason=>','const key=physicalKey(site);globalThis.__herriotProbeKey=key;const reject=reason=>');
    replace('if(!bankOk||Math.abs(grade)>.02||env.index.conflict(bounds,.1)){reject(',`${record("{kind:'bridge-bank',bankOk,grade,banks:[first,last].map(p=>({x:p.x,z:p.z,roadY:p.y,groundY:env.ground(p.x,p.z)})),reserved:!!env.index.conflict(bounds,.1)}")}if(!bankOk||Math.abs(grade)>.02||env.index.conflict(bounds,.1)){reject(`);
    replace('env.obstacleAt(x,z,y+.08,y+2,y)!==false||env.index.conflict({x,z,yaw:0,width:1.5,depth:1.5},.1))return false;',`env.obstacleAt(x,z,y+.08,y+2,y)!==false||env.index.conflict({x,z,yaw:0,width:1.5,depth:1.5},.1)){${record("{kind:'access-step',x,z,y,previousY:previous.y,step,water:env.water(x,z),reserved:!!env.index.conflict({x,z,yaw:0,width:1.5,depth:1.5},.1)}")}return false;}`);
    replace('return {items,decisions};','globalThis.__herriotProbeKey=null;return {items,decisions};');
   }else if(p.endsWith('/scene-placement-probe.mjs')){
    replace('furniture:!!source?.userData.placementFurniture','sourceName:source?.name,sourceParent:source?.parent?.name,sourceType:source?.type,sourceGeometry:source?.geometry?.type,sourceGeometryParams:source?.geometry?.parameters,sourceMaterial:source?.material?.name,sourceColor:source?.material?.color?.getHexString(),sourcePosition:source?.position?.toArray(),sourceScale:source?.scale?.toArray(),sourceTags:Object.keys(source?.userData??{}),furniture:!!source?.userData.placementFurniture');
    replace('b.hi>=lo&&b.lo<=hi)return true;',`b.hi>=lo&&b.lo<=hi){${record("{kind:'bounds',x,z,lo,hi,name:b.sourceName,parent:b.sourceParent,sourceType:b.sourceType,geometry:b.sourceGeometry,geometryParams:b.sourceGeometryParams,material:b.sourceMaterial,color:b.sourceColor,position:b.sourcePosition,scale:b.sourceScale,tags:b.sourceTags,bounds:{x:b.x,z:b.z,width:b.width,depth:b.depth,low:b.lo,high:b.hi}} ")}return true;}`);
    replace('if(b.fast(x,z,bottom,hi,stats))return true;',`if(b.fast(x,z,bottom,hi,stats)){${record("{kind:'triangle',x,z,lo,hi,name:b.object.name,parent:b.object.parent?.name}")}return true;}`);
    replace('if(hits.length)return true;',`if(hits.length){${record("{kind:'ray',x,z,lo,hi,name:b.object.name,parent:b.object.parent?.name,hitY:hits[0].point.y}")}return true;}`);
   }else if(p.endsWith('/placement-coordinator.mjs')){
    replace('obstacleAt:(x,z,lo,hi,ignore)=>protectedAt(x,z,ignore)||(sceneProbe?sceneProbe(x,z,lo,hi,ignore):false)',`obstacleAt:(x,z,lo,hi,ignore)=>{if(protectedAt(x,z,ignore)){${record("{kind:'protected',x,z,lo,hi}")}return true;}return sceneProbe?sceneProbe(x,z,lo,hi,ignore):false;}`);
   }
   if(changed)bytes=Buffer.from(js);
  }
  if(p==='/ride.html')bytes=Buffer.from(bytes.toString('utf8')
   .replace(/<script src="\/(?:account-bootstrap|account-ui)\.js"><\/script>/g,'')
   .replace(/<script type="module" src="\/firebase\/companion-desktop\.js(?:\?[^\"]*)?"><\/script>/g,'')
   .replace('const st = { s: START, v: 0, power: 0, target: 0, dist: 0, trainer: false };',`
    const st = { s: START, v: 0, power: 0, target: 0, dist: 0, trainer: false };
    if(WORLD_ROUTE && worldSelectedCircuit) {
      const lengthOf=id=>worldRouteGraph.segments.find(s=>s.id===id)?.lengthMeters??0;
      window.__qaHerriotProgress=()=>worldRouteRuntime.getState().progressMeters;
      window.__qaHerriotCollieMountCount=()=>scene.children.filter(o=>typeof o.userData.objectId==='string'&&o.userData.objectId.includes('solo-collie-retreat-1020')).length;
      window.__qaHerriotRareMountCount=()=>scene.children.filter(o=>typeof o.userData.objectId==='string'&&o.userData.objectId.includes('@wall:')&&o.userData.objectId.endsWith('|bird')).length;
      window.__qaHerriotRenderInfo=()=>{const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),lost:gl.isContextLost(),width:renderer.domElement.width,height:renderer.domElement.height};};
      window.__qaHerriotPacingStart=()=>{const q={on:true,samples:[],start:performance.now(),last:null};window.__qaHerriotPacing=q;const next=t=>{if(!q.on)return;if(q.last!==null&&q.samples.length<30000)q.samples.push(t-q.last);q.last=t;requestAnimationFrame(next);};requestAnimationFrame(next);return true;};
      window.__qaHerriotPacingStop=()=>{const q=window.__qaHerriotPacing;if(!q)return null;q.on=false;const sorted=[...q.samples].sort((a,b)=>a-b),n=sorted.length;return {frames:n,elapsedMs:performance.now()-q.start,meanMs:n?sorted.reduce((a,b)=>a+b,0)/n:null,p50Ms:n?sorted[Math.floor((n-1)*.5)]:null,p95Ms:n?sorted[Math.floor((n-1)*.95)]:null,renderer:window.__qaHerriotRenderInfo()};};
      window.__qaHerriotRoadAudit=()=>{
        let max=-Infinity,count=0,worst=null;const bySegment={};
        for(const p of worldRouteSamples){if(!p.segmentId.startsWith("herriot-"))continue;
          for(const side of [-.5,0,.5]){const w=p.roadWidthMeters??6.5,x=p.x-p.tz*w*side,z=p.z+p.tx*w*side;
            const gap=meshH(x,z)-p.y;if(gap>.15){count++;bySegment[p.segmentId]=(bySegment[p.segmentId]??0)+1;}
            if(gap>max){max=gap;worst={segment:p.segmentId,station:p.segmentProgressMeters,side,x,z};}
          }
        }return {max,count,worst,bySegment};
      };
      window.__qaHerriotSites=()=>{
        let distance=0;const out=[];
        const samplesByEdge=new Map();
        for(const p of worldRouteSamples){const list=samplesByEdge.get(p.segmentId)??[];list.push(p);samplesByEdge.set(p.segmentId,list);}
        for(const leg of worldSelectedCircuit.legs){
          const length=lengthOf(leg.edgeId);
          for(const item of window.vridePlacementQA?.audit().items??[]){
            if(item.segment!==leg.edgeId||!item.kind.startsWith('herriot'))continue;
            const anchor=JSON.parse(item.objectId)[1];
            let closest=null,lateral=Infinity;
            for(const p of samplesByEdge.get(item.segment)??[]){
              const d=Math.hypot(p.x-item.x,p.z-item.z);if(d<lateral){closest=p;lateral=d;}
            }
            const station=closest?.segmentProgressMeters??item.station;
            out.push({anchor,id:item.objectId,segment:item.segment,travelReverse:!!leg.reverse,asset:item.assetId??item.kind,near:item.near??55,kind:item.kind,
              lateral,distance:distance+(leg.reverse?length-station:station)});
          }
          distance+=length;
        }
        return {sites:out.sort((a,b)=>a.distance-b.distance),length:distance};
      };
      window.__qaHerriotSeek=target=>{
        window.__qaHerriotFrozen=true;
        const old=worldRouteRuntime.getState().progressMeters;
        if(!Number.isFinite(target)||target<old-.001)return false;
        worldRouteRuntime.advance(Math.max(0,target-old));st.s=worldRouteRuntime.getState().progressMeters;
        st.dist=st.s;st.v=0;cameraViewIndex=0;return Math.abs(st.s-target)<2;
      };
      window.__qaHerriotVisible=id=>scene.children.some(o=>o.userData.objectId===id&&o.visible);
      // Continuous test capture: exactly one positioning seek before each
      // interval. Then ordinary test-trainer speed/physics advances in render
      // dt; canvas MediaRecorder records real presented frames, no stitching.
      window.__qaHerriotSegmentRange=(segment,from,to,wantedReverse=null)=>{
        let progress=0;for(const leg of worldSelectedCircuit.legs){const len=lengthOf(leg.edgeId);if(leg.edgeId===segment&&(wantedReverse===null||!!leg.reverse===wantedReverse)){if(from<0||to>len||to<=from)return null;return {segment,start:progress+(leg.reverse?len-to:from),end:progress+(leg.reverse?len-from:to),reverse:!!leg.reverse};}progress+=len;}return null;
      };
      window.__qaHerriotContinuous=(range,requested)=>new Promise((resolve,reject)=>{
        const canvas=renderer.domElement,stream=canvas.captureStream(30),mimeType=['video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
        if(!mimeType){stream.getTracks().forEach(t=>t.stop());reject(Error('WebM MediaRecorder unavailable'));return;}
        const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:1800000}),chunks=[],samples=[],frames=[],roots=new Map(),moving=new Set(),poses=new Map(),pics=[],picturePromises=[];
        let p0=worldRouteRuntime.getState().progressMeters,last=p0,lastMs=null,started=performance.now(),lastSample=-Infinity,maxStep=0,minStep=Infinity,maxCalls=0,maxTriangles=0,stopped=false,picIndex=0;
        const levels=[.23,.51,.79];
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder.onerror=e=>{window.__qaHerriotFrozen=true;window.__qaHerriotFrameAuditActive=false;stream.getTracks().forEach(t=>t.stop());reject(e.error??Error('recording failure'));};
        recorder.onstop=async()=>{try{await Promise.all(picturePromises);const blob=new Blob(chunks,{type:mimeType}),reader=new FileReader(),video=await new Promise((ok,bad)=>{reader.onload=()=>ok(reader.result);reader.onerror=bad;reader.readAsDataURL(blob);});stream.getTracks().forEach(t=>t.stop());const sorted=frames.slice().sort((a,b)=>a-b),gl=renderer.getContext();resolve({range,startProgress:p0,endProgress:last,elapsedMs:performance.now()-started,frames:frames.length,p95:sorted[Math.floor((sorted.length-1)*.95)]??0,maxStep,minStep,maxCalls,maxTriangles,contextLost:gl.isContextLost(),movingPivots:moving.size,roots:[...roots.values()],samples,pics,video});}catch(e){reject(e);}};
        function stop(){if(stopped)return;stopped=true;window.__qaHerriotFrozen=true;window.__qaHerriotFrameAuditActive=false;recorder.stop();}
        function tick(t){
          const p=worldRouteRuntime.getState().progressMeters;if(lastMs!==null){frames.push(t-lastMs);maxStep=Math.max(maxStep,p-last);minStep=Math.min(minStep,p-last);}lastMs=t;last=p;
          if(window.__qaHerriotDrawLast){maxCalls=Math.max(maxCalls,window.__qaHerriotDrawLast.calls);maxTriangles=Math.max(maxTriangles,window.__qaHerriotDrawLast.triangles);}
          const frac=(p-range.start)/(range.end-range.start);if(picIndex<levels.length&&frac>=levels[picIndex]){const n=picIndex++;picturePromises.push(new Promise(ok=>{window.__qaCaptureResolve=v=>{pics.push({index:n,progress:p,data:v});ok();};}));}
          if(t-lastSample>=550){lastSample=t;const f=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
            samples.push({progress:p,speedKmh:st.v*3.6,camera:camera.position.toArray()});
            for(const o of scene.children){const id=o.userData.objectId;if(!o.visible||typeof id!=='string'||!id.includes(range.segment))continue;const box=new THREE.Box3().setFromObject(o);if(box.isEmpty()||!f.intersectsBox(box))continue;const names=new Set();let meshes=0;o.traverse(c=>{if(c.isMesh)meshes++;if(c.name?.startsWith('yorkshire.1940.'))names.add(c.name);if(c.name==='Head'||/^ResidentArm_[LR]/.test(c.name)){const k=id+'/'+c.uuid,q=c.quaternion.toArray(),old=poses.get(k);if(old&&q.some((v,i)=>Math.abs(v-old[i])>1e-5))moving.add(k);poses.set(k,q);}});if(!meshes)continue;
              const detail=o.userData.placementDetail,h=meshH(o.position.x,o.position.z),previous=roots.get(id),gap=o.position.y-h,initialXZ=previous?.initialXZ??[o.position.x,o.position.z],maxXZDrift=Math.max(previous?.maxXZDrift??0,Math.hypot(o.position.x-initialXZ[0],o.position.z-initialXZ[1]));if(previous)previous.maxXZDrift=maxXZDrift;if(!previous||detail==='near'&&previous.detail!=='near')roots.set(id,{id,detail,names:[...names],meshes,groundGap:gap,initialXZ,maxXZDrift,required:requested.includes(JSON.parse(id)[1])});
            }
          }
          if(p>=range.end||performance.now()-started>60000){stop();return;}requestAnimationFrame(tick);
        }
        window.__qaHerriotFrameAuditActive=true;recorder.start(500);window.__qaHerriotFrozen=false;requestAnimationFrame(tick);
      });

      window.__qaHerriotFrameAudit=()=>new Promise(resolve=>{
        const frames=[],poses=new Map(),moving=new Set(),movingArms=new Set(),counts=[];let prev=null;window.__qaHerriotFrameAuditActive=true;
        const step=t=>{
          if(prev!==null)frames.push(t-prev);prev=t;
          const roots=scene.children.filter(o=>o.visible&&o.userData.objectId&&o.userData.objectId.includes('herriot-dales-road'));
          for(const o of roots)o.traverse(c=>{if(c.name!=='Head'&&!/^ResidentArm_[LR]/.test(c.name))return;const key=o.userData.objectId+'/'+c.uuid,q=c.quaternion.toArray(),old=poses.get(key);if(old&&q.some((v,i)=>Math.abs(v-old[i])>1e-5)){moving.add(key);if(c.name!=='Head')movingArms.add(key);}poses.set(key,q);});
          if(window.__qaHerriotDrawLast)counts.push({...window.__qaHerriotDrawLast,roots:roots.length});
          if(frames.length<20)requestAnimationFrame(step);else{window.__qaHerriotFrameAuditActive=false;const ms=[...frames].sort((a,b)=>a-b),gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');resolve({p50:ms[10],p95:ms[18],frames:frames.length,movingPivots:moving.size,movingArms:movingArms.size,pivots:poses.size,renderCounts:counts.length,frustumRoots:(()=>{const f=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),out=[];for(const o of roots){const box=new THREE.Box3().setFromObject(o);if(box.isEmpty()||!f.intersectsBox(box))continue;const names=new Set();let meshes=0;o.traverse(c=>{if(c.isMesh)meshes++;if(c.name?.startsWith('yorkshire.1940.'))names.add(c.name);});if(meshes)out.push({id:o.userData.objectId,detail:o.userData.placementDetail,names:[...names],meshes});}return out;})(),renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown',lost:gl.isContextLost(),maxCalls:Math.max(...counts.map(c=>c.calls)),maxTriangles:Math.max(...counts.map(c=>c.triangles)),maxRoots:Math.max(...counts.map(c=>c.roots))});}
        };requestAnimationFrame(step);
      });
      window.__qaHerriotObject=id=>{
        const o=scene.children.find(o=>o.userData.objectId===id&&o.visible);if(!o)return null;
        let meshes=0;const names=new Set();o.traverse(c=>{if(c.isMesh)meshes++;if(c.name?.startsWith('yorkshire.1940.'))names.add(c.name);});
        const h=meshH(o.position.x,o.position.z),item=window.vridePlacementQA?.audit().items.find(i=>i.objectId===id);
        const banks=[];if(item?.assetId?.includes('.bridge')){
          o.updateMatrixWorld(true);
          for(const side of [-1,1]){const p=o.localToWorld(new THREE.Vector3(side*item.width/2,0,0));banks.push(+(p.y-meshH(p.x,p.z)).toFixed(3));}
        }
        return {detail:o.userData.placementDetail,meshes,names:[...names],groundGap:+(o.position.y-h).toFixed(3),
          banks,x:+o.position.x.toFixed(2),z:+o.position.z.toFixed(2),cameraDistance:+camera.position.distanceTo(o.position).toFixed(1)};
      };
   }`).replace('const frameDistance = worldSelectedTrial ? Math.min(st.v * dt, before.remainingDistanceMeters) : lapStep.distance;',
    'const frameDistance = window.__qaHerriotFrozen ? 0 : worldSelectedTrial ? Math.min(st.v * dt, before.remainingDistanceMeters) : lapStep.distance;')
   .replace("if(!ventouxRendered)rideRenderGuard.render(riding&&activeGraphicsProfile.composerEnabled,composer,frameNow);","const qaCount=!!window.__qaHerriotFrameAuditActive,qaAuto=renderer.info.autoReset;if(qaCount){renderer.info.autoReset=false;renderer.info.reset();}if(!ventouxRendered)rideRenderGuard.render(riding&&activeGraphicsProfile.composerEnabled,composer,frameNow);if(qaCount){window.__qaHerriotDrawLast={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};renderer.info.autoReset=qaAuto;}if(window.__qaCaptureResolve){const resolve=window.__qaCaptureResolve;window.__qaCaptureResolve=null;resolve(renderer.domElement.toDataURL(\"image/jpeg\",.86));}"));
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 });
});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const executable=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chrome=spawn(executable,['--headless=new','--no-sandbox','--disable-gpu-sandbox',...(hardwareGpu?['--enable-webgl','--disable-software-rasterizer']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']),
 '--disable-background-networking','--remote-debugging-port=0',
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
  else if(m.method==='Inspector.targetCrashed'){errors.push('Chrome renderer crashed');console.error('Chrome renderer crashed');}
  else if(m.method==='Runtime.consoleAPICalled' && ['error','warning'].includes(m.params.type)){
   const message=m.params.args.map(a=>a.value??a.description??'').join(' ');
   if(/WebGLProgram|shader error|VALIDATE_STATUS|GL_INVALID|Placement planning failed|Placement runtime unavailable/i.test(message))errors.push(message.slice(0,1200));
  }
 };
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++sequence,timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},120000);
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
  while(Date.now()<deadline){if(errors.length)throw Error('Ride exceptions: '+JSON.stringify(errors.slice(-5)));try{if(await evaluate(expression))return;}catch{}await sleep(500);}
  const state=await evaluate('({url:location.href,ready:document.readyState,boot:window.__ICSA_BOOT&&{stage:__ICSA_BOOT.stage,first:__ICSA_BOOT.firstFrameAt,failure:__ICSA_BOOT.failure},qa:window.vridePlacementQA&&(()=>{const a=window.vridePlacementQA.audit();return {key:a.key,pending:a.pending,error:a.error,stream:a.stream}})(),activity:typeof window.beginIcsActivity,landing:document.getElementById("landing")?.className,dialog:document.getElementById("routeLibraryDialog")?.open})').catch(()=>null);
  throw Error('Timed out: '+expression+' '+JSON.stringify({state,errors:errors.slice(-5)}));
 };
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await send('Inspector.enable');
 await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`try{sessionStorage.setItem('icsa-test-trainer','1');const k='vride-settings-v1',s=JSON.parse(localStorage.getItem(k)||'{}');s.graphicsDetail=${detail};${(rare||collie)?'s.lanePosition="left";s.pacersEnabled=false;':''}localStorage.setItem(k,JSON.stringify(s));}catch{};${(rare||collie)?'document.addEventListener("DOMContentLoaded",()=>{if(!document.getElementById("vr-share")){const e=document.createElement("input");e.id="vr-share";e.type="checkbox";e.hidden=true;document.body.append(e);}});':''}`});
 await send('Emulation.setDeviceMetricsOverride',{width:(rareNear||collie)?1360:1100,height:(rareNear||collie)?900:700,deviceScaleFactor:1,mobile:false});
 // Open the ordinary route library and start preparation through its action.
 if(process.env.HERRIOT_SKIP_CHOOSER!=='1'){
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/ride.html?testTrainer=1'});
 await until('typeof window.beginIcsActivity==="function" && !!document.getElementById("openRouteLibrary")');
 await evaluate('document.getElementById("openRouteLibrary").click();true');
 await until('document.getElementById("routeLibraryDialog").open && !!document.querySelector("#routeLibraryDialog input[name=q]")');
 await evaluate('(()=>{const q=document.querySelector("#routeLibraryDialog input[name=q]");q.value="Herriot";q.dispatchEvent(new Event("input",{bubbles:true}));})()');
 await until('!!document.querySelector("[data-rl-route=\\"herriot-grand-tour\\"]")');
 await evaluate('document.querySelector("[data-rl-route=\\"herriot-grand-tour\\"]").click();true');
 await until('!!document.querySelector("#routeLibraryDialog [data-rl-action=start]")');
 await evaluate('document.querySelector("#routeLibraryDialog [data-rl-action=start]").click();true');
 await until('document.getElementById("indoorRideSetupDialog").open && /Herriot/i.test(document.getElementById("indoorSummaryName").textContent)');
 console.log('Ordinary route library selected James Herriot Grand Tour');
 await evaluate('document.getElementById("closeIndoorSetup").click();true');
 }
 const family=collie?'high-dales':rare?'swaledale':process.env.HERRIOT_ROUTE||'grand-tour';
 if(!['grand-tour','swaledale','high-dales'].includes(family))throw Error('Unsupported native check route '+family);
 const summaries=process.env.HERRIOT_RESUME?JSON.parse(fs.readFileSync(process.env.HERRIOT_RESUME,'utf8')):[];
 if(process.env.HERRIOT_RESUME&&(summaries.length!==1||(summaries[0].family??'grand-tour')!==family||
    summaries[0].direction!=='forward'||!summaries[0].completed))throw Error('Invalid forward resume report');
 const forwardSpec=HERRIOT_CIRCUITS.find(c=>c.id==='herriot-'+family);
 if(process.env.HERRIOT_RESUME){
  summaries[0].family=family;
  for(const s of [...summaries[0].plannedSites,...summaries[0].sites]){
   s.segment=JSON.parse(s.id)[0];
   const first=forwardSpec.edges.find(e=>e.replace(/^-/, '')===s.segment);
   if(!first)throw Error('Unknown forward segment '+s.segment);
   s.travelReverse=first.startsWith('-');
  }
 }
 const directions=process.env.HERRIOT_DIRECTION?[process.env.HERRIOT_DIRECTION]:(process.env.HERRIOT_RESUME||rareSurvey||rareStage?['reverse']:['forward','reverse']);
 if((rareStage||collie)&&directions.some(d=>d!=='reverse'))throw Error('Early staging is reverse-only');
 if(directions.some(d=>!['forward','reverse'].includes(d)))throw Error('Invalid direction');
 for(const direction of directions){
  const route='herriot-'+family+(direction==='reverse'?'-reverse':'');
  console.log('Loading',direction);
  const rareParams=productionCheck?'&race='+Number(productionGroup)+'&testSpeedKmh=24&testPowerWatts=180&testCadence=85':
    '&qaHerriotRare=1'+(rareSurvey?'&qaHerriotRareSurvey=1':'')+(rareNear?'&qaHerriotRareNear=1':'')+(rareNormal?'&qaHerriotRareNormal=1':'')+(rareStage?'&qaHerriotRareStage=1&race=0&testSpeedKmh=24&testPowerWatts=180&testCadence=85':'&race=0&testSpeedKmh=18&testPowerWatts=165&testCadence=80');
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/ride.html?course=world&route='+route+'&testTrainer=1'+((productionCheck||collieProduction)?'':'&qaPlacement=1')+(collie?(collieProduction?'':'&qaHerriotCollie=1')+'&race='+Number(collieGroup)+'&testSpeedKmh=24&testPowerWatts=180&testCadence=85':rare?rareParams:crossroads?'&testSpeedKmh=18&testPowerWatts=165&testCadence=80':process.env.HERRIOT_CONTINUOUS==='1'?'&testSpeedKmh=24&testPowerWatts=180&testCadence=85':'')});
  await until('typeof window.beginIcsActivity === "function" && (!!window.icsaActivity || (!!document.getElementById("pedalStartPrompt") && !document.getElementById("pedalStartPrompt").hidden && !document.getElementById("pedalStartNow").disabled))');
  if(!await evaluate('!!window.icsaActivity'))await evaluate('document.getElementById("pedalStartNow").click();true');
  await until('!!window.icsaActivity');
  await until('location.search.includes('+JSON.stringify(route)+') && !!window.__ICSA_BOOT?.firstFrameAt'+((productionCheck||collieProduction)?'':' && !!window.vridePlacementQA?.audit().stream'));
  await until('window.__qaHerriotProgress()>0.5');
  if(!rareNormal)await evaluate('window.__qaHerriotFrozen=true;true');
  console.log('Native scene ready',direction);
  if(collie){
   const renderInfo=await evaluate('window.__qaHerriotRenderInfo()');if(!renderInfo||renderInfo.lost||/swiftshader|llvmpipe|basic render driver|software/i.test(renderInfo.renderer??''))throw Error('Actual hardware required');
   if(collieProduction&&await evaluate('new URLSearchParams(location.search).has("qaHerriotCollie")||new URLSearchParams(location.search).has("qaPlacement")'))throw Error('Normal collie startup must not use QA flags');
   if(collieGroup){await sleep(2000);const observed=await evaluate('({peloton:window.vrideWorldRaceConfig?.enabled===true,runtime:typeof window.vrideHerriotCollieQA!=="undefined",mounts:window.__qaHerriotCollieMountCount()})');
    const result={family,direction,detail,collieProduction,renderInfo,observed,completed:observed.peloton&&!observed.runtime&&observed.mounts===0};summaries.push(result);console.log('Collie group exclusion',JSON.stringify(result));if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'collie-group.json'),JSON.stringify(result,null,2));continue;}
   await until('!!window.vrideHerriotCollieQA?.audit()');
   await until('window.vrideHerriotCollieQA.audit().attempted&&!window.vrideHerriotCollieQA.audit().pending');
   const before=await evaluate('window.vrideHerriotCollieQA.audit()'),anchor=before.anchor;console.log('Collie initial',JSON.stringify(before));
   if(collieProduction&&before.normalPilot!==true)throw Error('Normal collie gate not used');
   const save=result=>{summaries.push(result);if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'collie-reverse.json'),JSON.stringify(result,null,2));};
   if(before.error||!before.mounted||before.visible||!Number.isFinite(anchor)){save({family,direction,detail,renderInfo,before,completed:false,hold:'No actual hidden stage'});continue;}
   const approach=anchor-38;if(!await evaluate(`window.vrideHerriotCollieQA.idleCheckpoint(${approach})&&window.__qaHerriotSeek(${approach})`))throw Error('Collie idle-seek rejected');
   await until('window.vrideHerriotCollieQA.audit().error||window.vrideHerriotCollieQA.audit().nearReady');
   const near=await evaluate('window.vrideHerriotCollieQA.audit()');console.log('Collie near',JSON.stringify(near));
   if(near.error||!near.mounted||near.modelUuid!==before.modelUuid||!near.nearReady){save({family,direction,detail,renderInfo,before,near,completed:false,hold:near.error??'Near validation failed'});continue;}
   const samples=[],captures=[],shots=new Set(),capture=async(kind,a)=>{if(!process.env.HERRIOT_EVIDENCE||shots.has(kind)||!a.visible)return;const shot=await evaluate('new Promise(resolve=>{window.__qaCaptureResolve=resolve;})');if(shot?.startsWith('data:image/jpeg;base64,')){shots.add(kind);captures.push({kind,distance:a.motion?.distance??0});fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'collie-'+kind+'.jpg'),Buffer.from(shot.split(',')[1],'base64'));}};
   await capture('idle',near);await evaluate('window.__qaHerriotFrozen=false;true');await evaluate('window.__qaHerriotPacingStart()');
   const start=Date.now();let final,hits=0,maxContactError=0,minSwing=Infinity;
   do{const sample=await evaluate('({progress:window.__qaHerriotProgress(),audit:window.vrideHerriotCollieQA.audit()})');samples.push(sample);const a=sample.audit;final=a;
    if(a.error)break;
    if(a.pawGround)for(const p of a.pawGround){if(p.stance){hits++;maxContactError=Math.max(maxContactError,Math.abs(p.clearance));}else minSwing=Math.min(minSwing,p.clearance);}
    if(a.phase==='moving'&&a.motion){if(a.motion.mode==='startle')await capture('startle',a);else if(a.motion.distance>.8&&a.motion.distance<4)await capture('trot',a);else if(a.motion.distance>=4&&a.motion.distance<7.8)await capture('retreat',a);}
    if(a.spent&&!a.mounted&&a.phase==='retired')break;
    await sleep(250);
   }while(Date.now()-start<120000);
   await evaluate('window.__qaHerriotFrozen=true;true');const framePacing=await evaluate('window.__qaHerriotPacingStop()');
   const completed=!!final&&!final.error&&final.spent&&!final.mounted&&!final.visible&&final.phase==='retired'&&final.motion?.done&&Math.abs(final.motion.distance-8)<.001&&hits>0&&maxContactError<=.012&&minSwing>=-.012&&captures.some(c=>c.kind==='trot'||c.kind==='retreat');
   const result={family,direction,detail,collieProduction,renderInfo,before,near,final,samples,captures,framePacing,contacts:hits,maxContactError,minSwing,completed};console.log('Collie result',JSON.stringify({final,framePacing,contacts:hits,maxContactError,minSwing,captures,completed}));save(result);continue;
  }
  if(rare){
   const renderInfo=await evaluate('window.__qaHerriotRenderInfo()');console.log('Native renderer',JSON.stringify(renderInfo));
   if(hardwareGpu&&(!renderInfo||renderInfo.lost||/swiftshader|llvmpipe|basic render driver|software/i.test(renderInfo.renderer??'')))throw Error('Native hardware renderer unavailable: '+JSON.stringify(renderInfo));
   if(productionCheck&&await evaluate('new URLSearchParams(location.search).has("qaHerriotRare")'))throw Error('Normal production activation must not use rare QA flags');
   if(productionGroup){
    await sleep(2000);
    const observed=await evaluate('({peloton:window.vrideWorldRaceConfig?.enabled===true,runtime:typeof window.vrideHerriotRareQA!=="undefined",mounts:window.__qaHerriotRareMountCount()})');
    const completed=observed.peloton&&!observed.runtime&&observed.mounts===0;
    const result={family,direction,detail,productionGroup:true,observed,renderInfo,completed};summaries.push(result);
    console.log('Production group exclusion',JSON.stringify(result));if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-production-group.json'),JSON.stringify(result,null,2));continue;
   }
   await until('!!window.vrideHerriotRareQA?.audit()');
   const anchor=await evaluate('window.vrideHerriotRareQA.audit().anchor');
   if(!Number.isFinite(anchor))throw Error('Missing rare surveyed anchor');
   if(rareNormal){
    // No route seek, freeze or idle checkpoint in this runner. The trainer
    // advances from actual start, and the actual mode/cleanup gates apply.
    if(!productionCheck&&await evaluate('typeof window.vrideHerriotRareQA.checkpoint!="undefined"'))throw Error('Unexpected checkpoint in normal lifecycle');
    await until('window.vrideHerriotRareQA.audit().error||window.vrideHerriotRareQA.audit().playback?.mounted');
    const before=await evaluate('({progress:window.__qaHerriotProgress(),audit:window.vrideHerriotRareQA.audit()})');
    if(before.audit.error||!before.audit.playback?.mounted||before.audit.playback.visible||before.audit.wallVisible||before.progress>50){
      const result={family,direction,detail,anchor,before,completed:false,hold:'Normal initial single lifecycle did not stage a hidden actor by 50m'};summaries.push(result);
      if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-normal-'+direction+'.json'),JSON.stringify(result,null,2));continue;
    }
    await evaluate('window.__qaHerriotPacingStart()');
    const samples=[],deadline=Date.now()+(rareNormalFull?5400000:25000),target=rareNormalFull?anchor+60:before.progress+30;
    while(Date.now()<deadline){
      const snapshot=await evaluate('({progress:window.__qaHerriotProgress(),audit:window.vrideHerriotRareQA.audit()})');samples.push(snapshot);
      if(snapshot.audit.error||snapshot.audit.playback?.lastSuppression||snapshot.audit.playback?.completed?.length||snapshot.progress>=target)break;
      await sleep(rareNormalFull?5000:1000);
    }
    const final=await evaluate('({progress:window.__qaHerriotProgress(),audit:window.vrideHerriotRareQA.audit()})'),framePacing=await evaluate('window.__qaHerriotPacingStop()');
    // Actual pause UI validates hidden cleanup. No QA state rewrite.
    await evaluate('document.getElementById("pauseRide").click();true');
    await until('window.icsaActivity?.paused===true&&!window.vrideHerriotRareQA.audit().playback?.mounted');
    const cleanup=await evaluate('window.vrideHerriotRareQA.audit()');
    const stageOkay=before.audit.playback.modelUuid===final.audit.playback?.modelUuid&&before.audit.wallUuid===final.audit.wallUuid&&final.audit.playback?.mounted&&!final.audit.playback.visible;
    const completed=rareNormalFull?final.audit.playback?.completed?.length===1&&final.audit.playback?.lastExit?.visible===false:final.progress>=target&&!!stageOkay&&!cleanup.playback?.mounted;
    const result={family,direction,detail,anchor,before,final,cleanup,samples,framePacing,renderInfo,normalSmoke:!rareNormalFull,normalFull:rareNormalFull,completed};
    summaries.push(result);console.log('Rare normal lifecycle',direction,JSON.stringify({before,final,cleanup,framePacing,completed}));
    if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-normal-'+direction+'.json'),JSON.stringify(result,null,2));continue;
   }
   if(rareSurvey){
    await until('window.vrideHerriotRareQA.audit().attempted&&!window.vrideHerriotRareQA.audit().pending');
    const audit=await evaluate('window.vrideHerriotRareQA.audit()'),samples=[];
    if(audit.error||!audit.perch){const result={family,direction,detail,anchor,audit,samples,completed:false,hold:'Actual wall source survey failed'};summaries.push(result);continue;}
    const initial=await evaluate('window.__qaHerriotProgress()');
    const checkpoints=direction==='reverse'?[initial,25,100]:[initial,100,250,400];
    for(const progress of checkpoints){
      if(progress>initial+.01){if(!await evaluate('window.__qaHerriotSeek('+progress+')'))break;
        await evaluate('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))');}
      const sample=await evaluate('({progress:window.__qaHerriotProgress(),inspect:window.vrideHerriotRareQA.inspect()})');
      samples.push(sample);console.log('Native start/frustum survey',direction,JSON.stringify(sample));
      if(sample.inspect?.witness?.visible===false&&sample.inspect.wallVisible===false)break;
    }
    const completed=samples.some(s=>s.inspect?.witness?.visible===false&&s.inspect.wallVisible===false);
    const result={family,direction,detail,anchor,audit,samples,completed,diagnosticOnly:true};summaries.push(result);
    if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-survey-'+direction+'.json'),JSON.stringify(result,null,2));
    continue;
   }
   const hiddenApproach=rareStage?await evaluate('window.__qaHerriotProgress()'):anchor-(direction==='forward'?290:230),nearApproach=anchor-(rareNear?38:rareStage?58:61);
   if(!rareStage&&!await evaluate('window.__qaHerriotSeek('+hiddenApproach+')'))throw Error('Rare hidden approach seek failed');
   await until('window.vrideHerriotRareQA.audit().attempted&&!window.vrideHerriotRareQA.audit().pending');
   const startDeadline=Date.now()+25000;let before=null;
   do{before=await evaluate('window.vrideHerriotRareQA.audit()');if(before.playback?.mounted||before.error)break;await sleep(350);}while(Date.now()<startDeadline);
   console.log('Rare hidden approach',direction,JSON.stringify(before));
   if(productionCheck&&before?.normalPilot!==true)throw Error('Normal activation did not use the bounded production pilot path');
   if(!before?.playback?.mounted||before.playback.visible||before.wallVisible){
     const result={family,direction,detail,anchor,before,completed:false,hold:'No safely hidden mounted perch before visibility'};summaries.push(result);
     if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-'+direction+'.json'),JSON.stringify(result,null,2));
     continue;
   }
   if(!await evaluate(`window.vrideHerriotRareQA.checkpoint(${nearApproach})&&window.__qaHerriotSeek(${nearApproach})`))throw Error('Idle-only checkpoint rejected');
   await until('window.vrideHerriotRareQA.audit().error||window.vrideHerriotRareQA.audit().playback?.mounted&&window.vrideHerriotRareQA.audit().wallVisible'+(rareStage?'&&window.vrideHerriotRareQA.audit().nearRevalidated':''));
   const near=await evaluate('window.vrideHerriotRareQA.audit()');console.log('Rare visible approach',direction,JSON.stringify(near));
   if(near.error){const result={family,direction,detail,anchor,before,near,completed:false,hold:near.error};summaries.push(result);
     if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-'+direction+'.json'),JSON.stringify(result,null,2));continue;}
   if(rareStage&&(near.wallUuid!==before.wallUuid||near.playback.modelUuid!==before.playback.modelUuid||!near.playback.modelUuid))throw Error('Staged wall or bird instance changed across idle checkpoint');
   // Only the normal simulated trainer advances from this point. No scripted
   // model, route geometry, collision or visibility override is used.
   const shots=new Set(),captures=[];
   if(process.env.HERRIOT_EVIDENCE&&near.playback?.mounted&&near.playback.visible){
     const shot=await evaluate('new Promise(resolve=>{window.__qaCaptureResolve=resolve;})');
     if(shot?.startsWith('data:image/jpeg;base64,')){shots.add('perched');captures.push({kind:'perched',distance:near.state?.distance??0});
      fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-'+direction+'-perched.jpg'),Buffer.from(shot.split(',')[1],'base64'));}
   }
   await evaluate('window.__qaHerriotFrozen=false;true');
   await evaluate('window.__qaHerriotPacingStart()');
   const samples=[],started=Date.now(),deadline=started+(rareStage?420000:90000);let nextLog=started+30000;
   while(Date.now()<deadline){
    const snapshot={wallSeconds:(Date.now()-started)/1000,...await evaluate('({progress:window.__qaHerriotProgress(),audit:window.vrideHerriotRareQA.audit()})')};
    samples.push(snapshot);
    if(process.env.HERRIOT_EVIDENCE&&snapshot.audit.playback?.mounted&&snapshot.audit.playback.visible&&snapshot.audit.state){
     const phase=snapshot.audit.state.phase,distance=snapshot.audit.state.distance;
     const milestone=phase==='active'?[['takeoff',1],['flight-07',7],['flight-14',14],['flight-24',24],['flight-30',30]].find(([kind,m])=>!shots.has(kind)&&distance>=m):null;
     const kind=phase==='idle'?'perched':milestone?.[0]??null;
     if(kind&&!shots.has(kind)){shots.add(kind);const shot=await evaluate('new Promise(resolve=>{window.__qaCaptureResolve=resolve;})');
      if(shot?.startsWith('data:image/jpeg;base64,')){captures.push({kind,distance,progress:snapshot.progress,wallSeconds:snapshot.wallSeconds});fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-'+direction+'-'+kind+'.jpg'),Buffer.from(shot.split(',')[1],'base64'));}}
    }
    if(Date.now()>=nextLog){console.log('Rare native progress',direction,JSON.stringify({wallSeconds:snapshot.wallSeconds,progress:snapshot.progress,phase:snapshot.audit.state?.phase,flight:snapshot.audit.state?.distance}));nextLog=Date.now()+30000;}
    if(snapshot.progress>=anchor+15||snapshot.audit.playback?.lastSuppression||snapshot.audit.playback?.completed?.length)break;
    await sleep(rareStage?2000:1000);
   }
   await evaluate('window.__qaHerriotFrozen=true;true');
   const framePacing=await evaluate('window.__qaHerriotPacingStop()');
   const final=await evaluate('window.vrideHerriotRareQA.audit()');
   const first=samples[0],last=samples.at(-1),travel=last&&first?last.progress-first.progress:0,
     pacing={realSeconds:(Date.now()-started)/1000,travelMeters:travel,simSeconds:travel/(rareStage?24/3.6:18/3.6)};
   const result={family,direction,detail,anchor,before,near,final,samples,captures,pacing,framePacing,renderInfo,hardwareGpu,productionCheck,completed:samples.some(s=>s.audit.state?.phase==='active')&&final.playback?.completed?.length===1&&final.playback?.lastExit?.visible===false&&!final.playback?.lastSuppression};
   summaries.push(result);console.log('Rare result',direction,JSON.stringify({before,final,active:samples.filter(s=>s.audit.state?.phase==='active').length}));
   if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'rare-'+direction+'.json'),JSON.stringify(result,null,2));
   continue;
  }
  await evaluate(`(()=>{document.body.classList.add('clean');const style=document.createElement('style');
    style.textContent='#pedalStartPrompt{display:none!important}';document.head.append(style);return true;})()`);
  const audit=await evaluate('window.vridePlacementQA.audit()'),routeSites=await evaluate('window.__qaHerriotSites()');
  if(process.env.HERRIOT_PLAN_ONLY==='1'||process.env.HERRIOT_OBSTACLE_DIAGNOSTIC==='1'){
   const result={family,direction,detail,version:await evaluate('window.VRIDE_VERSION'),planned:audit.stream.planned,planningMs:audit.elapsedMs,water:await evaluate('JSON.parse(document.documentElement.dataset.herriotWater||"null")'),roadAudit:await evaluate('window.__qaHerriotRoadAudit()'),sites:routeSites.sites,rejected:audit.decisions.filter(d=>d.kind.startsWith('herriot')&&!d.ok),obstacleDiagnostics:await evaluate('globalThis.__herriotProbeHistory??[]'),auditError:audit.error};
   if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'plan-'+direction+'.json'),JSON.stringify(result,null,2));
   console.log('Plan diagnostic',direction,result.planned,result.rejected.length,result.obstacleDiagnostics.length);if(process.env.HERRIOT_PLAN_ONLY==='1')continue;
  }

  if(process.env.HERRIOT_CONTINUOUS==='1'){
   const intervals=process.env.HERRIOT_COMMUNITY_CLIP==='1'?[['herriot-buttertubs-south',665,785,['buttertubs-community-tower','buttertubs-community-corner','buttertubs-community-store','buttertubs-community-produce','buttertubs-community-people','buttertubs-community-terrace']]]:process.env.HERRIOT_MARKET_FARM_CLIP==='1'?[['herriot-market-road',370,490,['market-yard-farmhouse','market-yard-field-barn','market-yard-wagon','market-yard-wall-repair','market-yard-rear-hedge']]]:process.env.HERRIOT_MANOR_CLIP==='1'?[['herriot-upper-dale',1010,1145,['upper-manor-hall','upper-manor-wall-approach','upper-manor-wall-exit','upper-manor-oak']]]:process.env.HERRIOT_REETH_CLIP==='1'?[['herriot-dales-road',1165,1315,process.env.HERRIOT_REETH_BASELINE==='1'?[]:['reeth-west-entry','reeth-west-terrace','reeth-east-cottage','reeth-east-terrace','reeth-west-cottage','reeth-west-exit','reeth-east-cart','reeth-east-horse','reeth-east-yard-wall','reeth-west-field-wall','reeth-west-store','reeth-west-shop-bench','reeth-west-shop-pot','reeth-east-workshop','reeth-east-postbox']]]:[['herriot-dales-road',60,200,['drovers','darrowby-pub-row-east']],['herriot-askrigg-road',30,170,['askrigg-houses','askrigg-shop','askrigg-west-terrace','askrigg-east-cottage','askrigg-east-terrace','askrigg-grocer','askrigg-west-cottage','askrigg-shop-produce','askrigg-baker-chat','askrigg-west-middle-wall','askrigg-east-middle-wall','askrigg-bakery-van','askrigg-grocer-roadster']],['herriot-wensleydale',50,185,['wensley-field-barn','wensley-pony','wensley-meadow','wensley-farm']],['herriot-swaledale',740,850,['swale-flock']]];
   const wanted=process.env.HERRIOT_CLIPS?.split(',')??[],captures=[];
   for(const [segment,from,to,requested] of intervals){if(wanted.length&&!wanted.includes(segment))continue;const wantedReverse=process.env.HERRIOT_MANOR_CLIP==='1'||process.env.HERRIOT_MARKET_FARM_CLIP==='1'?direction==='forward':(process.env.HERRIOT_REETH_CLIP==='1'||process.env.HERRIOT_COMMUNITY_CLIP==='1')?direction==='reverse':null;const range=await evaluate('window.__qaHerriotSegmentRange('+[segment,from,to,wantedReverse].map(JSON.stringify).join(',')+')');if(range)captures.push({range,requested});}
   captures.sort((a,b)=>a.range.start-b.range.start);const clips=[];
   if(!captures.length)throw Error('No requested continuous route intervals');
   for(const {range,requested} of captures){const current=await evaluate('window.__qaHerriotProgress()');if(range.start<current-.001)throw Error('Continuous interval behind current progress');if(!await evaluate('window.__qaHerriotSeek('+range.start+')'))throw Error('Continuous clip initial positioning failed');await sleep(500);
    const clip=await evaluate('window.__qaHerriotContinuous('+JSON.stringify(range)+','+JSON.stringify(requested)+')');const {video,pics,...report}=clip;
    if(!video?.startsWith('data:video/webm')||clip.frames<60||clip.contextLost||clip.endProgress<range.end-.1||clip.endProgress>range.end+1.5||clip.minStep<-.001||clip.maxStep>1.5||clip.samples.some(s=>s.speedKmh<20||s.speedKmh>25))throw Error('Invalid continuous ride '+JSON.stringify(report));
    report.missingRequested=requested.filter(a=>!clip.roots.some(r=>JSON.parse(r.id)[1]===a));report.rejectedRequested=requested.filter(a=>!routeSites.sites.some(r=>r.anchor===a));report.unobservedApproved=report.missingRequested.filter(a=>!report.rejectedRequested.includes(a));report.badContact=clip.roots.filter(r=>r.required&&Math.abs(r.groundGap)>.5).map(r=>r.id);report.movingParkedRoots=clip.roots.filter(r=>/askrigg-(?:bakery-van|grocer-roadster)/.test(r.id)&&r.maxXZDrift>.05).map(r=>r.id);report.scopeAccepted=!report.unobservedApproved.length&&!report.badContact.length&&!report.movingParkedRoots.length;
    if(process.env.HERRIOT_EVIDENCE){const base=path.join(process.env.HERRIOT_EVIDENCE,direction+'-'+range.segment);fs.writeFileSync(base+'.webm',Buffer.from(video.split(',')[1],'base64'));for(const pic of pics)fs.writeFileSync(base+'-'+pic.index+'.jpg',Buffer.from(pic.data.split(',')[1],'base64'));fs.writeFileSync(base+'.json',JSON.stringify(report,null,2));}
    clips.push(report);console.log('Continuous',direction,range.segment,clip.frames,'frames,',clip.endProgress-clip.startProgress,'m, missing',report.missingRequested,'safe rejects',report.rejectedRequested);
   }
   const roadAudit=await evaluate('window.__qaHerriotRoadAudit()');if(roadAudit.count||!Number.isFinite(roadAudit.max))throw Error('Continuous route road-ground audit failed');if(errors.length)throw Error('Ride exceptions: '+JSON.stringify(errors.slice(-5)));
   summaries.push({family,direction,detail,completed:true,continuous:true,clips,planned:audit.stream.planned,roadAudit,rejected:audit.decisions.filter(d=>d.kind.startsWith('herriot')&&!d.ok),sites:routeSites.sites});
   if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'continuous-report.json'),JSON.stringify(summaries,null,2));continue;
  }
  const common=['drovers','darrowby-square','skeldale','darrowby-seven','darrowby-eight','swale-farm','wensley-farm','swaledale-beck','wensley-beck','wall-620','swale-flock'];
  // The access road isn't a Grand Tour leg. Check every planned location
  // separately from the visible objects on the three ridden arms.
  if(crossroads){
   const expected=[...DARROWBY_CROSSROADS_SITES.map(p=>p.anchor),
     ...DARROWBY_CROSSROADS_WALLS.map(row=>'darrowby-crossroads-'+row[4])];
   const accepted=new Set(audit.decisions.filter(d=>d.ok&&d.key?.includes('darrowby-crossroads-')).map(d=>JSON.parse(d.key)[1]));
   const missing=expected.filter(key=>!accepted.has(key));
   if(missing.length)throw Error('Missing Darrowby placements '+JSON.stringify(missing));
   console.log('Darrowby placements',accepted.size);
  }
  const required=crossroads?['darrowby-crossroads-baker','darrowby-crossroads-market-north','darrowby-crossroads-dales-east','darrowby-crossroads-askrigg-west']:pilot?['drovers','darrowby-square','skeldale','darrowby-seven','darrowby-eight']:family==='grand-tour'?[...common,'tan-inn']:common;
  const chosen=[...new Map(routeSites.sites.filter(s=>required.includes(s.anchor)).reverse().map(s=>[s.anchor,s])).values()]
    .sort((a,b)=>a.distance-b.distance);
  if(audit.error||chosen.length!==required.length)throw Error('Missing native sites '+JSON.stringify({error:audit.error,found:chosen.map(s=>s.anchor),decisions:audit.decisions?.filter(d=>!d.ok).slice(0,15)}));
  const water=await evaluate('JSON.parse(document.documentElement.dataset.herriotWater||"null")');
  if(water?.crossings!==2||water?.pads!==HERRIOT_PADS.length)throw Error('Terrain patches '+JSON.stringify(water));
  const roadAudit=await evaluate('window.__qaHerriotRoadAudit()');console.log(direction,'road ground',JSON.stringify(roadAudit));
  if((pilot?(roadAudit.bySegment['herriot-dales-road']??0):roadAudit.count)||!Number.isFinite(roadAudit.max))throw Error('Terrain intersects the riding surface '+JSON.stringify(roadAudit));
  const summary={family,direction,detail,legacyMissing:common.filter(name=>!routeSites.sites.some(s=>s.anchor===name)),planningMs:audit.elapsedMs,planned:audit.stream.planned,sites:[],water,roadAudit,
    rejected:audit.decisions.filter(d=>d.kind.startsWith('herriot')&&!d.ok)};
  // A circuit may use an edge twice. The last reverse visit is the inverse
  // of the first forward visit, even when both circuits share an earlier leg.
  const visits=direction==='forward'?[...routeSites.sites].reverse():routeSites.sites;
  const all=[...new Map(visits.map(s=>[s.id,s])).values()];
  const extraRequired=process.env.HERRIOT_REQUIRE_SITES?.split(',').filter(Boolean)??[];
  const missingRequested=extraRequired.filter(anchor=>!all.some(s=>s.anchor===anchor));
  if(missingRequested.length&&!pilot)throw Error('Requested native sites are not planned '+JSON.stringify(missingRequested));
  if(pilot&&missingRequested.length){summary.missingRequested=missingRequested;console.log('Pilot requested sites rejected',JSON.stringify(missingRequested));}
  for(const s of all){
   const first=forwardSpec.edges.find(e=>e.replace(/^-/, '')===s.segment);
   if(!first||s.travelReverse!==(direction==='forward'?first.startsWith('-'):!first.startsWith('-')))
    throw Error('Wrong physical approach '+JSON.stringify(s));
  }
  summary.plannedSites=all;
  const tasks=[],filter=process.env.HERRIOT_SITE_FILTER?.split(',').filter(Boolean);
  for(const site of all){
    if(filter&&!filter.includes(site.anchor))continue;
    const requiredSite=required.includes(site.anchor)||extraRequired.includes(site.anchor);
    if(crossroads){
      if(requiredSite)for(const d of [40,26,12])if(site.distance>d+5)
        tasks.push({site,offset:-d,required:false,photo:true,label:String(d)});
      continue;
    }
    const along=d=>Math.sqrt(Math.max(0,d*d-site.lateral*site.lateral));
    const photo=requiredSite&&(pilot||['drovers','darrowby-square','skeldale','swale-farm','tan-inn','swaledale-beck'].includes(site.anchor));
    if(process.env.HERRIOT_PHOTOS_ONLY){
      if(photo)tasks.push({site,offset:-Math.min(75,Math.max(28,site.lateral*1.25)),expected:detail>=55?'near':'far',required:true,photo:true,label:'close'});
      continue;
    }
    if(requiredSite&&!(pilot&&site.anchor==='drovers'))tasks.push({site,offset:-along(site.near+30),expected:'far',required:true,photo});
    tasks.push({site,offset:-Math.max(4,Math.min(75,along(site.near*.82))),expected:requiredSite?(detail>=55?'near':'far'):null,required:requiredSite,photo});
    if(photo)tasks.push({site,offset:-Math.min(75,Math.max(28,site.lateral*1.25)),expected:detail>=55?'near':'far',required:false,photo:true,label:'close'});
  }
  tasks.sort((a,b)=>a.site.distance+a.offset-b.site.distance-b.offset);
  const failures=missingRequested.map(anchor=>'not planned '+anchor);
  for(const task of tasks){
    const {site,offset}=task,target=site.distance+offset;if(target<0){if(task.required)failures.push('before start '+site.anchor+' '+task.expected);continue;}
    if(!await evaluate('window.__qaHerriotSeek('+target+')')){failures.push('seek '+site.anchor);continue;}
    const deadline=Date.now()+(crossroads?4500:task.required?25000:8000);let object=null;
    do{
      if(errors.length)throw Error('Ride exceptions: '+JSON.stringify(errors.slice(-5)));
      object=await evaluate('window.__qaHerriotObject('+JSON.stringify(site.id)+')');
      if(object?.meshes&&(!task.expected||object.detail===task.expected))break;
      await sleep(350);
    }while(Date.now()<deadline);
    if(!object?.meshes||(task.expected&&object.detail!==task.expected)){
      if(task.required)failures.push(site.anchor+' '+(task.expected??offset)+' '+JSON.stringify({site,object}));continue;
    }
    const contact=site.asset.includes('.bridge')?object.banks.length===2&&object.banks.every(g=>Math.abs(g)<=2.5):Math.abs(object.groundGap)<=.5;
    if(!contact&&(task.required||crossroads))failures.push(site.anchor+' ground contact '+JSON.stringify(object));
    summary.sites.push({anchor:site.anchor,asset:site.asset,id:site.id,travelReverse:site.travelReverse,offset,required:task.required,contact,...object,...(pilot&&task.photo?{frameAudit:await evaluate('window.__qaHerriotFrameAudit()')}: {})});
    if(process.env.HERRIOT_EVIDENCE&&task.photo){
      // Capture the rendered WebGL frame before the drawing buffer is cleared.
      const shot=await evaluate('new Promise(resolve=>{window.__qaCaptureResolve=resolve;})');
      if(!shot?.startsWith('data:image/jpeg;base64,'))throw Error('Invalid WebGL capture '+site.anchor);
      fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,[direction,site.anchor,task.label??task.expected??'observed'].join('-')+'.jpg'),Buffer.from(shot.split(',')[1],'base64'));
    }
    if(task.required&&task.expected)console.log(direction,site.anchor,task.expected,'contact',contact);
    if(pilot&&process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'pilot-'+direction+'-partial.json'),JSON.stringify(summary,null,2));
  }
  if(crossroads){
    const visible=new Set(summary.sites.filter(s=>s.contact&&s.detail===(detail>=55?'near':'far')).map(s=>s.anchor));
    if(visible.size<2)failures.push('Fewer than two visible Darrowby locations with correct detail and contact');
    summary.crossroadsOnly=true;
    console.log('Darrowby visible',Array.from(visible));
  }
  if(failures.length){summary.failures=failures;if(pilot&&process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'pilot-'+direction+'-partial.json'),JSON.stringify(summary,null,2));if(!pilot)throw Error('Native verification failures '+JSON.stringify(failures));console.log('Pilot diagnostic failures',JSON.stringify(failures));}
  const finish=await evaluate('window.__qaHerriotSeek('+ (routeSites.length+0.01) +')');
  if(!finish)throw Error('Complete circuit failed '+direction);
  summary.completed=!failures.length;summary.routeSeekCompleted=true;summaries.push(summary);
  if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,process.env.HERRIOT_ROUTE?'native-swaledale-report.json':process.env.HERRIOT_SITE_FILTER?'native-filter-report.json':process.env.HERRIOT_PHOTOS_ONLY?'native-photo-report.json':'native-report.json'),JSON.stringify(summaries,null,2));
  if(errors.length)throw Error('Ride exceptions: '+JSON.stringify(errors.slice(-5)));
 }
 if(process.env.HERRIOT_EVIDENCE)fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,process.env.HERRIOT_ROUTE?'native-swaledale-report.json':process.env.HERRIOT_SITE_FILTER?'native-filter-report.json':process.env.HERRIOT_PHOTOS_ONLY?'native-photo-report.json':'native-report.json'),JSON.stringify(summaries,null,2));
 console.log(JSON.stringify(summaries));
 if(summaries.some(s=>!s.completed))process.exitCode=1;
}finally{
 ws?.close();chrome.kill();server.close();
 const resolved=path.resolve(profile),temp=path.resolve(os.tmpdir());
 if(path.dirname(resolved)===temp&&path.basename(resolved).startsWith('vride-herriot-check-')){
  await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),sleep(2000)]);
  try{fs.rmSync(resolved,{recursive:true,force:true,maxRetries:4,retryDelay:300});}catch{}
 }
}
