"""One native Galibier context, two same-camera same-frame cut-shader A/B views."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r"""
if(SIM_ROUTE&&testTrainerEnabled&&window.__galibierForestQA){
window.__galibierForestInventory=()=>{
 const qa=window.__galibierForestQA,roots=qa.plan.roots,expected=new Map(roots.map(p=>[p.x+':'+p.z,p]));const densityTargets=sceneryLodTargets.filter(t=>t.mesh.userData.forestKind!=null),uniqueTargets=new Set(densityTargets.map(t=>t.mesh)),density=[];
 for(const n of [30,55,85,90,100,30]){applyGraphicsDetail(n,{commitShadowMap:false});nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});density.push({detail:n,visibleSlots:densityTargets.reduce((s,t)=>s+t.mesh.count,0),maxSlots:densityTargets.reduce((s,t)=>s+t.maxCount,0),targets:densityTargets.length});}
 scene.updateMatrixWorld(true);const mat=new THREE.Matrix4(),v=new V3(),seen=new Set();let rootPositionError=0,rootMissing=0,duplicates=0,genericKnown=0,generic=0;qa.mount.group.traverse(m=>{if(!m.isInstancedMesh||m.userData.forestDetail)return;for(let i=0;i<m.instanceMatrix.count;i++){m.getMatrixAt(i,mat);v.setFromMatrixPosition(mat).applyMatrix4(m.matrixWorld);const k=Math.round(v.x)+':'+Math.round(v.z),p=expected.get(k);if(!p){rootMissing++;continue;}if(seen.has(k))duplicates++;seen.add(k);rootPositionError=Math.max(rootPositionError,Math.abs(v.y-(p.y-.10)),Math.abs(v.x-p.x),Math.abs(v.z-p.z));}});qa.landscape.group.traverse(m=>{if(!m.isInstancedMesh||!['pine','broad'].includes(m.userData.sceneryType))return;for(let i=0;i<m.instanceMatrix.count;i++){m.getMatrixAt(i,mat);v.setFromMatrixPosition(mat).applyMatrix4(m.matrixWorld);generic++;if(qa.ownership?.(v.x,v.z))genericKnown++;}});
 applyGraphicsDetail(100,{commitShadowMap:false});nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});return {roots:roots.length,source:qa.mount.stats,sourceCoverageTrees:qa.landscape.stats.sourceCoverageTrees,generic,rootsSeen:seen.size,rootMissing,duplicates,rootPositionError,genericKnown,density,uniqueTargets:uniqueTargets.size,targets:densityTargets.length,types:[...new Set(roots.map(p=>p.type).filter(Boolean))],ages:[...new Set(roots.map(p=>p.age).filter(Boolean))],aboveTreeline:roots.filter(p=>p.y>2350).length};};
window.__galibierForestProof=station=>{
 const qa=window.__galibierForestQA,p=at(station,mkPose()),ahead=at(station+18,mkPose()),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{st.s=station;at(station,pose);updateSimulatedScenery(p.p.x,p.p.z,uTime.value,station,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
 stepWeather(0);const rider=sampleRoadContact(station,0,{}),lights=rideTimeFx.step({mode:normalizeRideTime(settings.rideTimeMode),elapsed:0,route:real.name,pose:rider,roadAhead:sampleRoadContact(station+25,0,{}),weather:visualWx,skyUniforms:dome.material.uniforms,renderAt:performance.now()});rideCloudLayers.update(uTime.value,camera,visualWx,lights.night,settings.worldWindFrom,settings.windBeaufort);
 sun.target.position.copy(p.p).addScaledVector(p.t,70);sun.position.copy(sun.target.position).addScaledVector(sunDir,350);const sn=camera.position.clone().addScaledVector(sunDir,1000).project(camera);rays.uniforms.uSunUv.value.set(sn.x*.5+.5,sn.y*.5+.5);rays.uniforms.uAmt.value=.25*visualWx.rays*activeGraphicsProfile.raysScale*smooth(.1,.6,camera.getWorldDirection(new V3()).dot(sunDir));nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0;for(const s of [station-5,station,station+5])for(const lane of [-2.4,0,2.4]){const a=sampleRoadContact(s,lane,{});if(!a){misses++;continue;}ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const hits=ray.intersectObject(road,true);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));}
 const local=qa.plan.roots.map(r=>({...r,d:Math.hypot(r.x-p.p.x,r.z-p.p.z)})).filter(r=>r.d<=250).sort((a,b)=>a.d-b.d);let rootSample=0,rootRayMiss=0,rootRayError=0;for(const r of local.filter((_,i)=>i%Math.max(1,Math.floor(local.length/20))===0).slice(0,20)){ray.set(new V3(r.x,r.y+20,r.z),down);ray.far=40;const h=ray.intersectObject(terrain,true)[0];rootSample++;if(!h)rootRayMiss++;else rootRayError=Math.max(rootRayError,Math.abs(h.point.y-r.y));}
 const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));let projectedRoots=0;for(const r of qa.plan.roots)if(frustum.containsPoint(new V3(r.x,r.y+5,r.z)))projectedRoots++;
 const near=nearTreeLOD.probe(p.p.x,p.p.z,130).filter(e=>e.source.startsWith('IGN source forest'));rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,performance.now());return {station,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),road:{checks:9,misses,error},rootSample,rootRayMiss,rootRayError,localRoots:local.length,projectedRoots,near,nearStats:nearTreeLOD.stats(),length:LEN,ascent:real.simulation.ascentMeters,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),frame:renderer.domElement.toDataURL('image/png')};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};}
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 route='sim-galibier-north-forward';stations=[3500,9150,17000]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='  updateSimulatedScenery=(x,z,time=0,station=0,dx=1,dz=0)=>';assert html.count(needle)==1;html=html.replace(needle,'if(testTrainerEnabled&&franceForest)window.__galibierForestQA={plan:franceForestPlan,mount:franceForest,landscape,ownership:franceForestModule.galibierForestSourceOwnership(real.terrainOriginEPSG2154)};\n'+needle,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];result=[];err=[]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(req):
    url=req.request.url
    if not url.startswith(base+'/'):return req.abort()
    path=urlparse(url).path
    if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline Galibier mapped forest proof.')
    if path.startswith('/api/'):return req.abort()
    return req.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
   start=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=170000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=170000);print('boot',round(time.monotonic()-start,2),err,flush=True)
   inventory=page.evaluate('window.__galibierForestInventory()');print('inventory',json.dumps(inventory),flush=True);(a.out/'proof.json').write_text(json.dumps({'route':route,'inventory':inventory,'proof':result,'errors':err},indent=2))
   for station in stations:
    res=page.evaluate('s=>window.__galibierForestProof(s)',station);assert res and 'frame'in res,{'result':res,'errors':err};png=res.pop('frame');(a.out/f'{station}.png').write_bytes(base64.b64decode(png.split(',',1)[1]));result.append(res);print(json.dumps(res),flush=True);(a.out/'proof.json').write_text(json.dumps({'route':route,'inventory':inventory,'proof':result,'errors':err},indent=2))
   assert not err,err;ctx.close();browser.close()
  assert inventory['roots']==inventory['rootsSeen']>1000 and inventory['duplicates']==inventory['rootMissing']==inventory['genericKnown']==inventory['aboveTreeline']==0 and inventory['rootPositionError']<.01 and inventory['uniqueTargets']==inventory['targets'] and inventory['sourceCoverageTrees']>0,inventory
  counts=[r['visibleSlots'] for r in inventory['density']];assert counts[:5]==sorted(counts[:5]) and counts[0]==counts[-1] and counts[4]==inventory['density'][4]['maxSlots'],inventory
  for x in result:assert x['composer'] and not x['contextLost'] and x['road']['misses']==0 and x['road']['error']<.01 and x['rootRayMiss']==0 and x['rootRayError']<.02,x
  assert result[0]['projectedRoots']>0 and result[1]['projectedRoots']>0,result
 finally:server.shutdown()
if __name__=='__main__':main()
