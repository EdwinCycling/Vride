"""Offline visual QA for the original scenic loops in the real ride renderer."""
import argparse, base64, functools, http.server, json, pathlib, re, threading, time, sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r"""
window.__scenicSelect=async id=>{
 const {compileWorldCircuit,WORLD_CIRCUITS}=await import('./assets/world-circuits.js');
 const {scenicLandmarkSites,scenicLoopPoint}=await import('./assets/scenic-loop-world.mjs?v=1');
 const {planScenicPlacements}=await import('./assets/scenic-loop-scenery.mjs?v=2');
 const bridge=false;
 const def=WORLD_CIRCUITS.find(c=>c.id===(bridge?'scenicpair-'+id+'-bridge':'scenicloop-'+id));
 const c=compileWorldCircuit(worldRouteGraph,def),nominal=scenicLandmarkSites().find(s=>s.id===id);
 const hero=planScenicPlacements(nominal.spec,meshH,nearRoad).find(p=>p.hero);
 let site=hero??nominal;
 if(id==='azure'){
  const s=nominal.spec,a=Math.PI*.31,p=scenicLoopPoint(s,a),q=scenicLoopPoint(s,a+.001);
  const l=Math.hypot(q[0]-p[0],q[1]-p[1]),m=Math.hypot(s.x-p[0],s.z-p[1]);
  site={x:p[0]+(q[0]-p[0])/l*1020+(s.x-p[0])/m*480,z:p[1]+(q[1]-p[1])/l*1020+(s.z-p[1])/m*480};
 }
 const r=worldRouteRuntimeModule.createWorldRouteRuntime({graph:worldRouteRuntimeGraph,startNodeId:c.start,direction:'forward',itinerary:c.legs});
 let best=Infinity,station=0;
 for(let m=0;m<c.distanceMeters;m+=25){
  const p=r.sampleAt(m),dx=site.x-p.x,dz=site.z-p.z,d=Math.hypot(dx,dz);
  const next=r.sampleAt(m+25),tx=next.x-p.x,tz=next.z-p.z;
  const ahead=(dx*tx+dz*tz)/((d||1)*(Math.hypot(tx,tz)||1));
  const score=id==='azure'?Math.abs(d-1000)+Math.max(0,1-ahead)*6000:
    Math.abs(d-85)+Math.max(0,.96-ahead)*2000;
  if(score<best){best=score;station=m;}
 }
 worldSelectedCircuit=c;worldRouteRuntime=r;r.advance(station,{cadenceRpm:80,elapsedMs:1000});
 st.s=r.getState().progressMeters;st.dist=st.s;st.v=0;setCameraView(0);
 settings.rideTimeMode=id==='neon'?'dark':'noon';applyWeatherMode(id==='neon'?'starry':'golden',true,false);
 updateWorldRoadStreaming(site.x,site.z,true);updateWorldTerrainDetail(site.x,site.z);
 window.__scenicCapture=null;
 return {id,station,hero:!!hero,site:{x:site.x,z:site.z},pose:r.sampleAt(st.s),distance:c.distanceMeters};
};
"""
CAPTURE=r"""
if(window.__scenicCaptureRequested){
 window.__scenicCaptureRequested=false;
 const gl=renderer.getContext();
 window.__scenicCapture={frame:renderer.domElement.toDataURL('image/png'),stats:{
  camera:camera.position.toArray(),triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,
  scenicForeground:scene.getObjectByName('Scenic foreground detail')?.children.filter(o=>o.isInstancedMesh&&o.visible).reduce((n,o)=>n+o.count,0)??0,contextLost:gl.isContextLost(),detail:settings.graphicsDetail,lighting:settings.rideTimeMode,instances:scene.children.filter(o=>o.isInstancedMesh&&o.visible&&o.count>0).length,
  station:st.s,segment:worldRouteRuntime.getState().segmentId
 }};
}
"""
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--out',required=True);ap.add_argument('--route',action='append');args=ap.parse_args()
 out=pathlib.Path(args.out);out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8')
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);'
 assert html.count(needle)==1
 html=html.replace(needle,needle+CAPTURE)
 m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m
 html=html[:m.end(1)]+PROBE+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   ctx=browser.new_context(viewport={'width':1100,'height':720},service_workers='block')
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/') or route.request.method not in ('GET','HEAD'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline QA')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   ctx.route('**/*',offline)
   ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,startWhenPedaling:false,startWhenPedalingConfigured:true,weather:"golden"}));')
   page=ctx.new_page();errors=[]
   page.on('pageerror',lambda e:(errors.append(str(e)),print('Page error',str(e),flush=True)))
   page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text or 'VALIDATE_STATUS' in msg.text) else None)
   print('Opening real ride renderer',flush=True)
   page.goto(f'{base}/ride.html?course=world&route=scenicloop-snowridge&testTrainer=1',wait_until='domcontentloaded',timeout=420000)
   print('Document loaded',flush=True)
   for attempt in range(84):
    page.wait_for_timeout(5000)
    bootState=page.evaluate('({stage:window.__ICSA_BOOT?.stage,ready:!!window.__ICSA_BOOT?.firstFrameAt,failure:window.__ICSA_BOOT?.failure})')
    if attempt%3==0:print('Boot',bootState,flush=True)
    if bootState.get('ready') or bootState.get('failure'):break
   else:raise TimeoutError('First frame not rendered')
   print('First frame rendered',flush=True)
   boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__scenicSelect})')
   assert boot['probe']=='function' and not boot.get('failure'),(boot,errors)
   for rid in args.route or ['snowridge','mirage','redstone','neon','crown','sakura','azure','arches']:
    info=page.evaluate('id=>window.__scenicSelect(id)',rid)
    page.wait_for_timeout(3500)
    page.evaluate('window.__scenicCaptureRequested=true')
    page.wait_for_function('!!window.__scenicCapture',timeout=120000)
    capture=page.evaluate('window.__scenicCapture')
    (out/(rid+'.png')).write_bytes(base64.b64decode(capture['frame'].split(',',1)[1]))
    print(json.dumps({'route':rid,'station':info['station'],'hero':info['hero'],'stats':capture['stats'],'errors':errors}),flush=True)
   assert not errors,errors
   ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()

