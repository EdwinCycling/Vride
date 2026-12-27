"""Actual coast skyline candidate: one context, identical camera with visual group off/on."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re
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
if(SIM_COAST&&testTrainerEnabled)window.__cycleWidthBrowser=(station,diagnose=false)=>{
 const s=Math.max(2,Math.min(LEN-2,station)),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const frame=renderer.domElement.toDataURL('image/png'),ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0,center=0,checks=0,terrainAbove=0,landMissing=0,oldShoulderHits=0,maxShoulderStep=0;const types=[],cuts=scene.getObjectByName('Virtual cut slopes and shoulders'),legacy=[];scene.traverse(o=>{if(o.name==='Legacy standalone shoulder overlay')legacy.push(o);});const pos=road.geometry.attributes.position;
 function cast(x,y,z,objects){ray.set(new V3(x,y+15,z),down);ray.near=0;ray.far=100;return ray.intersectObjects(objects.filter(Boolean),true);}
 for(let t=Math.max(1,s-12);t<=Math.min(LEN-1,s+30);t+=3){const pose=at(t,mkPose()),row=renderRowAtStation(t),i=Math.min(P.length-2,Math.floor(row)),f=row-i,edge=j=>[pos.getX(i*2+j)+(pos.getX((i+1)*2+j)-pos.getX(i*2+j))*f,pos.getZ(i*2+j)+(pos.getZ((i+1)*2+j)-pos.getZ(i*2+j))*f],ea=edge(0),eb=edge(1),width=Math.hypot(ea[0]-eb[0],ea[1]-eb[1]),v=coastCycleSource?.at(pose.p.x,pose.p.z);types.push({station:t,type:v?.type??0,sourceWidth:v?.width??0,width,weight:v?.weight??0});for(const lane of [-2.4,0,2.4]){checks++;const a=sampleRoadContact(t,lane,{});if(!a){misses++;continue;}if(lane===0)center=Math.max(center,Math.hypot(pose.p.x-a.x,pose.p.z-a.z));const hits=cast(a.x,a.y,a.z,[road]);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));const ground=cast(a.x,a.y,a.z,[terrain]);if(ground.length&&ground[0].point.y>a.y+.03)terrainAbove++;}
 if(coastCycleWidths&&width<6.9){for(const side of [-1,1]){const e=side<0?ea:eb,other=side<0?eb:ea,dx=(e[0]-other[0])/width,dz=(e[1]-other[1])/width,around=[.12,.45,1,2.2];let last=null;for(const d of around){const x=e[0]+dx*d,z=e[1]+dz*d,land=cast(x,pose.p.y,z,[terrain,cuts,road]);if(!land.length)landMissing++;else{if(last)maxShoulderStep=Math.max(maxShoulderStep,Math.abs(land[0].point.y-last));last=land[0].point.y;}if(cast(x,pose.p.y,z,legacy).length)oldShoulderHits++;}}}}
 const glareFrames={},glareHits=[];if(diagnose&&composer){const passes=[bloom,rays,lens],enabled=passes.map(p=>p?.enabled),oldSun=sun.intensity,snap=k=>{glareFrames[k]=renderer.domElement.toDataURL('image/png');};try{snap('full');renderer.render(scene,camera);snap('direct');for(let i=0;i<passes.length;i++){if(!passes[i])continue;passes[i].enabled=false;composer.render();snap(['no-bloom','no-rays','no-lens'][i]);passes[i].enabled=enabled[i];}sun.intensity=0;composer.render();snap('no-sun');}finally{sun.intensity=oldSun;passes.forEach((p,i)=>{if(p)p.enabled=enabled[i]});}
 const visible=[];scene.traverseVisible(o=>{if(o.isMesh&&o.geometry&&o.material)visible.push(o);});for(const [x,y] of [[631,467],[628,464],[620,480],[640,466],[660,500]]){ray.setFromCamera(new THREE.Vector2(2*x/renderer.domElement.width-1,1-2*y/renderer.domElement.height),camera);ray.near=0;ray.far=500;const hits=ray.intersectObjects(visible,false).slice(0,4).map(h=>({distance:h.distance,name:h.object.name||h.object.parent?.name||'',uuid:h.object.uuid,material:Array.isArray(h.object.material)?h.object.material.map(m=>({name:m.name,type:m.type,alphaTest:m.alphaTest,transparent:m.transparent,roughness:m.roughness})): {name:h.object.material.name,type:h.object.material.type,alphaTest:h.object.material.alphaTest,transparent:h.object.material.transparent,roughness:h.object.material.roughness},instanceId:h.instanceId,point:h.point.toArray(),face:h.faceIndex,uv:h.uv?.toArray()}));glareHits.push({x,y,hits});}}
 return {glareFrames,glareHits,station:s,stats:coastCycleWidths?.stats??null,types,road:{checks,misses,error,center,terrainAbove,landMissing,oldShoulderHits,maxShoulderStep},composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,frame};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
 };
if(SIM_COAST&&testTrainerEnabled)window.__coastLandmarkFinishBrowser=async(station,isNoord)=>{
 const s=Math.max(2,Math.min(LEN-2,station)),oldS=st.s,oldCam=camera.position.clone(),q=camera.quaternion.clone();let mounted=null,oldGroup=null,oldVisible=true;
 try{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
 const source=(await import(isNoord?'./assets/simulated-coast-noordwijk-city-source.mjs?v=1':'./assets/simulated-coast-katwijk-city-source.mjs?v=1')).COAST_NORTH_CITY_SOURCE.models.find(b=>b.landmark),qa=window.vrideCoastNorthCityQa(),info=qa.plans.flatMap(x=>x.buildings).find(b=>b.id===source.id),finish=await import('./assets/simulated-coast-landmark-finish.mjs?qa=1');oldGroup=scene.getObjectByName(source.landmark+' public relative shape');if(!oldGroup||!info)return null;oldVisible=oldGroup.visible;oldGroup.visible=true;const frame=()=>{composer.render();return renderer.domElement.toDataURL('image/png');};const baseline=frame(),oldBox=new THREE.Box3().setFromObject(oldGroup);
 const foundation=oldGroup.children.find(o=>o.material?.color?.getHex()===0x9b9486)?.geometry?.attributes?.position?.array??[];const b={...source,cx:source.originRD[0]-real.terrainOriginEPSG28992[0],cz:real.terrainOriginEPSG28992[1]-source.originRD[1],lift:info.supports[0][3]-source.foundationEdges[0][0][1],foundation:Array.from(foundation)};mounted=finish.mountAccurateCoastalLandmark(THREE,scene,b,document);oldGroup.visible=false;mounted.group.visible=true;scene.updateMatrixWorld(true);const candidate=frame(),newBox=new THREE.Box3().setFromObject(mounted.group);return {station:s,landmark:source.landmark,oldBox:[oldBox.min.toArray(),oldBox.max.toArray()],newBox:[newBox.min.toArray(),newBox.max.toArray()],oldHeight:oldBox.max.y,newHeight:newBox.max.y,sourceFootprint:mounted.group.userData.sourceFootprint,batches:mounted.group.children.length,baseline,candidate};}finally{mounted?.dispose();if(oldGroup)oldGroup.visible=oldVisible;st.s=oldS;camera.position.copy(oldCam);camera.quaternion.copy(q);}
};
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',default='sim-coast-hoeken-noordwijk');p.add_argument('--variant',choices=['baseline','candidate'],required=True);p.add_argument('--landmarks-file',type=pathlib.Path);p.add_argument('--stations',type=int,nargs='+');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 result={}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/assets/simulated-coast-landmark-finish.mjs' and a.landmarks_file:return route.fulfill(status=200,content_type='text/javascript',body=a.landmarks_file.read_text(encoding='utf-8'));
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline coast QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1'+('&qaCoastCycleSurface=off' if a.variant=='baseline' else ''),wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
   result=[]
   offsets=a.stations or ([32698,21555,21504] if a.route=='sim-coast-noordwijk-hoeken' else [9108,19072,19012])
   for off in offsets:
    res=page.evaluate('v=>window.__cycleWidthBrowser(...v)',[off,a.variant=='candidate' and a.route=='sim-coast-noordwijk-hoeken' and off==32698]);assert res,err;glare=res.pop('glareFrames',{});
    for key,uri in glare.items():(a.out/('glare-'+key+'.png')).write_bytes(base64.b64decode(uri.split(',',1)[1]));
    png=res.pop('frame');(a.out/(a.variant+'-'+str(off)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result.append(res);print(json.dumps({'variant':a.variant,'frame':res,'errors':err}),flush=True);(a.out/'proof.json').write_text(json.dumps(result,indent=2))
   if a.landmarks_file and a.variant=='candidate' and a.route=='sim-coast-hoeken-noordwijk':
    lm=[]
    for off,noord in [(35181,False),(41699,True)]:
     d=page.evaluate('v=>window.__coastLandmarkFinishBrowser(...v)',[off,noord]);assert d
     for side in ['baseline','candidate']:(a.out/('landmark-'+side+'-'+str(off)+'.png')).write_bytes(base64.b64decode(d.pop(side).split(',',1)[1]))
     lm.append(d);print(json.dumps({'landmark':d}),flush=True);(a.out/'landmark-proof.json').write_text(json.dumps(lm,indent=2))
    assert all(abs(d['oldHeight']-d['newHeight'])<.01 and d['sourceFootprint'] and d['batches']<=4 for d in lm),lm
   assert not err,err;ctx.close();browser.close()
  assert all(x['composer'] and x['road']['misses']==0 and x['road']['error']<.1 and x['road']['center']<.01 and x['road']['terrainAbove']==0 for x in result),result
  if a.variant=='candidate':
   assert result[0]['stats']['narrowM']>20000 and all(x['road']['landMissing']==0 and x['road']['oldShoulderHits']==0 for x in result),result
   if not a.stations:
    assert any(t['type']==1 and t['width']<4.2 for t in result[0]['types']),result
    assert any(t['type']==2 and t['width']<4.5 for t in result[1]['types']),result
  else:assert all(abs(t['width']-7)<.003 for x in result for t in x['types']),result
  (a.out/'proof.json').write_text(json.dumps(result,indent=2))
 finally:server.shutdown()
if __name__=='__main__':main()
