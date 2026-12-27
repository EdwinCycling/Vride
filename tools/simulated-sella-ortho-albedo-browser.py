"""One actual normal-composer source orthophoto albedo A/B per direction."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
SEEK=r'''
window.__qaOrthoStart=({s,enabled,count})=>{if(!window.vrideSellaOrthoQa)throw Error('Missing BZ source albedo layer');window.vrideSellaOrthoQa(enabled);const sheep=scene.getObjectByName('Representative grazing sheep in mapped Sella grassland');if(sheep)sheep.visible=false;overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaOrthoDone=null;window.__qaOrtho={s,count,warm:3,frames:[],enabled};};
'''
CAPTURE=r'''
if(window.__qaOrtho){const q=window.__qaOrtho;st.v=0;if(q.warm>0)q.warm--;else{const rays=[],ray=new THREE.Raycaster();for(let s=st.s-5;s<=st.s+5;s+=2.5)for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(s,lane,{});if(!p)throw Error('missing road');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];rays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}q.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),grade:gradeAtCourseStation(st.s),sourceElevation:sourceElevationAt(st.s),composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),source:window.vrideSellaOrthoQa(),fog:scene.fog.density,compiled:window.__qaOrthoCompiled,rays,png:renderer.domElement.toDataURL('image/png')});if(q.frames.length>=q.count){window.__qaOrthoDone=q.frames;window.__qaOrtho=null;}else{st.s=q.s+q.frames.length*2.5;st.v=0;}}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);p.add_argument('--pose',type=float,required=True);p.add_argument('--detail',type=int,default=85);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='if(sellaOrthoLayer)sellaOrthoModule?.patchSellaOrthoAlbedo(s,sellaOrthoLayer);';assert html.count(needle)==1;html=html.replace(needle,"if(sellaOrthoLayer){const p=sellaOrthoModule?.patchSellaOrthoAlbedo(s,sellaOrthoLayer);if(p)window.__qaOrthoCompiled={ortho:s.fragmentShader.includes('uSellaOrthoAlbedo'),normals:s.fragmentShader.includes('#include <normal_fragment_maps>'),haze:s.fragmentShader.includes('uHazeCol*.86'),near:s.fragmentShader.includes('smoothstep(82.,200.,vTerrainDist)'),snow:s.fragmentShader.includes('1.-smoothstep(.15,.80,snowAmt)')};}",1);needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';route='sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source albedo QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print('boot',round(time.monotonic()-boot,2),flush=True);proof={}
   for mode,enabled in [('baseline',0),('candidate',1)]:
    page.evaluate('p=>window.__qaOrthoStart(p)',{'s':a.pose,'enabled':enabled,'count':2 if mode=='candidate' else 1});page.wait_for_function('!!window.__qaOrthoDone',timeout=180000);frames=page.evaluate('window.__qaOrthoDone');proof[mode]=frames
    for i,f in enumerate(frames):
     (a.out/(a.direction+'-'+str(int(a.pose))+'-'+mode+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert f['station']==a.pose+i*2.5 and f['source']['enabled']==enabled and f['composer'] and not f['contextLost'] and all(f['compiled'].values()) and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in f['rays']),f
    print(mode,[(f['station'],f['source']['enabled'],f['compiled']) for f in frames],flush=True);(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof,'errors':err},indent=2),encoding='utf-8');assert not err,err
   x,y=proof['baseline'][0],proof['candidate'][0];assert x['grade']==y['grade'] and x['sourceElevation']==y['sourceElevation'] and x['fog']==y['fog'] and all(abs(a-b)<.02 for a,b in zip(x['camera'],y['camera']));ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
