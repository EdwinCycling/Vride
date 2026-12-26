"""Offline actual standard-frame Grand-Maison test. Only served HTML is instrumented; no account or trainer writes."""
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
if(window.__lakeCapture&&--window.__lakeCapture.frames===0){
 const {kind}=window.__lakeCapture;window.__lakeCapture=null;const png=renderer.domElement.toDataURL(),r=new THREE.Raycaster(),cast=(p,dir,obj,far)=>{r.set(new V3(...p),new V3(...dir));r.near=.0001;r.far=far;return r.intersectObject(obj,true)[0]?.distance??null;};
 const roadAudit={count:0,missing:0,buried:0,error:0,wet:0};for(let s=Math.max(0,st.s-20);s<=Math.min(LEN-1,st.s+20);s+=5)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){roadAudit.missing++;continue;}const h=cast([q.x,q.y+10,q.z],[0,-1,0],road,20),th=cast([q.x,q.y+10,q.z],[0,-1,0],terrain,20);if(h===null)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(10-h));if(th!==null&&th<9.9)roadAudit.buried++;if(cast([q.x,q.y+10,q.z],[0,-1,0],grandMaisonWater.water,200)!==null)roadAudit.wet++;}
 const waterAudit={count:0,miss:0,groundMiss:0,minGap:Infinity,maxGap:-Infinity,maxError:0,visibleCentroids:0};if(kind==='water')for(let i=0;i<grandMaisonWaterPlan.triangles.length;i+=23){const t=grandMaisonWaterPlan.triangles[i],x=t.reduce((s,p)=>s+p.x,0)/3,z=t.reduce((s,p)=>s+p.z,0)/3,p=[x,grandMaisonWaterPlan.waterY+10,z],a=cast(p,[0,-1,0],grandMaisonWater.water,20),b=cast(p,[0,-1,0],terrain,20);waterAudit.count++;if(a===null)waterAudit.miss++;else waterAudit.maxError=Math.max(waterAudit.maxError,Math.abs(10-a));if(b===null)waterAudit.groundMiss++;if(a!==null&&b!==null){waterAudit.minGap=Math.min(waterAudit.minGap,b-a);waterAudit.maxGap=Math.max(waterAudit.maxGap,b-a);}
 const pos=new V3(x,grandMaisonWaterPlan.waterY,z),delta=pos.clone().sub(camera.position),len=delta.length(),project=pos.clone().project(camera);if(Math.abs(project.x)<1&&Math.abs(project.y)<1&&Math.abs(project.z)<1){const terr=cast(camera.position.toArray(),delta.normalize().toArray(),terrain,len);if(terr===null)waterAudit.visibleCentroids++;}}
 window.__lakeResult={kind,station:st.s,camera:camera.position.toArray(),length:LEN,ascent:real.simulation.ascentMeters,grade:liveGradeAt(st.s/LEN),stats:grandMaisonWaterPlan.stats,roadAudit,waterAudit,png};
}
'''
SEEK='''\nwindow.__lakeSeek=({s,kind})=>{st.s=s;st.v=0;grandMaisonWater.group.visible=kind==='water';window.__lakeResult=null;window.__lakeCapture={frames:4,kind};};'''
STATIONS={'sim-marmotte-glandon':31589.43590506339,'sim-reverse-marmotte-glandon':142413.60658270272,'sim-marmotte-croix':31588.952920950913,'sim-reverse-marmotte-croix':145132.39431400105}
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');p.add_argument('--detail',type=int,default=75);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');assert 'const grandMaisonWater=grandMaisonWaterPlan?' in html, 'Requires actual production mount'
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
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline lake QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or list(STATIONS):
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
    for kind in ['dry-reference','water']:
     page.evaluate('p=>window.__lakeSeek(p)',{'s':STATIONS[rid],'kind':kind});page.wait_for_function('!!window.__lakeResult',timeout=90000);res=page.evaluate('window.__lakeResult');png=res.pop('png');name=rid+'-'+kind;(a.out/(name+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));proof={'id':rid,'proof':res,'errors':err};(a.out/(name+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps(proof),flush=True);assert not err,err
     road=res['roadAudit'];assert not road['missing'] and not road['buried'] and not road['wet'] and road['error']<.10,road
     if kind=='water':
      w=res['waterAudit'];assert w['miss']==0 and w['groundMiss']==0 and w['minGap']>.015 and w['maxGap']<.06 and w['visibleCentroids']>0,w
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
