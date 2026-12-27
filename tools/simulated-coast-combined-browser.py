"""Bounded normal-composer actual combined BGT/coast tree proof. Offline only."""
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
PROBE=r'''
if(SIM_COAST&&testTrainerEnabled)window.__combinedCoast=(station,includeRoots=false)=>{
 const p=at(station,mkPose()),ahead=at(station+18,mkPose()),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{st.s=station;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,station,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
 const groups=sceneryLodTargets.filter(t=>['tree','scenery'].includes(t.kind)),densityBefore=groups.reduce((n,t)=>n+t.mesh.count,0),saved=groups.map(t=>t.mesh.count);applySceneryDensity(groups,{sceneryDensity:.35,propDensity:.35});const densityLow=groups.reduce((n,t)=>n+t.mesh.count,0);groups.forEach((t,i)=>t.mesh.count=saved[i]);const densityRestored=groups.reduce((n,t)=>n+t.mesh.count,0);
 nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,performance.now());
 const qa=window.vrideSimulatedGenericHabitatQa(),hab=window.vrideCoastHabitatQa(),ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0,center=0;for(const s of [station-5,station,station+5])for(const lane of [-2.4,0,2.4]){const a=sampleRoadContact(s,lane,{});if(!a){misses++;continue;}if(lane===0){const n=at(s,mkPose());center=Math.max(center,Math.hypot(n.p.x-a.x,n.p.z-a.z));}ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const hits=ray.intersectObject(road,true);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));}
 const roots=qa.roots.map(r=>({...r,cls:coastHabitat.at(r.x,r.z)})),forbidden=roots.filter(r=>[1,2,3,7,8,9,10].includes(r.cls)).length;
 return {station,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),position:p.p.toArray(),forward:p.t.toArray(),nearTree:nearTreeLOD.stats(),density:{before:densityBefore,low:densityLow,restored:densityRestored},habitat:qa.stats,sourcePlants:hab.stats,surfaceCells:hab.surfaceCells,cityBuildings:window.vrideSimulatedCityQa()?.stats.mountedBuildings,forbidden,road:{checks:9,misses,error,center},length:LEN,ascent:real.simulation.ascentMeters,...(includeRoots?{roots}:{}),frame:renderer.domElement.toDataURL('image/png')};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 direction=a.direction;route='sim-coast-hoeken-noordwijk' if direction=='F' else 'sim-coast-noordwijk-hoeken';poses=[('woodland',29095),('dune',8750),('harbour',17750)] if direction=='F' else [('woodland',12814),('dune',33042),('harbour',24041)]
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
    res=page.evaluate('v=>window.__combinedCoast(...v)',[s,name=='woodland']);assert res and 'frame'in res,{'result':res,'errors':err};png=res.pop('frame');(a.out/(name+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result.append(res);print(json.dumps({k:v for k,v in res.items() if k!='roots'}),flush=True);(a.out/'proof.json').write_text(json.dumps({'route':route,'proof':result,'errors':err},indent=2))
   assert not err,err;ctx.close();browser.close()
  for x in result:assert x['composer'] and not x['contextLost'] and x['forbidden']==0 and x['road']['misses']==0 and x['road']['error']<.1 and x['road']['center']<.01 and x['cityBuildings']==52 and x['density']['before']==x['density']['restored'] and x['nearTree']['triangles']<=180000,x
  assert result[0]['nearTree']['active']>0 and result[0]['nearTree'].get('species'),result[0]['nearTree']
 finally:server.shutdown()
if __name__=='__main__':main()