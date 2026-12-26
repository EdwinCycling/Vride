"""Offline Chrome F/R smoke for the real virtual-route Scheveningen harbour scene.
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
if(SIM_ROUTE&&testTrainerEnabled)window.__harbourBrowserView=(capture=null)=>{
 const qa=window.vrideSimulatedHarbourVisualQa?.();if(!qa)return null;
 const oldS=st.s,originalCamera=camera.position.clone(),originalQ=camera.quaternion.clone();
 const frame=s=>{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);return p;};
 const projected=(x,y,z)=>{const a=new V3(x,y,z).project(camera);return {x:a.x,y:a.y,inside:a.z>=-1&&a.z<=1&&Math.abs(a.x)<.9&&Math.abs(a.y)<.9};};
 const signY=qa.sign?Math.max(...qa.sign.supports.map(q=>q[1]))+2.35:0;
 const buildings=qa.buildings.map(b=>{const x=(b.bounds.minX+b.bounds.maxX)/2,z=(b.bounds.minZ+b.bounds.maxZ)/2;let lo=Infinity,hi=-Infinity;for(let i=1;i<b.positions.length;i+=3){lo=Math.min(lo,b.positions[i]);hi=Math.max(hi,b.positions[i]);}return [x,(lo+hi)/2,z];});
 const choices=[];
 for(let s=Math.max(0,qa.anchorM-180);s<=Math.min(LEN,qa.anchorM+160);s+=3){
  frame(s);const sign=qa.sign?projected(qa.sign.x,signY,qa.sign.z):{inside:false};const distance=qa.sign?Math.hypot(qa.sign.x-camera.position.x,qa.sign.z-camera.position.z):Infinity;
  choices.push({station:s,signVisible:sign.inside&&s<qa.sign.stationM&&distance>=12,signDistance:distance,buildingCount:buildings.filter(v=>projected(...v).inside).length});
 }
 const signView=choices.filter(p=>p.signVisible).sort((a,b)=>Math.abs(a.signDistance-18)-Math.abs(b.signDistance-18)||b.buildingCount-a.buildingCount)[0];
 const buildingView=choices.sort((a,b)=>b.buildingCount-a.buildingCount||Math.abs(a.station-qa.anchorM)-Math.abs(b.station-qa.anchorM))[0];
 let result;
 try {
  const view=capture==='building'?buildingView:signView;if(!view)return {missingSignView:true,anchorM:qa.anchorM,stats:qa.stats};
  const p=frame(view.station);st.s=view.station;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,view.station,p.t.x,p.t.z);
  let minRoad=Infinity,baseError=0,signGroundError=0;
  for(const b of qa.buildings){for(let i=0;i<b.positions.length;i+=3){const q=simulatedRoadIndex.nearest(b.positions[i],b.positions[i+2],100);minRoad=Math.min(minRoad,q?.d??Infinity);}
   for(let i=0;i<b.foundation.length;i+=18)for(const j of [0,3,9])baseError=Math.max(baseError,Math.abs(b.foundation[i+j+1]+.04-meshH(b.foundation[i+j],b.foundation[i+j+2])));}
  for(const [x,y,z] of qa.sign.supports)signGroundError=Math.max(signGroundError,Math.abs(y-meshH(x,z)));
  result={station:view.station,signView,buildingView,stats:qa.stats,anchorM:qa.anchorM,minRoad,baseError,signGroundError,buildingIds:qa.buildings.map(b=>b.id),foundationMax:Math.max(...qa.buildings.map(b=>b.maxFoundationM))};
  if(capture){renderer.render(scene,camera);result.png=renderer.domElement.toDataURL('image/png');}
 }finally{st.s=oldS;camera.position.copy(originalCamera);camera.quaternion.copy(originalQ);}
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
   for route_id in a.route or ['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);page=ctx.new_page();errors=[];failed=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={route_id}&testTrainer=1',wait_until='domcontentloaded',timeout=120000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=120000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__harbourBrowserView})');assert boot['probe']=='function' and not boot.get('failure'),{'route':route_id,'boot':boot,'errors':errors,'localFailures':failed}
    result=page.evaluate('window.__harbourBrowserView()');print(json.dumps({'route':route_id,'first':result}),flush=True)
    assert result and not result.get('missingSignView') and result['stats']['mountedBuildings']>0 and result['stats']['authoredSign'],result
    assert result['baseError']<.001 and result['signGroundError']<.001 and result['minRoad']>=7,result
    assert result['signView']['signVisible'] and result['buildingView']['buildingCount']>0,result
    for view in ['sign','building']:
     capture=page.evaluate('v=>window.__harbourBrowserView(v)',view);png=capture.pop('png');(a.out/(route_id+'-'+view+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
    assert not errors,errors
    print(json.dumps({'route':route_id,'browser':browser.version,'result':result,'pageErrors':errors}),flush=True);page.close();ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
