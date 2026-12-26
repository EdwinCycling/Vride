"""Offline headless Chrome verification of Huez bend 7 in the actual virtual ride scene.
No external network, account, trainer, ride save or production changes. The test
only instruments a served copy of ride.html to sample/photograph local poses.
"""
import argparse, base64, functools, http.server, json, pathlib, threading, sys, re
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
class QuietServer(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):
   super().handle_error(request,address)
PROBE=r'''
if(SIM_ROUTE&&testTrainerEnabled)window.__huezSceneryBrowserView=(capture=false,preferred=null)=>{
 const qa=window.vrideSimulatedHuezVisualQa?.();if(!qa)return null;
 const oldS=st.s,originalCamera=camera.position.clone(),originalQ=camera.quaternion.clone(),oldDetail=settings.graphicsDetail;
 const frame=s=>{
  const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());
  camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
  return p;
 };
 const inView=(x,y,z)=>{const a=new V3(x,y,z).project(camera);return a.z>=-1&&a.z<=1&&Math.abs(a.x)<.94&&Math.abs(a.y)<.94;};
 const choices=[];
 for(let s=Math.max(0,qa.anchorM-140);s<=Math.min(LEN,qa.anchorM+65);s+=5){
  frame(s);const visible=qa.actors.filter(a=>inView(a.x,a.y+1.4,a.z)),actors=visible.length;
  const near=visible.length?Math.min(...visible.map(a=>Math.hypot(a.x-camera.position.x,a.z-camera.position.z))):Infinity;
  const church=!!qa.church&&inView(qa.center[0],qa.church.roofMin,qa.center[1]);choices.push({station:s,actors,church,near});
 }
 const churchStation=choices.filter(p=>p.church).sort((a,b)=>b.actors-a.actors)[0]?.station??null;
 const detailStation=choices.filter(p=>p.actors>=3).sort((a,b)=>a.near-b.near)[0]?.station??null;
 const best=preferred??choices.sort((a,b)=>b.actors-a.actors)[0]?.station;
 let result;
 try {
  const p=frame(best);st.s=best;settings.graphicsDetail=85;
  updateSimulatedScenery(p.p.x,p.p.z,performance.now()/1000,best,p.t.x,p.t.z);
  const visibleActors=qa.actors.filter(a=>inView(a.x,a.y+1.4,a.z)).length;
  const churchInView=!!qa.church&&inView(qa.center[0],qa.church.roofMin,qa.center[1]);
  const current=window.vrideSimulatedHuezVisualQa();
  result={station:best,churchStation,detailStation,visibleActors,churchInView,stats:current.stats,anchorM:current.anchorM,church:current.church,people:current.actors.length,
   exactGroundError:Math.max(0,...qa.actors.map(p=>Math.abs(p.y-meshH(p.x,p.z)))),
   minCenterline:Math.min(...qa.actors.map(p=>simulatedRoadIndex.nearest(p.x,p.z,30)?.d??Infinity)),
   footprintGroundError:qa.church?Math.max(...qa.church.ring.map((p,i)=>Math.abs(meshH(...p)-qa.church.grounds[i]))):null};
  if(capture){renderer.render(scene,camera);result.png=renderer.domElement.toDataURL('image/png');}
 }finally{st.s=oldS;settings.graphicsDetail=oldDetail;camera.position.copy(originalCamera);camera.quaternion.copy(originalQ);}
 return result;
};
'''

def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=QuietServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');match=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert match;instrumented=html[:match.end(1)]+PROBE+html[match.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline_only(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline route-engine harness: account integration deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for route_id in a.route or ['sim-huez-classic-rifnel-forward','sim-huez-classic-rifnel-reverse','sim-marmotte-glandon']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);page=ctx.new_page();errors=[];failed=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={route_id}&testTrainer=1',wait_until='domcontentloaded',timeout=120000)
    page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=120000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__huezSceneryBrowserView})');assert boot['probe']=='function' and not boot.get('failure'),{'route':route_id,'boot':boot,'errors':errors,'localFailures':failed}
    result=page.evaluate('window.__huezSceneryBrowserView()'); print(json.dumps({'route':route_id,'first':result}),flush=True)
    assert result and result['people']>0 and result['church'],result
    assert result['exactGroundError']<.001 and result['footprintGroundError']<.001 and result['minCenterline']>=6,result
    assert result['visibleActors']>0 and result['churchStation'] is not None,result
    # Give same-origin local actor assets time to arrive; the real engine
    # controls bounded LOD and may reject steep-ground detailed models.
    for _ in range(12):
     ready=page.evaluate('s=>window.__huezSceneryBrowserView(false,s)',result['detailStation'])['stats']['crowd']
     if ready['highDetailPeople']>0 or ready['richRejected']>0:break
     page.wait_for_timeout(1000)
    detail=page.evaluate('s=>window.__huezSceneryBrowserView(true,s)',result['detailStation']);png=detail.pop('png');(a.out/(route_id+'-detail.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));
    captured=page.evaluate('s=>window.__huezSceneryBrowserView(true,s)',result['station']);png=captured.pop('png');(a.out/(route_id+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));
    church_view=page.evaluate('s=>window.__huezSceneryBrowserView(true,s)',result['churchStation']);png=church_view.pop('png');(a.out/(route_id+'-church.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));assert church_view['churchInView'],church_view
    assert not errors,errors
    print(json.dumps({'route':route_id,'browser':browser.version,'capture':captured,'churchView':church_view,'detailView':detail,'pageErrors':errors}),flush=True)
    page.close();ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
