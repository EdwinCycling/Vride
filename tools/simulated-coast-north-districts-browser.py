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
 const qa=window.vrideCoastNorthCityQa?.();if(!qa||!coastNorthGroundVisual)return null;const groups=['Katwijk mapped coastal district','Noordwijk mapped coastal district','Katwijk Vuurbaak public relative shape','Noordwijk Vuurtoren public relative shape'].map(n=>scene.getObjectByName(n)).filter(Boolean);if(groups.length!==4)return null;
 const s=Math.max(2,Math.min(LEN-2,station)),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);const saved=groups.map(g=>g.visible);if(variant==='baseline')for(const g of groups)g.visible=false;coastNorthGroundVisual.setEnabled(variant==='candidate');if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const frame=renderer.domElement.toDataURL('image/png');let audit=window.__cityAudit;
 if(!audit){let groundChecks=0,groundMissing=0,groundError=0,minClearance=Infinity,landmarkGroundChecks=0,landmarkGroundError=0;const r=new THREE.Raycaster(),down=new V3(0,-1,0);function cast(x,y,z,mesh){r.set(new V3(x,y,z),down);r.near=0;r.far=100;return r.intersectObject(mesh,true);}
 for(const district of qa.plans)for(const [j,b] of district.buildings.entries()){minClearance=Math.min(minClearance,b.minRoadM);if(j%7&&!b.landmark)continue;for(let i=0;i<b.supports.length;i+=Math.max(1,Math.floor(b.supports.length/(b.landmark?8:2)))){const [x,z,h,top]=b.supports[i];groundChecks++;const hits=cast(x,top+15,z,terrain);if(!hits.length)groundMissing++;else{const err=Math.abs(hits[0].point.y-h);groundError=Math.max(groundError,err);if(b.landmark){landmarkGroundChecks++;landmarkGroundError=Math.max(landmarkGroundError,err);}}}}
 audit={groundChecks,groundMissing,groundError,minClearance,landmarkGroundChecks,landmarkGroundError};window.__cityAudit=audit;}
 const r=new THREE.Raycaster(),down=new V3(0,-1,0);let roadChecks=0,roadMissing=0,roadError=0,paveRoadHits=0,visible=0,landmarks=[];for(let t=Math.max(0,s-40);t<=Math.min(LEN,s+40);t+=10)for(const lane of [-2.4,0,2.4]){roadChecks++;const a=sampleRoadContact(t,lane,{});if(!a){roadMissing++;continue;}r.set(new V3(a.x,a.y+10,a.z),down);r.near=0;r.far=100;const hits=r.intersectObject(road,true);if(!hits.length)roadMissing++;else roadError=Math.max(roadError,Math.abs(hits[0].point.y-a.y));paveRoadHits+=coastNorthGroundVisual.at(a.x,a.z)!==0?1:0;}
 for(const d of qa.plans)for(const b of d.buildings){const x=(b.box.x0+b.box.x1)/2,z=(b.box.z0+b.box.z1)/2,y=meshH(x,z)+(b.landmark?18:8),pt=new V3(x,y,z).project(camera);if(Math.abs(pt.x)<1.02&&Math.abs(pt.y)<1.02&&pt.z>=-1&&pt.z<=1){visible++;if(b.landmark)landmarks.push(b.landmark);}}
 for(let i=0;i<groups.length;i++)groups[i].visible=saved[i];coastNorthGroundVisual.setEnabled(true);return {station:s,variant,visible,landmarks,stats:qa.stats,audit,roadChecks,roadMissing,roadError,paveRoadHits,groundSource:window.vrideCoastNorthGroundQa(),composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,frame};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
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
   offsets=[63,6605] if a.route=='sim-coast-noordwijk-hoeken' else [35181,41699]
   for off in offsets:
    for variant in ['baseline','candidate']:
     res=page.evaluate('v=>window.__cityBrowser(...v)',[off,variant]);assert res,err;png=res.pop('frame');(a.out/(variant+'-'+str(off)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result[variant].append(res);print(json.dumps({'variant':variant,'frame':res,'errors':err}),flush=True);(a.out/'proof.json').write_text(json.dumps(result,indent=2))
   assert not err,err;ctx.close();browser.close()
  x=result['candidate'][0];audit=x['audit'];assert len(x['stats']['districts'])==2 and all(d['stats']['mountedBuildings']>=500 for d in x['stats']['districts']) and audit['groundChecks']>=250 and audit['landmarkGroundChecks']>=10 and audit['groundMissing']==0 and audit['groundError']<.025 and audit['landmarkGroundError']<.025 and audit['minClearance']>=24,x
  assert all(x['composer'] and x['roadMissing']==0 and x['roadError']<.1 and x['paveRoadHits']==0 for x in result['candidate']),result
  assert max(r['visible'] for r in result['candidate'])>=40,result
  assert all(a['length']==b['length'] and a['ascent']==b['ascent'] and a['station']==b['station'] for a,b in zip(result['baseline'],result['candidate']))
  (a.out/'proof.json').write_text(json.dumps(result,indent=2))
 finally:server.shutdown()
if __name__=='__main__':main()
