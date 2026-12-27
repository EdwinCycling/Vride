"""One actual composer context, same-pose source spruce proxy A/B. No road or account edits."""
import argparse,base64,functools,http.server,json,pathlib,re,threading,sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
SEEK=r"""
window.__qaSpruceSeek=({s,on})=>{const layer=scene.getObjectByName('Sellaronda source-aligned village and alpine forest context');layer.traverse(o=>{if(o.userData.qaOrganic)o.visible=on;if(o.userData.qaOldSpruce)o.visible=!on;});overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaSpruceCapture={n:3,on};window.__qaSpruceResult=null;};
"""
CAPTURE=r"""
if(window.__qaSpruceCapture){st.v=0;if(--window.__qaSpruceCapture.n===0){const qa=window.__qaSpruceCapture,layer=scene.getObjectByName('Sellaronda source-aligned village and alpine forest context'),ray=new THREE.Raycaster(),roadRays=[];let newRoots=0,oldRoots=0,newSlots=0,oldSlots=0,activeTriangles=0,broken=0,visibleRoots=0,visibleTriangles=0;const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));layer.traverse(o=>{if(o.userData.qaOrganic){newSlots+=o.instanceMatrix.count;if(o.visible){newRoots+=o.count;activeTriangles+=o.geometry.index.count/3*o.count;}if(o.visible!==qa.on)broken++;if(o.visible&&o.parent.visible&&frustum.intersectsObject(o)){visibleRoots+=o.count;visibleTriangles+=o.geometry.index.count/3*o.count;}}if(o.userData.qaOldSpruce){if(o.userData.qaOldCrown)oldSlots+=o.instanceMatrix.count;if(o.visible){activeTriangles+=o.geometry.index.count/3*o.count;if(o.userData.qaOldCrown)oldRoots+=o.count;}if(o.visible===qa.on)broken++;if(o.visible&&o.parent.visible&&frustum.intersectsObject(o)){if(o.userData.qaOldCrown)visibleRoots+=o.count;visibleTriangles+=o.geometry.index.count/3*o.count;}}});for(let s=st.s-5;s<=st.s+5;s+=5)for(const lane of [-2.4,0,2.4]){const q=sampleRoadContact(s,lane,{});ray.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));ray.far=20;const h=ray.intersectObject(road,true)[0],t=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(10-h.distance):null,buried:!!t&&t.distance<9.9});}window.__qaSpruceResult={station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),newRoots,oldRoots,newSlots,oldSlots,activeTriangles,visibleRoots,visibleTriangles,broken,stats:window.vrideSimulatedSellaValleyQa().stats,roadRays,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),png:renderer.domElement.toDataURL()};window.__qaSpruceCapture=null;}}
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--detail',type=int,default=75);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+SEEK+html[m.end(1):]
 mod=(ROOT/'assets/simulated-sella-valley.mjs').read_text(encoding='utf-8');mod=mod.replace('import {planSellaSprucePilot}', 'import {planSellaSprucePilot,makeSellaForestPine}',1);needle='let forestLOD=0;';assert mod.count(needle)==1;mod=mod.replace(needle,needle+'const qaOldForestGeo=[0,1,2].map(v=>keepG(makeSellaForestPine(THREE,v)));',1);needle="if(fol){fol.castShadow=false;for(let i=0;i<rows.length;i++)";assert mod.count(needle)==1;mod=mod.replace(needle,"if(fol){fol.userData.qaOrganic=true;const oldScale=p=>[p.h/10.8*p.widthFactor,p.h/10.8,p.h/10.8*p.widthFactor],oldCrown=inst(g,qaOldForestGeo[v],needles,rows,'QA original lathe',oldScale),oldStem=inst(g,stem,bark,rows,'QA original stem',oldScale);for(const old of [oldCrown,oldStem]){old.castShadow=false;old.visible=false;old.userData.qaOldSpruce=true;}oldCrown.userData.qaOldCrown=true;fol.castShadow=false;for(let i=0;i<rows.length;i++)",1)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path=='/assets/simulated-sella-valley.mjs':return r.fulfill(status=200,content_type='text/javascript; charset=utf-8',body=mod)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline Sella QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute=sim-sellaronda-reverse&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print('boot complete',flush=True)
   res={}
   for name,on in [('baseline',False),('candidate',True)]:
    page.evaluate('p=>window.__qaSpruceSeek(p)',{'s':49462,'on':on});page.wait_for_function('!!window.__qaSpruceResult',timeout=180000);r=page.evaluate('window.__qaSpruceResult');(a.out/(name+'.png')).write_bytes(base64.b64decode(r.pop('png').split(',',1)[1]));res[name]=r;print(name,json.dumps(r),flush=True);assert not err and not r['contextLost'] and r['composer'] and r['broken']==0 and r['visibleRoots']>0 and r['newSlots']==r['oldSlots']==475 and (0<r['newRoots']<=475 and r['oldRoots']==0 if on else 0<r['oldRoots']<=475 and r['newRoots']==0) and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in r['roadRays']);(a.out/'proof.json').write_text(json.dumps({'results':res,'errors':err},indent=2),encoding='utf-8')
   old,new=res['baseline'],res['candidate'];assert old['station']==new['station'];assert max(abs(x-y) for x,y in zip(old['camera'],new['camera']))<1e-6;assert new['newRoots']==old['oldRoots'] and new['activeTriangles']<=old['activeTriangles'];ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
