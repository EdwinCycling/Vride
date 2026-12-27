"""Two native France contexts: independent wedge, material, and village architecture A/B."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,time,subprocess
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r'''
if(SIM_ROUTE&&testTrainerEnabled&&real.simulation.region==='france')window.__franceVisualCombined=(mode,s)=>{
 const oldS=st.s,oldCam=camera.position.clone(),q=camera.quaternion.clone(),qa=window.__galibierVillageQA,oldCover=franceSourceCoverEnabled.value;
 const p=at(s,mkPose()),ahead=at(s+(mode==='wedge'?24:18),mkPose());st.s=s;at(s,pose);updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
 stepWeather(0);const rider=sampleRoadContact(s,0,{}),lights=rideTimeFx.step({mode:normalizeRideTime(settings.rideTimeMode),elapsed:0,route:real.name,pose:rider,roadAhead:sampleRoadContact(s+25,0,{}),weather:visualWx,skyUniforms:dome.material.uniforms,renderAt:performance.now()});rideCloudLayers.update(uTime.value,camera,visualWx,lights.night,settings.worldWindFrom,settings.windBeaufort);sun.target.position.copy(p.p).addScaledVector(p.t,70);sun.position.copy(sun.target.position).addScaledVector(sunDir,350);const sn=camera.position.clone().addScaledVector(sunDir,1000).project(camera);rays.uniforms.uSunUv.value.set(sn.x*.5+.5,sn.y*.5+.5);rays.uniforms.uAmt.value=.25*visualWx.rays*activeGraphicsProfile.raysScale*smooth(.1,.6,camera.getWorldDirection(new V3()).dot(sunDir));nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
 const frames=[],stamp=performance.now(),capture=k=>{scene.updateMatrixWorld(true);rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,stamp);frames.push({key:k,cover:franceSourceCoverEnabled.value,cam:camera.position.toArray(),quaternion:camera.quaternion.toArray(),png:renderer.domElement.toDataURL('image/png')});};const data={};
 try{if(mode==='architecture'){
  if(!qa?.previous)return null;franceSourceCoverEnabled.value=0;qa.previous.update(p.p.x,p.p.z);qa.mount.group.visible=false;qa.previous.group.visible=true;capture('baseline');qa.previous.group.visible=false;qa.mount.group.visible=true;capture('candidate');data.village=qa.mount.stats;data.oldVillage=qa.previous.stats;data.forestRoots=qa.forest?.roots.length??0;
  const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),local=qa.plan.buildings.map(b=>({...b,d:Math.hypot(b.center[0]-p.p.x,b.center[1]-p.p.z)})).filter(b=>b.d<=500&&frustum.containsPoint(new V3(b.center[0],b.base+b.height*.5,b.center[1]))).sort((a,b)=>a.d-b.d);data.projected=local.length;const ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0,checks=0,maxLocalFoundation=0;for(const b of local.slice(0,12)){maxLocalFoundation=Math.max(maxLocalFoundation,b.maxFoundation);for(const [x,z,y] of b.support.filter((_,i)=>i%Math.max(1,Math.floor(b.support.length/8))===0).slice(0,8)){ray.set(new V3(x,y+20,z),down);ray.near=0;ray.far=40;const h=ray.intersectObject(terrain,true)[0];checks++;if(!h)misses++;else error=Math.max(error,Math.abs(h.point.y-y));}}data.foundation={checks,misses,error,maxLocalFoundation};
 }else if(mode==='cover'){
  if(!franceSourceCoverTexture||!window.__qaFranceCoverCompiled)return null;franceSourceCoverEnabled.value=0;capture('baseline');franceSourceCoverEnabled.value=1;capture('candidate');data.compiled=window.__qaFranceCoverCompiled;const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),sums=[0,0,0,0];let tested=0;for(let x=p.p.x-3000;x<=p.p.x+3000;x+=180)for(let z=p.p.z-3000;z<=p.p.z+3000;z+=180){if(!frustum.containsPoint(new V3(x,meshH(x,z),z)))continue;const a=franceSourceCoverModule.franceCoverAt(franceSourceCoverSource,x,z);tested++;a.forEach((v,i)=>sums[i]+=v);}data.classSamples={tested,sums};
 }else if(mode==='wedge'){
  franceSourceCoverEnabled.value=0;const cut=scene.getObjectByName('Virtual cut slopes and shoulders'),legacy=[],walls=[],support=[];scene.traverse(o=>{if(o.isMesh&&o.name==='Legacy standalone shoulder overlay')legacy.push(o);if(o.isMesh&&['Virtual rendered cut wall','Virtual derived downhill shoulder fill'].includes(o.name))walls.push(o);if(o.isMesh&&o.name==='Virtual road embankment')support.push(o);});const oldVisible=legacy.map(o=>o.visible),oldReceive=[...walls,...legacy].map(o=>o.receiveShadow),targets=[...walls,...legacy],oldTint=window.vrideFrenchCutSurfaceQa?.()?.enabled??1;capture('full');
  legacy.forEach(o=>o.visible=false);capture('no-legacy');legacy.forEach((o,i)=>o.visible=oldVisible[i]);window.vrideFrenchCutSurfaceQa?.(0);capture('no-cut-tint');window.vrideFrenchCutSurfaceQa?.(oldTint);
  targets.forEach(o=>{o.receiveShadow=false;if(o.material)o.material.needsUpdate=true;});capture('no-local-shadow');targets.forEach((o,i)=>{o.receiveShadow=oldReceive[i];if(o.material)o.material.needsUpdate=true;});
  const ray=new THREE.Raycaster(),target=[road,terrain,cut,...legacy,...support].filter(Boolean);data.hit=[];for(const [x,y] of [[529,518],[540,519],[548,521],[552,522],[542,523],[551,524],[548,525],[555,526]]){ray.setFromCamera(new THREE.Vector2(2*x/renderer.domElement.width-1,1-2*y/renderer.domElement.height),camera);ray.near=0;ray.far=120;const hits=ray.intersectObjects(target,true).slice(0,5).map(h=>({distance:h.distance,name:h.object.name||h.object.parent?.name||'',material:h.object.material?.type,receiveShadow:h.object.receiveShadow,face:h.faceIndex,point:h.point.toArray(),normal:h.normal?.toArray(),uv:h.uv?.toArray()}));data.hit.push({x,y,hits});}
 }
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0,terrainAbove=0,center=0;for(const ds of [-5,0,5])for(const lane of [-2.4,0,2.4]){const pt=at(s+ds,mkPose()),a=sampleRoadContact(s+ds,lane,{});if(!a){misses++;continue;}if(lane===0)center=Math.max(center,Math.hypot(pt.p.x-a.x,pt.p.z-a.z));ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];if(!h)misses++;else error=Math.max(error,Math.abs(h.point.y-a.y));if(g&&g.point.y>a.y+.03)terrainAbove++;}return {mode,station:s,frames,data,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),road:{checks:9,misses,error,terrainAbove,center},length:LEN,ascent:real.simulation.ascentMeters};
 }finally{if(qa?.previous){qa.previous.group.visible=false;qa.mount.group.visible=true;}franceSourceCoverEnabled.value=oldCover;st.s=oldS;camera.position.copy(oldCam);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',choices=['Glandon','Galibier'],action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='  updateSimulatedScenery=(x,z,time=0,station=0,dx=1,dz=0)=>';assert html.count(needle)==1;html=html.replace(needle,"""if(testTrainerEnabled&&galibierVillage){const baseline=await import('./assets/simulated-galibier-villages-old-qa.mjs');const prevPlan=baseline.planGalibierVillages({THREE,origin:real.terrainOriginEPSG2154,nearest:index.nearest,ground:meshH,clearance:outsideCut,grid:harbourWaterGrid,cut:simulatedCutIndex});const previous=baseline.mountGalibierVillages(THREE,scene,prevPlan,{document});previous.group.visible=false;window.__galibierVillageQA={plan:galibierVillagePlan,mount:galibierVillage,forest:franceForestPlan,previous};}\n"""+needle,1)
 needle='if(franceSourceCoverTexture)franceSourceCoverModule?.patchFranceSourceCover(s,{texture:franceSourceCoverTexture,uniform:franceSourceCoverEnabled});';assert html.count(needle)==1;html=html.replace(needle,"if(franceSourceCoverTexture){const ok=franceSourceCoverModule.patchFranceSourceCover(s,{texture:franceSourceCoverTexture,uniform:franceSourceCoverEnabled});window.__qaFranceCoverCompiled={ok,uniform:s.uniforms.uFranceSourceCoverEnabled===franceSourceCoverEnabled,normal:s.fragmentShader.includes('#include <normal_fragment_maps>'),snow:s.fragmentShader.includes('frWeight=clamp(frSum,0.,1.)')};}",1)
 m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];results=[];previous=subprocess.check_output(['git','show','a10456a:assets/simulated-galibier-villages.mjs'],cwd=ROOT).decode('utf-8')
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(req):
    url=req.request.url
    if not url.startswith(base+'/'):return req.abort()
    path=urlparse(url).path
    if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path=='/assets/simulated-galibier-villages-old-qa.mjs':return req.fulfill(status=200,content_type='text/javascript',body=previous)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline France combined QA.')
    if path.startswith('/api/'):return req.abort()
    return req.continue_()
   for name in a.route or ['Glandon','Galibier']:
    route='sim-glandon-north-forward' if name=='Glandon' else 'sim-galibier-north-forward';ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:85,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and any(v in msg.text for v in ['Shader Error','WebGLProgram','INVALID_OPERATION']) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=170000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=170000)
    for mode,s in ([('wedge',15155.783897605937),('cover',9500)] if name=='Glandon' else [('architecture',4750),('cover',17000)]):
     d=page.evaluate('v=>window.__franceVisualCombined(...v)',[mode,s]);assert d,err
     for f in d['frames']:(a.out/f'{name}-{mode}-{f["key"]}.png').write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]))
     d['errors']=err;d['route']=name;results.append(d);print(json.dumps(d),flush=True);(a.out/'proof.json').write_text(json.dumps(results,indent=2))
    ctx.close()
   browser.close()
  for d in results:
   assert d['composer'] and not d['contextLost'] and not d['errors'] and d['road']['misses']==0 and d['road']['error']<.01 and d['road']['terrainAbove']==0,d
   assert all(f['cam']==d['frames'][0]['cam'] and f['quaternion']==d['frames'][0]['quaternion'] for f in d['frames']),d
   if d['mode']=='architecture':assert d['data']['village']['mountedBuildings']==d['data']['oldVillage']['mountedBuildings'] and d['data']['village']['pitchedParts']>d['data']['oldVillage']['pitchedParts'] and d['data']['foundation']['misses']==0 and d['data']['foundation']['error']<.02,d
   if d['mode']=='cover':assert all(d['data']['compiled'].values()) and d['data']['classSamples']['tested']>0,d
 finally:server.shutdown()
if __name__=='__main__':main()
