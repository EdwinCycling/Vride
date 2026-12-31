"""Native mapped western French villages same-camera source-only A/B."""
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
if(SIM_ROUTE&&testTrainerEnabled&&window.__franceWestVillageQA)window.__franceWestVillageProof=station=>{
 const qa=window.__franceWestVillageQA,p=at(station,mkPose()),ahead=at(station+18,mkPose()),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{st.s=station;at(station,pose);updateSimulatedScenery(p.p.x,p.p.z,uTime.value,station,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
 stepWeather(0);const rider=sampleRoadContact(station,0,{}),lights=rideTimeFx.step({mode:normalizeRideTime(settings.rideTimeMode),elapsed:0,route:real.name,pose:rider,roadAhead:sampleRoadContact(station+25,0,{}),weather:visualWx,skyUniforms:dome.material.uniforms,renderAt:performance.now()});rideCloudLayers.update(uTime.value,camera,visualWx,lights.night,settings.worldWindFrom,settings.windBeaufort);
 sun.target.position.copy(p.p).addScaledVector(p.t,70);sun.position.copy(sun.target.position).addScaledVector(sunDir,350);const sn=camera.position.clone().addScaledVector(sunDir,1000).project(camera);rays.uniforms.uSunUv.value.set(sn.x*.5+.5,sn.y*.5+.5);rays.uniforms.uAmt.value=.25*visualWx.rays*activeGraphicsProfile.raysScale*smooth(.1,.6,camera.getWorldDirection(new V3()).dot(sunDir));nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0;for(const s of [station-5,station,station+5])for(const lane of [-2.4,0,2.4]){const a=sampleRoadContact(s,lane,{});if(!a){misses++;continue;}ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const hits=ray.intersectObject(road,true);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));if(ray.intersectObject(qa.mount.group,true).length)misses++;}
 const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));const local=qa.plan.buildings.map(b=>({...b,d:Math.hypot(b.center[0]-p.p.x,b.center[1]-p.p.z)})).filter(b=>b.d<=500&&frustum.containsPoint(new V3(b.center[0],b.base+b.height*.5,b.center[1]))).sort((a,b)=>a.d-b.d);let foundationChecks=0,foundationMisses=0,foundationError=0,maxLocalFoundation=0;const localSupport=new Set();for(const b of local.slice(0,12)){maxLocalFoundation=Math.max(maxLocalFoundation,b.maxFoundation);for(const r of b.support.filter((_,i)=>i%Math.max(1,Math.floor(b.support.length/8))===0).slice(0,8)){const [x,z,y,top]=r,k=x+':'+z;if(localSupport.has(k))continue;localSupport.add(k);ray.set(new V3(x,y+20,z),down);ray.far=40;const h=ray.intersectObject(terrain,true)[0];foundationChecks++;if(!h)foundationMisses++;else foundationError=Math.max(foundationError,Math.abs(h.point.y-y));}}
 const sourceFacades=qa.plan.buildings.filter(b=>b.sourceFacade).map(b=>({id:b.id,wallMaterialCode:b.sourceFacade.wallMaterialCode,floors:b.sourceFacade.sourceFloors,family:b.sourceFacade.family,doorFaces:b.sourceFacade.doorFaces}));
 let atlasMeshes=0,atlasVertices=0,atlasWidth=0,atlasHeight=0;qa.mount.group.traverse(o=>{if(o.isMesh&&o.geometry.attributes.aFrenchFacade){atlasMeshes++;atlasVertices+=o.geometry.attributes.aFrenchFacade.count;atlasWidth=o.material.map?.image?.width??0;atlasHeight=o.material.map?.image?.height??0;}});
 const stamp=performance.now();rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,stamp);const submitMs=performance.now()-stamp;
 const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),rendererName=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);if(/swiftshader|software/i.test(rendererName))throw Error('Native renderer unavailable');
 return {station,composer:activeGraphicsProfile.composerEnabled,contextLost:gl.isContextLost(),rendererName,road:{checks:9,misses,error},foundationChecks,foundationMisses,foundationError,maxLocalFoundation,projectedBuildings:local.length,projectedSourceFacades:local.filter(b=>b.sourceFacade).map(b=>b.id),localBuildingIDs:local.slice(0,12).map(b=>b.id),village:qa.mount.stats,owners:qa.plan.buildings.map(b=>({id:b.id,center:b.center,height:b.height,base:b.base,bounds:b.bounds,style:b.style,maxFoundation:b.maxFoundation,minRoad:b.minRoad})),forestRoots:qa.forest?.roots.length??0,length:LEN,ascent:real.simulation.ascentMeters,sourceFacades,atlasMeshes,atlasVertices,atlasWidth,atlasHeight,submitMs,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),frame:renderer.domElement.toDataURL('image/png')};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--baseline',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--native',action='store_true');p.add_argument('--validate-only',action='store_true');p.add_argument('--station',type=float,action='append');a=p.parse_args();roots={'baseline':a.baseline.resolve(),'candidate':a.root.resolve()};html={};server={};base={};stations=a.station or [2775,2850,2900]
 for mode,r in roots.items():
  text=(r/'ride.html').read_text(encoding='utf-8');needle='  updateSimulatedScenery=(x,z,time=0,station=0,dx=1,dz=0)=>';assert text.count(needle)==1;text=text.replace(needle,'if(testTrainerEnabled&&franceWestVillage)window.__franceWestVillageQA={plan:franceWestVillagePlan,mount:franceWestVillage,forest:franceForestPlan};\n'+needle,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',text);assert m;html[mode]=text[:m.end(1)]+PROBE+text[m.end(1):]
  if a.validate_only:
   import tempfile,subprocess
   with tempfile.TemporaryDirectory() as d:
    c=pathlib.Path(d)/'check.mjs';c.write_text(m.group(1)+PROBE,encoding='utf-8');subprocess.run(['node','--check',str(c)],check=True)
 if a.validate_only:print('paired instrumented syntax PASS, no GPU');return
 if not a.native:raise RuntimeError('Explicit --native requires GPU owner permission')
 a.out.mkdir(parents=True,exist_ok=True)
 for mode,r in roots.items():
  server[mode]=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(r)));threading.Thread(target=server[mode].serve_forever,daemon=True).start();base[mode]=f'http://127.0.0.1:{server[mode].server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer'])
   def offline(req):
    url=req.request.url
    if not url.startswith(base[mode]+'/'):return req.abort()
    path=urlparse(url).path
    if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=html[mode])
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline source facade proof.')
    if path.startswith('/api/'):return req.abort()
    return req.continue_()
   report={}
   for mode in ('baseline','candidate'):
    err=[];ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
    start=time.monotonic();page.goto(f'{base[mode]}/ride.html?course=custom&simRoute=sim-marmotte-glandon&testTrainer=1',wait_until='domcontentloaded',timeout=170000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=170000);print(mode,'boot',round(time.monotonic()-start,2),err,flush=True);report[mode]=[]
    for station in stations:
     x=page.evaluate('s=>window.__franceWestVillageProof(s)',station);assert x and 'frame'in x,{'result':x,'errors':err};uri=x.pop('frame');(a.out/f'{mode}-{station:g}.png').write_bytes(base64.b64decode(uri.split(',',1)[1]));report[mode].append(x);(a.out/'proof.json').write_text(json.dumps(report,indent=2));assert not err and x['composer'] and not x['contextLost'] and x['road']['misses']==0 and x['road']['error']<.1 and x['foundationChecks']>0 and x['foundationMisses']==0 and x['foundationError']<.02,x
     if mode=='candidate':assert x['sourceFacades'] and x['atlasMeshes']>0 and x['atlasWidth']==2048 and x['atlasHeight']==1024
     else:assert not x['sourceFacades'] and not x['atlasMeshes']
     print(mode,station,'projected',x['projectedSourceFacades'],'new owners',len(x['sourceFacades']),'atlas meshes',x['atlasMeshes'],'submit',x['submitMs'],flush=True)
    assert not err,err;ctx.close()
   for b,c in zip(report['baseline'],report['candidate']):
    assert b['owners']==c['owners'] and b['forestRoots']==c['forestRoots'] and b['length']==c['length'] and b['ascent']==c['ascent'] and b['camera']==c['camera'] and b['quaternion']==c['quaternion'];assert b['village']['triangles']==c['village']['triangles'];assert b['road']==c['road'];assert abs(b['foundationError']-c['foundationError'])<.00005
   assert max(len(x['projectedSourceFacades']) for x in report['candidate'])>=2;report['complete']=True;(a.out/'proof.json').write_text(json.dumps(report,indent=2));browser.close()
 finally:
  for srv in server.values():srv.shutdown()
if __name__=='__main__':main()
