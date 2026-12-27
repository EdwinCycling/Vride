"""Actual coast dune source relief A/B. Separate boot preserves grounded vegetation in both variants."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,time
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r'''
if(SIM_COAST&&testTrainerEnabled)window.__sourceDune=(station,enabled)=>{
 const p=at(station,mkPose()),ahead=at(station+18,mkPose()),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone(),oldTime=uTime.value;
 try{st.s=station;uTime.value=.25;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,station,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);const switched=window.vrideCoastNearDuneMaterialQa(enabled);renderer.setScissorTest(false);if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const frame=renderer.domElement.toDataURL('image/png');
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0,center=0,reliefChecks=0,reliefMissing=0,reliefError=0,overlap=0,rimChecks=0,rimError=0,plantChecks=0,nearPlantChecks=0,plantMissing=0,plantError=0,visibleRelief=0,visibleMaterial=[0,0,0],maxVisible=0,minVisible=0;for(const s of [station-20,station-10,station,station+10,station+20])for(const lane of [-2.4,0,2.4]){const a=sampleRoadContact(s,lane,{});if(!a){misses++;continue;}if(lane===0){const n=at(s,mkPose());center=Math.max(center,Math.hypot(n.p.x-a.x,n.p.z-a.z));}ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const hits=ray.intersectObject(road,true);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));}
 if(coastNearDuneRelief)for(const c of coastNearDuneRelief.cells.values()){if(Math.hypot(c.x-p.p.x,c.z-p.p.z)>230)continue;const div=coastNearDuneRelief.div,fine=coastNearDuneRelief.fine;for(let a=1;a<div;a+=2)for(let b=1;b<div;b+=2){const delta=c.delta[b*(div+1)+a];const v=coastNearDuneRelief.values.get(coastNearDuneRelief.keyAt(c.i*div+a,c.j*div+b));if(Math.abs(delta)<.3&&v.material.weight<.2)continue;const x=c.x+a*fine,z=c.z+b*fine,y=meshH(x,z),pt=new V3(x,y,z).project(camera);if(Math.abs(pt.x)<1.02&&Math.abs(pt.y)<1.02&&pt.z>=-1&&pt.z<=1){visibleRelief++;if(v.material.weight>.2&&v.material.cls>=1&&v.material.cls<=3)visibleMaterial[v.material.cls-1]++;maxVisible=Math.max(maxVisible,delta);minVisible=Math.min(minVisible,delta);}if(reliefChecks<35){reliefChecks++;ray.set(new V3(x,y+18,z),down);ray.near=0;ray.far=60;const hits=ray.intersectObject(coastNearDuneMount,true);if(!hits.length)reliefMissing++;else{reliefError=Math.max(reliefError,Math.abs(hits[0].point.y-y));const all=ray.intersectObject(terrain,true);if(all.some(h=>Math.abs(h.point.y-y)>.025))overlap++;}}}}
 if(coastNearDuneRelief){for(let x=p.p.x-90;x<=p.p.x+90;x+=4)for(let z=p.p.z-90;z<=p.p.z+90;z+=4){if(rimChecks>=45)break;const d=coastNearDuneRelief.cutDistance(x,z),y=coastNearDuneRelief.heightAt(x,z);if(y===null||d<.8||d>4.5)continue;rimChecks++;rimError=Math.max(rimError,Math.abs(y-baseMeshH(x,z)));ray.set(new V3(x,y+15,z),down);ray.near=0;ray.far=50;const hits=ray.intersectObject(terrain,true);if(!hits.length)reliefMissing++;else rimError=Math.max(rimError,Math.abs(hits[0].point.y-y));}}
 const h=window.vrideCoastHabitatQa?.(),closePlants=(h?.plants??[]).filter(a=>Math.hypot(a.x-p.p.x,a.z-p.p.z)<=170),changedPlant=a=>{const y=coastNearDuneRelief?.heightAt(a.x,a.z);return y!==null&&y!==undefined&&Math.abs(y-baseMeshH(a.x,a.z))>.1;};closePlants.sort((a,b)=>Number(changedPlant(b))-Number(changedPlant(a)));for(const a of closePlants){if(plantChecks>=35)break;plantChecks++;if(changedPlant(a))nearPlantChecks++;ray.set(new V3(a.x,a.groundY+10,a.z),down);ray.near=0;ray.far=40;const hits=ray.intersectObject(terrain,true);if(!hits.length)plantMissing++;else plantError=Math.max(plantError,Math.abs(hits[0].point.y-a.groundY));}
 const city=window.vrideCoastNorthCityQa?.()?.stats?.districts?.map(x=>[x.name,x.stats.mountedBuildings])??[],nearCity=window.vrideCoastNorthNearCityQa?.()?.stats?.districts?.map(x=>[x.name,x.stats.mountedBuildings])??[],furniture=window.vrideCoastFurnitureQa?.()?.stats??null;
 return {station,enabled,switched,city,nearCity,furniture,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),position:p.p.toArray(),forward:p.t.toArray(),stats:window.vrideCoastNearDuneQa?.()?.stats??null,batches:coastNearDuneMount?.children.length??0,reliefChecks,reliefMissing,reliefError,overlap,rimChecks,rimError,plantChecks,nearPlantChecks,plantMissing,plantError,visibleRelief,visibleMaterial,maxVisible,minVisible,road:{checks:15,misses,error,center},length:LEN,ascent:real.simulation.ascentMeters,frame};}finally{window.vrideCoastNearDuneMaterialQa(true);st.s=oldS;uTime.value=oldTime;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 route='sim-coast-hoeken-noordwijk';poses=[('southern-source-ridge',9986),('middle-source-ridge',15585)]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];result=[];err=[]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(req):
    url=req.request.url
    if not url.startswith(base+'/'):return req.abort()
    path=urlparse(url).path
    if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline coast proof.')
    if path.startswith('/api/'):return req.abort()
    return req.continue_()
   ctx=browser.new_context(viewport={'width':1060,'height':720},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
   start=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=170000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=170000);print('boot',round(time.monotonic()-start,2),err,flush=True)
   for name,s in poses:
    for enabled in [False,True]:
     res=page.evaluate('v=>window.__sourceDune(...v)',[s,enabled]);assert res and 'frame'in res,{'result':res,'errors':err};png=res.pop('frame');(a.out/(('candidate' if enabled else 'baseline')+'-'+name+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result.append(res);print(json.dumps(res),flush=True);(a.out/'proof.json').write_text(json.dumps({'route':route,'proof':result,'errors':err},indent=2))
   assert not err,err;ctx.close();browser.close()
  for x in result:assert x['composer'] and not x['contextLost'] and x['road']['misses']==0 and x['road']['error']<.1 and x['road']['center']<.01 and x['plantMissing']==0 and x['plantError']<.13,x
  assert all(x['switched'] and x['overlap']==0 and x['rimError']<.02 and x['reliefMissing']==0 and x['reliefError']<.02 for x in result),result
  assert any(x['visibleRelief']>15 and x['reliefMissing']==0 and x['reliefError']<.02 and x['overlap']==0 and x['rimError']<.02 and x['stats']['cells']>100 for x in result),result
 finally:server.shutdown()
if __name__=='__main__':main()
