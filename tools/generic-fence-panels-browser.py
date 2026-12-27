"""Bounded normal browser verification for generic pasture fence only, offline.
No external account/trainer or activity writes. Each context captures 3 adjacent frames.
"""
import argparse,base64,functools,http.server,json,pathlib,re,subprocess,threading,os,sys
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
window.__qaFenceStart=(profile=null)=>{
 if(profile){const old=scene.getObjectByName('Grounded pasture fence posts');setLiveProfile(profile);if(old&&old===scene.getObjectByName('Grounded pasture fence posts'))throw Error('fences not replanned');}
 const raw=JSON.parse(document.documentElement.dataset.genericFencePanels||'[]');if(!raw.length)throw Error('no pasture fences');
 const posts=scene.getObjectByName('Grounded pasture fence posts'),rails=scene.getObjectByName('Terrain-pitched pasture fence rails');
 const ray=new THREE.Raycaster(),down=new V3(0,-1,0),m=new THREE.Matrix4(),result={panelCount:raw.length,visiblePosts:posts.count,visibleRails:rails.count,roadProbes:0,intrusions:0,footProbes:0,missing:0,minEmbed:Infinity,maxEmbed:-Infinity,maxGroundError:0};
 function offRoad(p){ray.set(new V3(p.x,5000,p.z),down);ray.near=0;ray.far=10000;result.roadProbes++;if(ray.intersectObject(road,false).length)result.intrusions++;}
 for(let i=0;i<Math.min(12,posts.count);i++){
  posts.getMatrixAt(i,m);for(const x of [-.055,0,.055])for(const z of [-.055,0,.055]){const p=new V3(x,-.125,z).applyMatrix4(m);offRoad(p);result.footProbes++;ray.set(new V3(p.x,p.y+2,p.z),down);ray.near=0;ray.far=4;const h=ray.intersectObject(terrain,false)[0];if(!h){result.missing++;continue;}const embed=h.point.y-p.y;result.minEmbed=Math.min(result.minEmbed,embed);result.maxEmbed=Math.max(result.maxEmbed,embed);result.maxGroundError=Math.max(result.maxGroundError,Math.abs(h.point.y-meshH(p.x,p.z)));}
  rails.getMatrixAt(i,m);for(let j=0;j<=16;j++)for(const y of [-.04,.04])for(const z of [-.025,0,.025])offRoad(new V3(-.5+j/16,y,z).applyMatrix4(m));
 }
 const target=raw[0].a;let i=0,best=Infinity;for(let j=0;j<P.length;j++){const d=Math.hypot(P[j].x-target.x,P[j].z-target.z);if(d<best){best=d;i=j;}}
 st.s=Math.max(0,i/P.length*LEN-10);st.v=0;overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);setCameraView(0);window.__qaFenceResult=null;window.__qaFenceCapture={frames:4,images:[],result};
};
'''
CAPTURE=r'''
if(window.__qaFenceCapture&&--window.__qaFenceCapture.frames<=0){const s=window.__qaFenceCapture;s.images.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),png:renderer.domElement.toDataURL('image/png')});if(s.images.length===3){window.__qaFenceResult={proof:s.result,images:s.images,contextLost:renderer.getContext().isContextLost(),composer:activeGraphicsProfile.composerEnabled};window.__qaFenceCapture=null;}else{st.s+=.2;s.frames=1;}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--course',action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8-sig');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+PROBE+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.environ.get('VRIDE_QA_CHROME',r'C:\Program Files\Google\Chrome\Application\chrome.exe'),headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline decorative fence QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for course in a.course or ['valley','live']:
    ctx=browser.new_context(viewport={'width':1200,'height':800},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:75,liveProfile:"rolling"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:(err.append(str(e)),print('PAGE ERROR '+str(e),flush=True)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
    page.goto(f'{base}/ride.html?course={course}&testTrainer=1',wait_until='domcontentloaded',timeout=240000);
    try:page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=200000)
    except Exception as e:
     print(json.dumps({'course':course,'boot':page.evaluate('window.__ICSA_BOOT'), 'errors':err}),flush=True);raise
    print(json.dumps({'course':course,'boot':page.evaluate('window.__ICSA_BOOT'), 'errors':err}),flush=True);assert page.evaluate('!!window.__ICSA_BOOT?.firstFrameAt'),err
    for profile in ([None,'flat'] if course=='live' else [None]):
     label=course+('-'+profile if profile else '');page.evaluate('p=>window.__qaFenceStart(p)',profile);page.wait_for_function('!!window.__qaFenceResult',timeout=240000);res=page.evaluate('window.__qaFenceResult');proof=res['proof'];images=res.pop('images')
     for i,img in enumerate(images):
      (a.out/(label+f'-{i}.png')).write_bytes(base64.b64decode(img.pop('png').split(',',1)[1]));
     res['poses']=images;res['errors']=err;(a.out/(label+'.json')).write_text(json.dumps(res,indent=2));print(json.dumps(res),flush=True);assert not err and not res['contextLost'] and proof['footProbes']>0 and proof['intrusions']==proof['missing']==0 and proof['minEmbed']>=.05 and proof['maxEmbed']<=.20 and proof['maxGroundError']<.01,res
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
