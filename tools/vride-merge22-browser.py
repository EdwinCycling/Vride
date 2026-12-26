"""Offline merged .22 actual ride smoke. Only loopback response receives diagnostic controls."""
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
if(window.__merge22Capture&&--window.__merge22Capture.frames===0){
 const {kind}=window.__merge22Capture;window.__merge22Capture=null;const r=new THREE.Raycaster(),roadAudit={count:0,missing:0,buried:0,error:0};
 for(let s=Math.max(0,st.s-20);s<=Math.min(LEN-1,st.s+20);s+=5)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){roadAudit.missing++;continue;}r.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));r.near=.0001;r.far=20;const h=r.intersectObject(road,true)[0]?.distance??null,t=r.intersectObject(terrain,true)[0]?.distance??null;if(h===null)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(h-10));if(t!==null&&t<9.9)roadAudit.buried++;}
 window.__merge22Result={kind,station:st.s,length:LEN,climbs:real.climbs?.map(c=>c.name),credit:$('credit').textContent,creditCount:document.querySelectorAll('#credit').length,creditInSources:$('panelSources').contains($('credit')),sourceAudit:JSON.parse(document.documentElement.dataset.simulatedRouteAudit||'{}'),roof:window.__roofStats??null,shelter:simulatedWeatherShelter(st.s),rain:weatherPrecipitation,weather:$('weatherMode').value,contextLost:renderer.getContext().isContextLost(),camera:camera.position.toArray(),composer:activeGraphicsProfile.composerEnabled,roadAudit,png:renderer.domElement.toDataURL()};
}
'''
SEEK=r'''
window.__merge22Seek=({s,weather,kind})=>{st.s=s;st.v=0;overrideSimulatedWeatherByUser();applyWeatherMode(weather,true,false);window.__merge22Result=null;window.__merge22Capture={frames:6,kind};};
window.__merge22Library=async()=>{const rows=await getLibraryRoutes();const ids=rows.filter(r=>r.originKey==='simulated-route');return {ids:ids.map(r=>r.id),parts:ids.filter(r=>r.parentRouteId).map(r=>({id:r.id,climbs:r.climbs.length})),connections:ids.filter(r=>r.rideOptions?.connectionIds?.length).length,weather:[...$('indoorWeather').options].map(o=>o.value),creditCount:document.querySelectorAll('#credit').length};};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+PROBE);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline merge QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-marmotte-croix','sim-glandon-north-forward-part-2','sim-sellaronda-forward']:
    detail=35 if 'part-2' in rid else 75;ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
    if rid=='sim-marmotte-croix':
     lib=page.evaluate('window.__merge22Library()');assert len(lib['ids'])==71 and len(lib['parts'])==15 and lib['connections']>0 and 'heavySnow' in lib['weather'] and 'storm' in lib['weather'] and lib['creditCount']==1,lib;(a.out/'library.json').write_text(json.dumps(lib,indent=2));print('LIBRARY',len(lib['ids']),len(lib['parts']),lib['connections'],len(lib['weather']),flush=True)
     stations=[('lake',31588.952920950913,'golden'),('open-D1006',79795.52464332565,'rain'),('mapped-Grand-Tunnel',55620,'rain')]
    elif 'part-2' in rid:stations=[('part-climb',750,'cloudRide')]
    else:stations=[('colfosco',1743.5,'lightSnow')]
    for kind,s,w in stations:
     page.evaluate('p=>window.__merge22Seek(p)',{'s':s,'weather':w,'kind':kind});page.wait_for_function('!!window.__merge22Result',timeout=90000);res=page.evaluate('window.__merge22Result');png=res.pop('png');name=rid+'-'+kind;(a.out/(name+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));(a.out/(name+'.json')).write_text(json.dumps({'proof':res,'errors':err},indent=2),encoding='utf-8');print(json.dumps({'name':name,'proof':res,'errors':err}),flush=True);assert not err and not res['contextLost'] and res['creditCount']==1 and res['creditInSources'] and res['composer']==(detail>=55),res
     if kind=='lake':assert res['sourceAudit']['grandMaisonWater']['areaM2']>1000000,res
     if kind=='open-D1006':assert not res['shelter'] and res['rain']>0,res
     if kind=='mapped-Grand-Tunnel':assert res['shelter'] and res['rain']==0,res
     if kind=='colfosco':assert res['sourceAudit']['sellaValley'],res
     assert res['roadAudit']['missing']==res['roadAudit']['buried']==0 and res['roadAudit']['error']<.1,res
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
