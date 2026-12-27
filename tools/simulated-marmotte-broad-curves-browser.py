"""Native full recommended Marmotte both variants broad source fillet A/B."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,time,os,subprocess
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
if(SIM_ROUTE&&testTrainerEnabled&&/^sim-(reverse-)?marmotte-(glandon|croix)$/.test(SIM_ROUTE_ID))window.__glandonFilletActual=({station,corner})=>{
 const oldS=st.s,oldCam=camera.position.clone(),q=camera.quaternion.clone();
 const p=at(station,mkPose()),ahead=at(station+24,mkPose());
 try{st.s=station;at(station,pose);updateSimulatedScenery(p.p.x,p.p.z,uTime.value,station,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
 stepWeather(0);const rider=sampleRoadContact(station,0,{}),lights=rideTimeFx.step({mode:normalizeRideTime(settings.rideTimeMode),elapsed:0,route:real.name,pose:rider,roadAhead:sampleRoadContact(station+25,0,{}),weather:visualWx,skyUniforms:dome.material.uniforms,renderAt:performance.now()});rideCloudLayers.update(uTime.value,camera,visualWx,lights.night,settings.worldWindFrom,settings.windBeaufort);sun.target.position.copy(p.p).addScaledVector(p.t,70);sun.position.copy(sun.target.position).addScaledVector(sunDir,350);const sn=camera.position.clone().addScaledVector(sunDir,1000).project(camera);rays.uniforms.uSunUv.value.set(sn.x*.5+.5,sn.y*.5+.5);rays.uniforms.uAmt.value=.25*visualWx.rays*activeGraphicsProfile.raysScale*smooth(.1,.6,camera.getWorldDirection(new V3()).dot(sunDir));nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,performance.now());const frame=renderer.domElement.toDataURL('image/png');
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0),cut=scene.getObjectByName('Virtual cut slopes and shoulders'),supports=[];scene.traverse(o=>{if(o.isMesh&&['Virtual road embankment','Legacy standalone shoulder overlay'].includes(o.name))supports.push(o);});let misses=0,error=0,center=0,terrainAbove=0,checks=0,landMissing=0,landChecks=0,landStep=0;const pos=road.geometry.attributes.position;
 for(let s=corner-12;s<=corner+12;s+=1.5){const pt=at(s,mkPose()),row=renderRowAtStation(s),i=Math.min(P.length-2,Math.floor(row)),t=row-i,edges=[];for(let j=0;j<2;j++)edges.push([pos.getX(2*i+j)+(pos.getX(2*(i+1)+j)-pos.getX(2*i+j))*t,pos.getZ(2*i+j)+(pos.getZ(2*(i+1)+j)-pos.getZ(2*i+j))*t]);for(const lane of [-2.4,0,2.4]){checks++;const a=sampleRoadContact(s,lane,{});if(!a){misses++;continue;}if(lane===0)center=Math.max(center,Math.hypot(pt.p.x-a.x,pt.p.z-a.z));ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];if(!h)misses++;else error=Math.max(error,Math.abs(h.point.y-a.y));if(g&&g.point.y>a.y+.03)terrainAbove++;}
 for(let k=0;k<2;k++){const a=edges[k],b=edges[1-k],dx=a[0]-b[0],dz=a[1]-b[1],d=Math.hypot(dx,dz);let last=null;for(const m of [.15,.45,1.0,2.2]){const x=a[0]+dx/d*m,z=a[1]+dz/d*m;landChecks++;ray.set(new V3(x,pt.p.y+15,z),down);ray.near=0;ray.far=100;const h=ray.intersectObjects([terrain,cut,road,...supports].filter(Boolean),true)[0];if(!h)landMissing++;else{if(last!==null)landStep=Math.max(landStep,Math.abs(last-h.point.y));last=h.point.y;}}}}
 let shoulderDiagnostic=null;if(false&&franceFilletPlan&&SIM_ROUTE_ID==='sim-marmotte-glandon'){
 const shoulders=cut.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&!o.name&&o.material?.map),oldReceive=shoulders.map(o=>o.receiveShadow),oldMaterials=shoulders.map(o=>o.material),frames=[];const capture=k=>{scene.updateMatrixWorld(true);rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,performance.now());frames.push({key:k,png:renderer.domElement.toDataURL('image/png')});};if(shoulders.length){shoulders.forEach(o=>{o.receiveShadow=false;o.material.needsUpdate=true;});capture('no-shoulder-shadow');shoulders.forEach((o,i)=>{o.receiveShadow=oldReceive[i];o.material.needsUpdate=true;});const basic=new THREE.MeshBasicMaterial({map:oldMaterials[0].map,color:oldMaterials[0].color,side:THREE.DoubleSide}),normal=new THREE.MeshNormalMaterial({side:THREE.DoubleSide});shoulders.forEach(o=>o.material=basic);capture('unlit-gravel');shoulders.forEach(o=>o.material=normal);capture('normal');shoulders.forEach((o,i)=>o.material=oldMaterials[i]);basic.dispose();normal.dispose();shoulderDiagnostic={count:shoulders.length,frames};}}
 return {station,corner,frame,shoulderDiagnostic,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),plan:franceFilletPlan?JSON.parse(document.documentElement.dataset.franceFillets):null,structure:document.documentElement.dataset.franceFilletStructure?JSON.parse(document.documentElement.dataset.franceFilletStructure):null,rails:document.documentElement.dataset.simulatedBridgeRails?JSON.parse(document.documentElement.dataset.simulatedBridgeRails):null,roof:window.__roofStats??null,road:{checks,misses,error,center,terrainAbove,landChecks,landMissing,landStep},length:LEN,ascent:real.simulation.ascentMeters,grade:gradeAtCourseStation(corner),elevation:sourceElevationAt(corner)};
 }finally{st.s=oldS;camera.position.copy(oldCam);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',choices=['F','R'],action='append');p.add_argument('--variant',choices=['glandon','croix'],required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];needle='const franceFilletModule=SIM_ROUTE&&real.terrainOriginEPSG2154&&';assert instrumented.count(needle)==1;old=instrumented.replace('simulated-france-glandon-fillets.mjs?v=5','simulated-france-glandon-fillets-baseline-qa.mjs',1);previous=subprocess.check_output(['git','show','54045aa:assets/simulated-france-glandon-fillets.mjs'],cwd=ROOT).decode('utf-8');results=[]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.environ.get('VRIDE_QA_CHROME',r'C:\Program Files\Google\Chrome\Application\chrome.exe'),headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   for direction in a.route or ['F','R']:
    route=('sim-marmotte-' if direction=='F' else 'sim-reverse-marmotte-')+a.variant;corner=({'glandon':(170392.4392117667,4843.770788233291),'croix':(40191.92214496816,137762.55785503186)}[a.variant][0 if direction=='F' else 1]);station=corner-14
    for enabled in [0,1]:
     def offline(req):
      url=req.request.url
      if not url.startswith(base+'/'):return req.abort()
      path=urlparse(url).path
      if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented if enabled else old)
      if path=='/assets/simulated-france-glandon-fillets-baseline-qa.mjs':return req.fulfill(status=200,content_type='text/javascript',body=previous)
      if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline Glandon fillet QA.')
      if path.startswith('/api/'):return req.abort()
      return req.continue_()
     ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:85,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and any(v in msg.text for v in ['Shader Error','WebGLProgram','INVALID_OPERATION']) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);d=page.evaluate('v=>window.__glandonFilletActual(v)',{'station':station,'corner':corner});assert d,err;(a.out/f'{direction}-{enabled}.png').write_bytes(base64.b64decode(d.pop('frame').split(',',1)[1]));diag=d.get('shoulderDiagnostic');
     if diag:
      for f in diag['frames']:(a.out/f'{direction}-{enabled}-{f["key"]}.png').write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]))
     d['errors']=err;d['direction']=direction;d['enabled']=enabled;results.append(d);print(json.dumps(d),flush=True);(a.out/'proof.json').write_text(json.dumps(results,indent=2));ctx.close()
   browser.close()
  for d in results:
   assert d['composer'] and not d['contextLost'] and not d['errors'] and d['road']['misses']==0 and d['road']['error']<.01 and d['road']['terrainAbove']==0,d
   if not d['enabled']:assert (d['plan']['accepted']==56 if a.variant=='glandon' else d['plan'] is None),d
   if d['enabled']:assert d['plan']['accepted']==215 and d['plan']['laneContact']['missing']==0 and d['structure']['unmappedBridgeRows']==d['structure']['unmappedRoofRows']==0 and d['road']['center']<.01 and d['road']['landMissing']==0,d
  for i in range(0,len(results),2):
   b,c=results[i:i+2];assert (b['length'],b['ascent'],b['grade'],b['elevation'],b['roof'],b['rails'])==(c['length'],c['ascent'],c['grade'],c['elevation'],c['roof'],c['rails']),[b,c]
 finally:server.shutdown()
if __name__=='__main__':main()
