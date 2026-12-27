"""One offline native composer context. Same pose source-only species A/B."""
import argparse,base64,functools,http.server,json,pathlib,re,threading,time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
HOOK=r"""
window.__sourceForestEntries=[];const qaSourceOldAdd=nearTreeLOD.addEntry;nearTreeLOD.addEntry=function(p){const e=qaSourceOldAdd(p);if(e&&p.owner?.name==='IGN representative French forest')window.__sourceForestEntries.push(e);return e;};
"""
SEEK=r"""
window.__qaSourceForestPick=()=>{const entries=window.__sourceForestEntries;let best=null;for(let s=40;s<LEN-50;s+=20){const a=sampleRoadContact(s,0,{}),b=sampleRoadContact(s+20,0,{});if(!a||!b)continue;const n=Math.hypot(b.x-a.x,b.z-a.z);if(n<1)continue;let score=0;for(const e of entries){const dx=e.x-a.x,dz=e.z-a.z,d=Math.hypot(dx,dz),ahead=(dx*(b.x-a.x)+dz*(b.z-a.z))/n,side=Math.sqrt(Math.max(0,d*d-ahead*ahead));if(e.index<e.mesh.count&&d<35&&ahead>7&&ahead<30&&side<ahead*.95&&Math.abs(e.y-a.y)<9)score+=1+(35-d)/30;}if(score>(best?.score??0))best={s,score};}return best;};
window.__qaSourceForestSeek=({s,on})=>{for(const e of window.__sourceForestEntries)e.minDetail=on?80:101;overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});window.__qaSourceForestCapture={n:4,on};window.__qaSourceForestResult=null;};
"""
CAPTURE=r"""
if(window.__qaSourceForestCapture){st.v=0;if(--window.__qaSourceForestCapture.n===0){const entries=window.__sourceForestEntries,hidden=entries.filter(e=>e.hidden),m=new THREE.Matrix4(),ray=new THREE.Raycaster(),roadRays=[];for(let s=st.s-5;s<=st.s+5;s+=5)for(const lane of [-2.4,0,2.4]){const q=sampleRoadContact(s,lane,{});ray.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));ray.far=20;const h=ray.intersectObject(road,true)[0],t=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(10-h.distance):null,buried:!!t&&t.distance<9.9});}let paired=0,broken=0;for(const e of hidden){e.mesh.getMatrixAt(e.index,m);if(m.elements[0]!==0)broken++;if(e.trunk){paired++;e.trunk.getMatrixAt(e.index,m);if(m.elements[0]!==0)broken++;}}window.__qaSourceForestResult={station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),registered:entries.length,hidden:hidden.length,paired,broken,counts:nearTreeLOD.stats(),near:nearTreeLOD.probe(camera.position.x,camera.position.z,45),roadRays,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),png:renderer.domElement.toDataURL()};window.__qaSourceForestCapture=null;}}
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',default='sim-glandon-north-forward');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='  const franceForest=franceForestPlan?';assert html.count(needle)==1;html=html.replace(needle,HOOK+'\n'+needle,1);needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source forest QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);pick=page.evaluate('window.__qaSourceForestPick()');assert pick, 'no mapped close candidate';print('pick',pick,flush=True)
   res={}
   for name,on in [('baseline',False),('candidate',True)]:
    page.evaluate('p=>window.__qaSourceForestSeek(p)',{'s':pick['s'],'on':on});page.wait_for_function('!!window.__qaSourceForestResult',timeout=180000);r=page.evaluate('window.__qaSourceForestResult');(a.out/(name+'.png')).write_bytes(base64.b64decode(r.pop('png').split(',',1)[1]));res[name]=r;print(name,json.dumps(r),flush=True);assert not err and not r['contextLost'] and r['composer'] and r['broken']==0 and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in r['roadRays']);assert r['hidden']>0 if on else r['hidden']==0
   assert res['baseline']['station']==res['candidate']['station'];assert max(abs(x-y) for x,y in zip(res['baseline']['camera'],res['candidate']['camera']))<1e-6;assert res['candidate']['counts']['species'];(a.out/'proof.json').write_text(json.dumps({'route':a.route,'pick':pick,'results':res,'errors':err},indent=2),encoding='utf-8');ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
