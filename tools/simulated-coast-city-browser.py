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
if(SIM_COAST&&testTrainerEnabled)window.__cityBrowser=(offset,variant)=>{
 const qa=window.vrideSimulatedCityQa?.();if(!qa)return null;const group=scene.getObjectByName('Scheveningen shared source skyline');if(!group)return null;
 const s=Math.max(2,Math.min(LEN-2,qa.anchorM+offset)),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);group.visible=variant==='candidate';let audit=window.__cityAudit;
 if(!audit){let groundChecks=0,groundMissing=0,groundError=0,minClearance=Infinity,roadChecks=0,roadMissing=0,roadError=0;const r=new THREE.Raycaster(),down=new V3(0,-1,0);function cast(x,y,z,mesh){r.set(new V3(x,y,z),down);r.near=0;r.far=100;return r.intersectObject(mesh,true);}
 for(const b of qa.buildings){minClearance=Math.min(minClearance,b.minRoadM);for(let i=0;i<b.supports.length;i+=Math.max(1,Math.floor(b.supports.length/12))){const [x,z,h,top]=b.supports[i];groundChecks++;const hits=cast(x,top+15,z,terrain);if(!hits.length)groundMissing++;else groundError=Math.max(groundError,Math.abs(hits[0].point.y-h));}}
 for(let t=Math.max(0,qa.anchorM-160);t<=Math.min(LEN,qa.anchorM+160);t+=10)for(const lane of [-2.4,0,2.4]){roadChecks++;const a=sampleRoadContact(t,lane,{});if(!a){roadMissing++;continue;}const hits=cast(a.x,a.y+10,a.z,road);if(!hits.length)roadMissing++;else roadError=Math.max(roadError,Math.abs(hits[0].point.y-a.y));}
 audit={groundChecks,groundMissing,groundError,minClearance,roadChecks,roadMissing,roadError};window.__cityAudit=audit;}
 let visible=0;for(const b of qa.buildings){const x=(b.box.x0+b.box.x1)/2,z=(b.box.z0+b.box.z1)/2,y=meshH(x,z)+8;const pt=new V3(x,y,z).project(camera);if(Math.abs(pt.x)<1.02&&Math.abs(pt.y)<1.02&&pt.z>=-1&&pt.z<=1)visible++;}
 renderer.render(scene,camera);return {station:s,offset,visible,stats:qa.stats,audit,length:LEN,ascent:real.simulation.ascentMeters,frame:renderer.domElement.toDataURL('image/png')};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);group.visible=true;}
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
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:75,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
   result={'baseline':[],'candidate':[]};
   # Select natural forward-looking poses where source silhouettes are ahead.
   offsets=[-275,-225,-150] if a.route=='sim-coast-noordwijk-hoeken' else [-175,-150,-125]
   for off in offsets:
    for variant in ['baseline','candidate']:
     res=page.evaluate('v=>window.__cityBrowser(...v)',[off,variant]);assert res,err;png=res.pop('frame');(a.out/(variant+'-'+str(off)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result[variant].append(res);print(json.dumps({'variant':variant,'frame':res,'errors':err}),flush=True)
   assert not err,err;ctx.close();browser.close()
  x=result['candidate'][0];audit=x['audit'];assert x['stats']['mountedBuildings']>=48 and audit['groundChecks']>=500 and audit['groundMissing']==audit['roadMissing']==0 and audit['groundError']<.025 and audit['roadError']<.1 and audit['minClearance']>=24,x
  assert max(r['visible'] for r in result['candidate'])>=8,result
  assert all(a['length']==b['length'] and a['ascent']==b['ascent'] and a['station']==b['station'] for a,b in zip(result['baseline'],result['candidate']))
  (a.out/'proof.json').write_text(json.dumps(result,indent=2))
 finally:server.shutdown()
if __name__=='__main__':main()
