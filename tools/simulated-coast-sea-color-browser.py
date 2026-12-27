"""Actual coast skyline candidate: one context, identical camera with visual group off/on."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r"""
if(SIM_COAST&&testTrainerEnabled)window.__seaColorBrowser=(station,enabled,time)=>{
 const s=Math.max(2,Math.min(LEN-2,station)),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone(),oldTime=uTime.value;
 try{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;uTime.value=time;updateSimulatedScenery(p.p.x,p.p.z,time,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);const color=window.vrideSimulatedSeaColorQa(enabled),stats=window.vrideSimulatedSeaFloorQa(true);if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const frame=renderer.domElement.toDataURL('image/png'),water=scene.getObjectByName('Virtual coastal sea'),position=water.geometry.attributes.position,roadRay=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0,roadChecks=0;for(let t=s-20;t<=s+20;t+=10){const a=sampleRoadContact(t,0,{});roadChecks++;if(!a){misses++;continue;}roadRay.set(new V3(a.x,a.y+10,a.z),down);roadRay.near=0;roadRay.far=100;const hits=roadRay.intersectObject(road,true);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));}return {station:s,time,enabled,color,stats,waterVertices:position.count,sourceWetCount:simulatedSea.wet.reduce((a,b)=>a+b,0),roadChecks,misses,error,composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,frame};}finally{window.vrideSimulatedSeaColorQa(true);st.s=oldS;uTime.value=oldTime;camera.position.copy(old);camera.quaternion.copy(q);}
};
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',default='sim-coast-hoeken-noordwijk');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 result={}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline coast QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
   result=[]
   for off,time in [(19072,0),(19072,4.7),(19012,0)]:
    for enabled in [False,True]:
     res=page.evaluate('v=>window.__seaColorBrowser(...v)',[off,enabled,time]);assert res,err;png=res.pop('frame');(a.out/(('candidate' if enabled else 'baseline')+'-'+str(off)+'-'+str(time)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result.append(res);print(json.dumps({'frame':res,'errors':err}),flush=True);(a.out/'proof.json').write_text(json.dumps(result,indent=2))
   assert not err,err;ctx.close();browser.close()
  assert all(x['composer'] and x['misses']==0 and x['error']<.1 for x in result),result
  assert all((x['color']>0)==x['enabled'] and x['stats']['activeLift']>0 for x in result),result
  assert all(a['length']==b['length'] and a['ascent']==b['ascent'] and a['sourceWetCount']==b['sourceWetCount'] and a['waterVertices']==b['waterVertices'] for a,b in zip(result[::2],result[1::2])),result
  (a.out/'proof.json').write_text(json.dumps(result,indent=2))
 finally:server.shutdown()
if __name__=='__main__':main()
