"""Offline Chrome F/R smoke for the real virtual-route Sass Pordoi scene.
The local server instruments a served copy of ride.html only, no account, physical
trainer, external sites, history or production writes. Images are local QA captures.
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
if(SIM_ROUTE&&testTrainerEnabled)window.__pordoiBrowserView=(capture=null)=>{
 const qa=window.vrideSimulatedPordoiVisualQa?.();if(!qa)return null;
 const oldS=st.s,originalCamera=camera.position.clone(),originalQ=camera.quaternion.clone();
 const frame=s=>{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);return p;};
 const [x,z]=qa.center,y=meshH(x,z)+6;let views=[],signViews=[];
 for(let s=Math.max(0,qa.anchorM-450);s<=Math.min(LEN,qa.anchorM+450);s+=2){frame(s);const v=new V3(x,y,z).project(camera),d=Math.hypot(x-camera.position.x,z-camera.position.z);if(v.z>=-1&&v.z<=1&&Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02&&d>20&&d<400)views.push({station:s,d,x:v.x,y:v.y,score:Math.abs(v.x)*40+Math.abs(d-65)});if(qa.sign&&s<qa.sign.stationM){const signY=Math.max(...qa.sign.supports.map(q=>q[1]))+2.35,v=new V3(qa.sign.x,signY,qa.sign.z).project(camera),d=Math.hypot(qa.sign.x-camera.position.x,qa.sign.z-camera.position.z);if(v.z>=-1&&v.z<=1&&Math.abs(v.x)<.9&&Math.abs(v.y)<.9&&d>12&&d<70)signViews.push({station:s,d,x:v.x,y:v.y,score:Math.abs(d-18)});}}
 try{const buildingView=views.sort((a,b)=>a.score-b.score)[0],signView=signViews.sort((a,b)=>a.score-b.score)[0],view=capture==="sign"?signView:buildingView;if(!view)return {noView:true,anchor:qa.anchorM,stats:qa.stats};const p=frame(view.station);st.s=view.station;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,view.station,p.t.x,p.t.z);
 const rocks=qa.rocks.map(q=>({groundError:Math.abs(q.y-meshH(q.x,q.z)),buried:q.y-q.baseY,minRoad:q.minClearance}));const signGroundError=qa.sign?Math.max(...qa.sign.supports.map(([x,y,z])=>Math.abs(y-meshH(x,z)))):Infinity;const result={view,signView,signGroundError,stats:qa.stats,anchorM:qa.anchorM,stationShiftM:qa.stationShiftM,stationMinRoofGroundM:qa.stationMinRoofGroundM,stationMinRoadM:qa.stationMinRoadM,stationMaxHeightM:qa.stationMaxHeightM,rockGroundError:Math.max(...rocks.map(r=>r.groundError)),rockMinRoad:Math.min(...rocks.map(r=>r.minRoad)),rockMaxBuried:Math.max(...rocks.map(r=>r.buried))};if(capture){renderer.render(scene,camera);result.png=renderer.domElement.toDataURL('image/png');}return result;
 }finally{st.s=oldS;camera.position.copy(originalCamera);camera.quaternion.copy(originalQ);}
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
   for route_id in a.route or ['sim-sellaronda-forward','sim-sellaronda-reverse']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);page=ctx.new_page();errors=[];failed=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={route_id}&testTrainer=1',wait_until='domcontentloaded',timeout=120000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=120000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__pordoiBrowserView})');assert boot['probe']=='function' and not boot.get('failure'),{'route':route_id,'boot':boot,'errors':errors,'localFailures':failed}
    result=page.evaluate('window.__pordoiBrowserView()');print(json.dumps({'route':route_id,'first':result}),flush=True)
    assert result and not result.get('noView') and result['stats']['mountedStation'] and result['stats']['mountedRocks']>10 and result['stats']['authoredSign'] and result['signView'] and result['signGroundError']<.001,result
    assert result['stationMinRoofGroundM']>=2.59 and result['stationMinRoadM']>=6.5 and result['rockGroundError']<.001 and result['rockMinRoad']>5,result
    for view in ['pordoi','sign']:
     capture=page.evaluate('v=>window.__pordoiBrowserView(v)',view);png=capture.pop('png');(a.out/(route_id+'-'+view+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
    assert not errors,errors
    print(json.dumps({'route':route_id,'browser':browser.version,'result':result,'pageErrors':errors}),flush=True);page.close();ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
