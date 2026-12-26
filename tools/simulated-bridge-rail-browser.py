"""Local, offline actual normal-frame and rail/deck geometry check.
No external account/trainer or activity writes. Captures normal runtime animation; optional baseline serves the earlier ride and sky from Git. Run from a candidate worktree.
"""
import argparse,base64,functools,http.server,json,pathlib,re,subprocess,sys,threading
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
CAPTURE=r'''
function qaActualRailGeometry(){
 const group=scene.getObjectByName('Virtual viaducts'),mesh=group?.children.find(m=>m.isInstancedMesh&&m.material.color.getHex()===0x747c7a),slabs=group?.children.find(m=>m.isInstancedMesh&&m.material.color.getHex()===0x77756b),out={beams:0,posts:0,roadProbes:0,roadIntrusions:0,postSupportProbes:0,unsupportedPosts:0,examples:[]};if(!mesh||!slabs)return out;
 const matrix=new THREE.Matrix4(),center=new V3(),scale=new V3(),r=new THREE.Raycaster(),down=new V3(0,-1,0);
 const roadHits=(p,lo,hi)=>{r.set(new V3(p.x,hi+1,p.z),down);r.near=0;r.far=hi-lo+2;return r.intersectObject(road,true).filter(h=>h.point.y>=lo&&h.point.y<=hi);};
 for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);center.setFromMatrixPosition(matrix);if(Math.hypot(center.x-camera.position.x,center.z-camera.position.z)>120)continue;scale.setFromMatrixScale(matrix);const beam=scale.z>.15;beam?out.beams++:out.posts++;
  const steps=beam?Math.max(1,Math.ceil(scale.z/.25)):1;for(let j=0;j<=steps;j++)for(const x of [-.5,0,.5])for(const y of [-.5,.5]){const p=new V3(x,y,j/steps-.5).applyMatrix4(matrix);const lo=beam?p.y-1.16:center.y-scale.y/2-.08,hi=beam?p.y+.20:center.y+scale.y/2+.08;out.roadProbes++;const hits=roadHits(p,lo,hi);if(hits.length){out.roadIntrusions++;if(out.examples.length<8)out.examples.push({type:'road',i,p:p.toArray(),hit:hits[0].point.toArray()});}}
  if(!beam){const p=new V3(0,-.5,0).applyMatrix4(matrix);r.set(new V3(p.x,p.y+.5,p.z),down);r.near=0;r.far=1.0;const hit=r.intersectObject(slabs,true)[0];out.postSupportProbes++;if(!hit||hit.point.y<p.y-.025||hit.point.y>p.y+.16){out.unsupportedPosts++;if(out.examples.length<8)out.examples.push({type:'support',i,p:p.toArray(),hit:hit?.point.toArray()??null});}}
 }
 return out;
}
if(window.__qaAtmosCapture&&--window.__qaAtmosCapture.frames<=0){
 const fog=scene.fog.color.toArray();window.__qaAtmosResult={station:st.s,camera:camera.position.toArray(),rawFog:fog,rain:rainU.uRain.value,exposure:renderer.toneMappingExposure,composer:!!(activeGraphicsProfile.composerEnabled&&composer),franceDirectEligible:!!(SIM_ROUTE&&real?.terrainOriginEPSG2154&&!activeGraphicsProfile.composerEnabled),length:LEN,ascent:real?.simulation?.ascentMeters,contextLost:renderer.getContext().isContextLost(),quaternion:camera.quaternion.toArray(),snow:terrainSnowlineAt(camera.position.y-1.52),rails:document.documentElement.dataset.simulatedBridgeRails??null,geometry:window.__qaRailGeometry?qaActualRailGeometry():null,png:renderer.domElement.toDataURL('image/png')};if(window.__qaAtmosCapture.motion){window.__qaAtmosCapture.motionResults.push(window.__qaAtmosResult);window.__qaAtmosResult=null;if(window.__qaAtmosCapture.motionResults.length===6){window.__qaAtmosMotionResult=window.__qaAtmosCapture.motionResults;window.__qaAtmosCapture=null;}else st.s+=.2;}else window.__qaAtmosCapture=null;
}
'''
PROBE=r'''
window.__qaAtmosRequest=({mode,reverse,station=0,motion=false,auditGeometry=false})=>{window.__qaRailGeometry=auditGeometry;st.s=station;st.v=0;overrideSimulatedWeatherByUser();applyWeatherMode(mode,true,false);setCameraView(reverse?1:0);window.__qaAtmosResult=null;window.__qaAtmosMotionResult=null;window.__qaAtmosCapture={frames:5,motion,motionResults:[]};};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--detail',type=int,action='append');p.add_argument('--route',action='append');p.add_argument('--baseline-commit');p.add_argument('--mode',action='append',choices=['golden','rain']);p.add_argument('--station',type=float,default=0);p.add_argument('--rail-baseline',action='store_true');p.add_argument('--sequence',action='store_true');p.add_argument('--paired-glandon',action='store_true');p.add_argument('--audit-geometry',action='store_true');p.add_argument('--motion',action='store_true');p.add_argument('--rear',action='store_true');p.add_argument('--width',type=int,default=1360);p.add_argument('--height',type=int,default=900);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=subprocess.check_output(['git','show',a.baseline_commit+':ride.html'],cwd=ROOT).decode('utf-8') if a.baseline_commit else (ROOT/'ride.html').read_text(encoding='utf-8')
 # Capture inside the real final animation path only, do not replace the renderer.
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' if 'rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' in html else 'else composer.render();';assert html.count(needle)==1;html=html.replace(needle,needle+CAPTURE,1)
 m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+PROBE+html[m.end(1):]
 baseline_rails=subprocess.check_output(['git','show','63c5b90:assets/simulated-road-structures.mjs'],cwd=ROOT) if a.rail_baseline else None
 baseline_sky=subprocess.check_output(['git','show',a.baseline_commit+':assets/landscape-sky.js'],cwd=ROOT) if a.baseline_commit else None
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline graphics QA.')
    if path=='/assets/simulated-road-structures.mjs' and baseline_rails is not None:return route.fulfill(status=200,content_type='text/javascript; charset=utf-8',body=baseline_rails)
    if path=='/assets/landscape-sky.js' and baseline_sky is not None:return route.fulfill(status=200,content_type='text/javascript; charset=utf-8',body=baseline_sky)
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for detail in a.detail or [35,75]:
    for rid in a.route or ['sim-summit-connector-reverse']:
     ctx=browser.new_context(viewport={'width':a.width,'height':a.height},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
     modes=[(mode,False) for mode in a.mode or ['golden','rain']]+([('golden',True)] if a.rear else [])
     chosen=(13370 if rid.endswith('-reverse') else 6564) if a.paired_glandon else a.station
     for station in ([chosen-8,chosen,chosen+8] if a.sequence else [chosen]):
      for mode,reverse in modes:
       page.evaluate('p=>window.__qaAtmosRequest(p)',{'mode':mode,'reverse':reverse,'station':station,'motion':a.motion,'auditGeometry':a.audit_geometry});page.wait_for_function('!!window.__qaAtmosMotionResult' if a.motion else '!!window.__qaAtmosResult',timeout=120000);results=page.evaluate('window.__qaAtmosMotionResult' if a.motion else '[window.__qaAtmosResult]');assert not err,err
       for i,res in enumerate(results):
        png=res.pop('png');name=f'{rid}-{detail}-{mode}-{int(reverse)}-{station}'+(f'-frame{i}' if a.motion else '');(a.out/(name+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));(a.out/(name+'.json')).write_text(json.dumps(res,indent=2));print(json.dumps({'name':name,'proof':res,'errors':err}),flush=True);assert res['composer']==(detail>=55) and res['rain']==(1 if mode=='rain' else 0) and not res['contextLost'],res
        if a.audit_geometry:assert res['geometry']['roadProbes']>0 and res['geometry']['roadIntrusions']==0 and res['geometry']['unsupportedPosts']==0,res['geometry']
     ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
