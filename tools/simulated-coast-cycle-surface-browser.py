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
PROBE=r'''
if(SIM_COAST&&testTrainerEnabled)window.__cityBrowser=(station,variant)=>{
 const qa=window.vrideCoastCycleSurfaceQa?.();if(!qa)return null;const s=Math.max(2,Math.min(LEN-2,station)),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);coastCycleEnabled.value=variant==='candidate'?1:0;if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const frame=renderer.domElement.toDataURL('image/png'),ray=new THREE.Raycaster(),down=new V3(0,-1,0);let misses=0,error=0,center=0,checks=0;const types=[];for(let t=Math.max(1,s-12);t<=Math.min(LEN-1,s+30);t+=3){const pose=at(t,mkPose()),v=coastCycleSource.at(pose.p.x,pose.p.z);types.push({station:t,type:v?.type??0,width:v?.width??0,weight:v?.weight??0});for(const lane of [-2.4,0,2.4]){checks++;const a=sampleRoadContact(t,lane,{});if(!a){misses++;continue;}if(lane===0)center=Math.max(center,Math.hypot(pose.p.x-a.x,pose.p.z-a.z));ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=100;const hits=ray.intersectObject(road,true);if(!hits.length)misses++;else error=Math.max(error,Math.abs(hits[0].point.y-a.y));}}
 return {station:s,variant,stats:qa.stats,types,road:{checks,misses,error,center},composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,frame};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);coastCycleEnabled.value=1;}
};
'''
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
   result={'baseline':[],'candidate':[]};
   # Select natural forward-looking poses where source silhouettes are ahead.
   offsets=[32700,22000,21504] if a.route=='sim-coast-noordwijk-hoeken' else [9156,19500,19012]
   for off in offsets:
    for variant in ['baseline','candidate']:
     res=page.evaluate('v=>window.__cityBrowser(...v)',[off,variant]);assert res,err;png=res.pop('frame');(a.out/(variant+'-'+str(off)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result[variant].append(res);print(json.dumps({'variant':variant,'frame':res,'errors':err}),flush=True);(a.out/'proof.json').write_text(json.dumps(result,indent=2))
   assert not err,err;ctx.close();browser.close()
  x=result['candidate'][0];assert x['stats']['coveredM']>27000 and x['stats']['physicalWidth']==7 and not x['stats']['physicalRoadChanged'],x
  assert all(x['composer'] and x['road']['misses']==0 and x['road']['error']<.1 and x['road']['center']<.01 for x in result['candidate']),result
  assert any(t['type']==1 and t['weight']>.8 for t in result['candidate'][0]['types']),result
  assert any(t['type']==2 and t['weight']>.8 for t in result['candidate'][1]['types']),result
  assert any(t['type']==0 or t['weight']<.2 for t in result['candidate'][2]['types']) and any(t['weight']>.8 for t in result['candidate'][2]['types']),result
  assert all(a['length']==b['length'] and a['ascent']==b['ascent'] and a['station']==b['station'] for a,b in zip(result['baseline'],result['candidate']))
  (a.out/'proof.json').write_text(json.dumps(result,indent=2))
 finally:server.shutdown()
if __name__=='__main__':main()
