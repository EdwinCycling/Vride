"""Native mapped village F/R same-camera previous/current architecture A/B, QA only."""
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
PROBE=r"""
if(SIM_ROUTE&&testTrainerEnabled&&window.__galibierVillageQA)window.__galibierVillageProof=station=>{
 const qa=window.__galibierVillageQA,p=at(station,mkPose()),ahead=at(station+18,mkPose()),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{st.s=station;at(station,pose);updateSimulatedScenery(p.p.x,p.p.z,uTime.value,station,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
 stepWeather(0);const rider=sampleRoadContact(station,0,{}),lights=rideTimeFx.step({mode:normalizeRideTime(settings.rideTimeMode),elapsed:0,route:real.name,pose:rider,roadAhead:sampleRoadContact(station+25,0,{}),weather:visualWx,skyUniforms:dome.material.uniforms,renderAt:performance.now()});rideCloudLayers.update(uTime.value,camera,visualWx,lights.night,settings.worldWindFrom,settings.windBeaufort);
 sun.target.position.copy(p.p).addScaledVector(p.t,70);sun.position.copy(sun.target.position).addScaledVector(sunDir,350);const sn=camera.position.clone().addScaledVector(sunDir,1000).project(camera);rays.uniforms.uSunUv.value.set(sn.x*.5+.5,sn.y*.5+.5);rays.uniforms.uAmt.value=.25*visualWx.rays*activeGraphicsProfile.raysScale*smooth(.1,.6,camera.getWorldDirection(new V3()).dot(sunDir));nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0;for(const s of [station-5,station,station+5])for(const lane of [-2.4,0,2.4]){const a=sampleRoadContact(s,lane,{});if(!a){misses++;continue;}ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const hits=ray.intersectObject(road,true);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));}
 const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));const local=qa.plan.buildings.map(b=>({...b,d:Math.hypot(b.center[0]-p.p.x,b.center[1]-p.p.z)})).filter(b=>b.d<=500&&frustum.containsPoint(new V3(b.center[0],b.base+b.height*.5,b.center[1]))).sort((a,b)=>a.d-b.d);let foundationChecks=0,foundationMisses=0,foundationError=0,maxLocalFoundation=0;const localSupport=new Set();for(const b of local.slice(0,12)){maxLocalFoundation=Math.max(maxLocalFoundation,b.maxFoundation);for(const r of b.support.filter((_,i)=>i%Math.max(1,Math.floor(b.support.length/8))===0).slice(0,8)){const [x,z,y,top]=r,k=x+':'+z;if(localSupport.has(k))continue;localSupport.add(k);ray.set(new V3(x,y+20,z),down);ray.far=40;const h=ray.intersectObject(terrain,true)[0];foundationChecks++;if(!h)foundationMisses++;else foundationError=Math.max(foundationError,Math.abs(h.point.y-y));}}
 const results=[],stamp=performance.now();for(const enabled of [0,1]){qa.mount.group.visible=!!enabled;qa.previous.group.visible=!enabled;qa.previous.update(p.p.x,p.p.z);rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,stamp);results.push({enabled,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),frame:renderer.domElement.toDataURL('image/png')});}
 return {station,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),road:{checks:9,misses,error},foundationChecks,foundationMisses,foundationError,maxLocalFoundation,projectedBuildings:local.length,localBuildingIDs:local.slice(0,12).map(b=>b.id),village:qa.mount.stats,oldVillage:qa.previous.stats,forestRoots:qa.forest?.roots.length??0,length:LEN,ascent:real.simulation.ascentMeters,results};}finally{qa.mount.group.visible=true;qa.previous.group.visible=false;st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
"""
ROUTES={'sim-galibier-north-forward':4750,'sim-galibier-north-reverse':17625,'sim-telegraphe-north-forward':300}
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',choices=list(ROUTES),action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='  updateSimulatedScenery=(x,z,time=0,station=0,dx=1,dz=0)=>';assert html.count(needle)==1;html=html.replace(needle,'''if(testTrainerEnabled&&galibierVillage){const baseline=await import('./assets/simulated-galibier-villages-old-qa.mjs');const prevPlan=baseline.planGalibierVillages({THREE,origin:real.terrainOriginEPSG2154,nearest:index.nearest,ground:meshH,clearance:outsideCut,grid:harbourWaterGrid,cut:simulatedCutIndex});const previous=baseline.mountGalibierVillages(THREE,scene,prevPlan,{document});previous.group.visible=false;window.__galibierVillageQA={plan:galibierVillagePlan,mount:galibierVillage,forest:franceForestPlan,previous};}\n'''+needle,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];results=[];previous=subprocess.check_output(['git','show','a10456a:assets/simulated-galibier-villages.mjs'],cwd=ROOT).decode('utf-8')
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(req):
    url=req.request.url
    if not url.startswith(base+'/'):return req.abort()
    path=urlparse(url).path
    if path=='/assets/simulated-galibier-villages-old-qa.mjs':return req.fulfill(status=200,content_type='text/javascript',body=previous)
    if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline Galibier mapped village proof.')
    if path.startswith('/api/'):return req.abort()
    return req.continue_()
   for route in a.route or ['sim-galibier-north-forward','sim-galibier-north-reverse']:
    err=[];station=ROUTES[route];ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
    start=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=170000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=170000);print(route,'boot',round(time.monotonic()-start,2),err,flush=True)
    res=page.evaluate('s=>window.__galibierVillageProof(s)',station);assert res and 'results'in res,{'result':res,'errors':err}
    for r in res['results']:
     png=r.pop('frame');(a.out/f'{route}-{r["enabled"]}.png').write_bytes(base64.b64decode(png.split(',',1)[1]))
    res['route']=route;res['errors']=err;results.append(res);print(json.dumps(res),flush=True);(a.out/'proof.json').write_text(json.dumps(results,indent=2));ctx.close()
   browser.close()
  for x in results:
   assert x['village']['mountedBuildings']==x['oldVillage']['mountedBuildings'] and x['village']['pitchedParts']>x['oldVillage']['pitchedParts'] and not x['errors'] and x['composer'] and not x['contextLost'] and x['road']['misses']==0 and x['road']['error']<.01 and x['foundationChecks']>0 and x['foundationMisses']==0 and x['foundationError']<.02 and x['maxLocalFoundation']<=2.4+1e-8 and x['projectedBuildings']>0,x
   a0,b=x['results'];assert a0['camera']==b['camera'] and a0['quaternion']==b['quaternion'],x
 finally:server.shutdown()
if __name__=='__main__':main()
