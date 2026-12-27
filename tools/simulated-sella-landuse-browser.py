"""One actual normal-composer Sella source-cover A/B in one browser context."""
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
window.__qaCoverStart=({s,enabled,count,clearFog})=>{if(!sellaSourceCoverTexture)throw Error('Missing source cover');sellaSourceCoverEnabled.value=enabled;WEATHER.golden.fog=clearFog ? .00043 : .0007;overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaCoverDone=null;window.__qaCover={s,count,warm:3,frames:[],enabled};};
'''
CAPTURE=r'''
if(window.__qaCover){const q=window.__qaCover;st.v=0;if(q.warm>0)q.warm--;else{const rays=[],ray=new THREE.Raycaster();for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(st.s,lane,{});if(!p)throw Error('missing road');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];rays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}q.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),grade:gradeAtCourseStation(st.s),sourceElevation:sourceElevationAt(st.s),composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),cover:sellaSourceCoverEnabled.value,fog:scene.fog.density,compiled:window.__qaSourceCoverCompiled,rays,png:renderer.domElement.toDataURL('image/png')});if(q.frames.length>=q.count){window.__qaCoverDone=q.frames;window.__qaCover=null;}else{st.s=q.s+q.frames.length*2.5;st.v=0;}}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--poses',type=float,nargs='+',default=[6750,10200]);p.add_argument('--detail',type=int,default=75);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='if(sellaSourceCoverTexture)sellaSourceCoverModule?.patchSellaSourceCover(s,{texture:sellaSourceCoverTexture,uniform:sellaSourceCoverEnabled});';assert html.count(needle)==1;html=html.replace(needle,"if(sellaSourceCoverTexture){const ok=sellaSourceCoverModule.patchSellaSourceCover(s,{texture:sellaSourceCoverTexture,uniform:sellaSourceCoverEnabled});window.__qaSourceCoverCompiled={ok,uniform:s.uniforms.uSellaSourceCoverEnabled===sellaSourceCoverEnabled,normal:s.fragmentShader.includes('#include <normal_fragment_maps>'),snow:s.fragmentShader.includes('sellaCoverWeight*sellaBare*(1.-snowAmt)')};}",1);needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source cover QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute=sim-sellaronda-forward&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print('boot',round(time.monotonic()-boot,2),flush=True);proof={}
   for pose in a.poses:
    r={};proof[str(pose)]=r
    for mode,enabled,clearFog in [('baseline',0,False),('candidate',1,False)]+([('fog-only',0,True)] if pose==a.poses[0] else []):
     page.evaluate('p=>window.__qaCoverStart(p)',{'s':pose,'enabled':enabled,'count':2 if mode=='candidate' else 1,'clearFog':clearFog});page.wait_for_function('!!window.__qaCoverDone',timeout=180000);frames=page.evaluate('window.__qaCoverDone');r[mode]=frames
     for i,f in enumerate(frames):
      (a.out/(str(int(pose))+'-'+mode+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert f['station']==pose+i*2.5 and f['cover']==enabled and abs(f['fog']-(.00043 if clearFog else .0007))<1e-8 and f['composer'] and not f['contextLost'] and all(f['compiled'].values()) and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in f['rays']),f
     print(pose,mode,frames,flush=True);(a.out/'proof.json').write_text(json.dumps({'poses':proof,'errors':err},indent=2),encoding='utf-8');assert not err,err
    assert r['baseline'][0]['grade']==r['candidate'][0]['grade'] and r['baseline'][0]['sourceElevation']==r['candidate'][0]['sourceElevation'];assert all(abs(x-y)<.02 for x,y in zip(r['baseline'][0]['camera'],r['candidate'][0]['camera']))
   ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
