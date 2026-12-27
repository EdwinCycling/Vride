"""QA only: preserve production coast safe normal arrays; temporarily restore old normal/mix for exact A/B."""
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
if(SIM_COAST&&testTrainerEnabled)window.__coastNormalsActual=(station)=>{
 const s=Math.max(2,Math.min(LEN-2,station)),oldS=st.s,oldCam=camera.position.clone(),q=camera.quaternion.clone();const target=scene.getObjectByName('Virtual cut slopes and shoulders'),meshes=[];target?.traverse(o=>{if(o.geometry?.userData.qaCutNormals)meshes.push(o);});if(!meshes.length)return null;
 const saved=meshes.map(o=>({normal:o.geometry.attributes.normal.array.slice(),mix:o.geometry.attributes.aMix.array.slice()}));
 const audit=()=>{let zero=0,neg=0,count=0,minDot=1;for(const m of meshes){const n=m.geometry.attributes.normal,p=m.geometry.attributes.position,a=new V3(),b=new V3(),c=new V3(),f=new V3(),v=new V3();for(let i=0;i<n.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);f.subVectors(b,a).cross(c.sub(a));const mag=f.length();for(let j=i;j<i+3;j++){v.fromBufferAttribute(n,j);count++;if(v.length()<1e-6)zero++;if(mag>=1e-10){const dot=v.dot(f)/mag;minDot=Math.min(minDot,dot);if(dot<0)neg++;}}}}return {zero,neg,count,minDot};};
 const apply=enabled=>meshes.forEach((o,i)=>{const a=o.geometry.attributes,d=enabled?saved[i]:o.geometry.userData.qaCutNormals;a.normal.array.set(d.normal);a.aMix.array.set(d.mix);a.normal.needsUpdate=a.aMix.needsUpdate=true;});
 try{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
 const frames=[];for(const enabled of [0,1]){apply(enabled);composer.render();frames.push({enabled,normals:audit(),frame:renderer.domElement.toDataURL('image/png'),cam:camera.position.toArray()});}
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0;for(const d of [-5,0,5])for(const lane of [-2.4,0,2.4]){const a=sampleRoadContact(s+d,lane,{});if(!a){misses++;continue;}ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const h=ray.intersectObject(road,true)[0];if(!h)misses++;else error=Math.max(error,Math.abs(h.point.y-a.y));}
 return {station:s,frames,composer:activeGraphicsProfile.composerEnabled,bloom:bloom.enabled,contextLost:renderer.getContext().isContextLost(),road:{checks:9,misses,error},length:LEN,ascent:real.simulation.ascentMeters};}finally{apply(1);st.s=oldS;camera.position.copy(oldCam);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',choices=['F','R'],action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];results=[]
 # Actual candidate code runs unchanged; record previous coincident smoothing in QA-only instrumented module.
 src=(ROOT/'assets/simulated-road-structures.mjs').read_text(encoding='utf-8');needle='    if(safeCutNormals)g.attributes.normal.array.set(smoothSimulatedCutNormals(g.attributes.position.array,g.attributes.normal.array));';assert src.count(needle)==1;src=src.replace(needle,"    if(coastal&&safeCutNormals){const raw=g.attributes.normal.array.slice();smoothNormals(g);g.userData.qaCutNormals={normal:g.attributes.normal.array.slice(),mix:new Float32Array(g.attributes.normal.count*2)};g.attributes.normal.array.set(raw);}\n"+needle);needle='     colors.set(sample.subarray(0,3),i*3);mix.set([Math.max(sample[3],steep),sample[4]],i*2);';assert src.count(needle)==1;src=src.replace(needle,needle+"\n     if(g.userData.qaCutNormals){const a=g.userData.qaCutNormals,t=Math.max(0,Math.min(1,(.86-Math.abs(a.normal[i*3+1]))/.20)),s=t*t*(3-2*t);a.mix.set([Math.max(sample[3],s),sample[4]],i*2);}")
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(req):
    url=req.request.url
    if not url.startswith(base+'/'):return req.abort()
    path=urlparse(url).path
    if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path=='/assets/simulated-road-structures.mjs':return req.fulfill(status=200,content_type='text/javascript',body=src)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline coast glare QA.')
    if path.startswith('/api/'):return req.abort()
    return req.continue_()
   for direction in a.route or ['R','F']:
    route='sim-coast-noordwijk-hoeken' if direction=='R' else 'sim-coast-hoeken-noordwijk';ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and any(v in msg.text for v in ['Shader Error','WebGLProgram','INVALID_OPERATION']) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=170000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=170000)
    for station in ([32698,63] if direction=='R' else [35181,32454]):
     d=page.evaluate('v=>window.__coastNormalsActual(v)',station);assert d,err
     for f in d['frames']:(a.out/f'{direction}-{station}-{f["enabled"]}.png').write_bytes(base64.b64decode(f.pop('frame').split(',',1)[1]))
     d['errors']=err;d['direction']=direction;results.append(d);print(json.dumps(d),flush=True);(a.out/'proof.json').write_text(json.dumps(results,indent=2))
    ctx.close()
   browser.close()
  for d in results:
   assert d['composer'] and d['bloom'] and not d['contextLost'] and not d['errors'] and d['road']['misses']==0 and d['road']['error']<.01 and d['frames'][0]['cam']==d['frames'][1]['cam'],d
   a0,b=d['frames'];assert a0['normals']['zero']>0 and b['normals']['zero']==b['normals']['neg']==0 and b['normals']['count']==a0['normals']['count'],d
 finally:server.shutdown()
if __name__=='__main__':main()
