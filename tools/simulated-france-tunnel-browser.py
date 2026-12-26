"""Offline actual normal-frame roof test. No production ride file edited or account/trainer writes."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading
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
if(window.__roofCapture&&--window.__roofCapture.frames===0){
 const {kind}=window.__roofCapture;window.__roofCapture=null;const png=renderer.domElement.toDataURL(),cg=scene.getObjectByName('Virtual cut slopes and shoulders'),roofs=cg.children.filter(m=>m.name==='Virtual source-confirmed tunnel cover and sides'||m.material?.color?.getHex()===0x625e55),walls=cg.children.filter(m=>m.name==='Virtual rendered cut wall');const r=new THREE.Raycaster(),cast=(p,dir,obj,far)=>{r.set(new V3(...p),new V3(...dir));r.near=.0001;r.far=far;return (Array.isArray(obj)?r.intersectObjects(obj,false):r.intersectObject(obj,true))[0]?.distance??null;};
 const roadAudit={count:0,missing:0,buried:0,error:0},overhead=[],sides=[];for(let s=Math.max(0,st.s-20);s<=Math.min(LEN-1,st.s+20);s+=5){for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){roadAudit.missing++;continue;}const h=cast([q.x,q.y+10,q.z],[0,-1,0],road,20),th=cast([q.x,q.y+10,q.z],[0,-1,0],terrain,20),wh=cast([q.x,q.y+10,q.z],[0,-1,0],walls,20);if(h===null)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(10-h));if((th!==null&&th<9.9)||(wh!==null&&wh<9.9))roadAudit.buried++;overhead.push({s,lane,d:cast([q.x,q.y+.12,q.z],[0,1,0],roofs,6)});}
 const q=sampleRoadContact(s,0,{});if(!q)continue;for(const height of [.035,2,4.55])for(const side of [-1,1]){const dir=[-q.tz*side,0,q.tx*side];sides.push({s,height,side,d:cast([q.x,q.y+height,q.z],dir,roofs,6)});}}
 window.__roofResult={kind,station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),composer:!!(composer&&activeGraphicsProfile.composerEnabled),contextLost:renderer.getContext().isContextLost(),rails:document.documentElement.dataset.simulatedBridgeRails??null,length:LEN,ascent:real.simulation.ascentMeters,grade:liveGradeAt(st.s/LEN),stats:window.__roofStats,roadAudit,overhead,sides,png};
}
'''
SEEK='''\nwindow.__roofSeek=({s,kind})=>{st.s=s;st.v=0;window.__roofResult=null;window.__roofCapture={frames:4,kind};};'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--baseline',action='store_true');p.add_argument('--route',action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');guard='  const tunnelSourceGuard=roofSource?.planSimulatedFranceTunnelGuard(real.terrainOriginEPSG2154,P)??null;';assert guard in html and 'window.__roofStats=' in html
 # The candidate is the actual integration path, not injected source logic.
 # Optional baseline disables only the source guard in the served copy.
 if a.baseline:html=html.replace(guard,'  const tunnelSourceGuard=null;',1)
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' if 'rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' in html else 'else composer.render();';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+PROBE);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline roof QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-marmotte-croix','sim-reverse-marmotte-croix']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:75}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
    if 'reverse' in rid:stations=[('open-D1006',98158.95535667619),('mapped-Grand-Tunnel',177954.48-55620)]
    else:stations=[('open-D1006',79795.52464332565),('mapped-Grand-Tunnel',55620)]
    for kind,s in stations:
     page.evaluate('p=>window.__roofSeek(p)',{'s':s,'kind':kind});page.wait_for_function('!!window.__roofResult',timeout=90000);res=page.evaluate('window.__roofResult');png=res.pop('png');name=rid+'-'+kind;(a.out/(name+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));proof={'id':rid,'baseline':a.baseline,'proof':res,'errors':err};(a.out/(name+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps(proof),flush=True);assert not err and res['composer'] and not res['contextLost'],err
     road=res['roadAudit'];assert road['missing']==0 and road['buried']==0 and road['error']<.10,road
     if not a.baseline:
      if kind=='open-D1006':assert all(v['d'] is None for v in res['overhead']+res['sides']),res
      else:
       assert all(v['d'] is not None and 4.3<v['d']<5.2 for v in res['overhead']),res
       assert all(v['d'] is not None and 3.55<v['d']<5.0 for v in res['sides']),res
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
