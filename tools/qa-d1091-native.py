"""Local-only synthetic trainer hardware QA; account/cloud/API routes blocked."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,time,statistics
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
SEEK=r'''
window.__lpSeek=s=>{overrideSimulatedWeatherByUser();applyWeatherMode(window.__lpChristmas?'snow':'golden',true,false);if(window.__lpNormal){stormDepth=0;winterDepth.value=0;}if(!window.icsaActivity)window.beginIcsActivity();window.__lpFixed=s;st.s=s;st.v=0;window.icsaActivity.paused=true;window.__lpFrames=[];window.__lpWarm=12;window.__lpScreenshot=null;};
window.__lpStart=s=>{window.__lpFixed=undefined;window.__lpMotion=[];st.s=st.dist=s;st.v=13;st.target=st.power=200;rideCornerPreview=null;window.icsaActivity.paused=false;};
window.__lpRoundabout=()=>croixRoundaboutOwner?({entry:simulatedRenderStations.stationAtRow(croixRoundaboutOwner.entryRow),repeat:simulatedRenderStations.stationAtRow(croixRoundaboutOwner.repeatRow),exit:simulatedRenderStations.stationAtRow(croixRoundaboutOwner.exitRow)}):null;
window.__lpStop=()=>{window.icsaActivity.paused=true;const a=window.__lpMotion;window.__lpMotion=null;return a;};
window.__lpAudit=()=>{const s=st.s,pose=at(s,mkPose()),ray=new THREE.Raycaster(),roadRays=[],edgeRays=[],terrainRays=[];const walls=scene.getObjectByName('Virtual cut slopes and shoulders'),owner=scene.getObjectByName('Representative D1091 corridor structure prototype');const roofs=owner?.children.filter(o=>o.name==='D1091 tunnel'||o.name==='D1091 portal')??[],roofRays=[];const supports=scene.children.filter(m=>m.name?.includes('Earth and stone road support')&&m.name?.includes('simulated'));
 for(let t=s-10;t<=s+10;t+=5)for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(t,lane,{});if(!p){roadRays.push({missing:true});continue;}ray.set(new V3(p.x,p.y+2,p.z),new V3(0,-1,0));ray.near=0;ray.far=4;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];const fit=placeBicycleOnRoad(p,(x,z,y)=>nativeStandaloneTyreHeight(standaloneRideSurface,p.ratio,t,x,z,y),1,{});roadRays.push({error:h?Math.abs(2-h.distance):null,buried:!!g&&g.distance<1.9,bikeFit:fit.grounded});if(owner){ray.set(new V3(p.x,p.y+.5,p.z),new V3(0,1,0));ray.near=0;ray.far=8;const hs=ray.intersectObjects(roofs,true)[0];roofRays.push({station:t,lane,clearance:hs?hs.distance+.5:null});}}
 for(let t=s-10;t<=s+10;t+=5)for(const side of [-1,1]){const p=sampleRoadContact(t,0,{});if(!p)continue;const x=p.x-p.tz*3.8*side,z=p.z+p.tx*3.8*side,y=p.y;ray.set(new V3(x,y+5,z),new V3(0,-1,0));ray.near=0;ray.far=10;const hits=[...ray.intersectObject(walls,true),...(owner?ray.intersectObject(owner,true):[]),...ray.intersectObjects(supports,true),...ray.intersectObject(terrain,true)];edgeRays.push({error:Math.min(...hits.map(h=>Math.abs(h.point.y-y)),Infinity),x,z});
 for(const d of [20,35]){const xx=p.x-p.tz*d*side,zz=p.z+p.tx*d*side,yy=meshH(xx,zz);ray.set(new V3(xx,yy+15,zz),new V3(0,-1,0));ray.near=0;ray.far=30;const hh=ray.intersectObject(terrain,true);terrainRays.push({error:hh.length?Math.min(...hh.map(h=>Math.abs(h.point.y-yy))):null,duplicate:new Set(hh.map(h=>h.point.y.toFixed(5))).size>1});}}
 const gl=renderer.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info'),read=k=>JSON.parse(document.documentElement.dataset[k]??'null');return {s,xyz:pose.p.toArray(),camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),sourceY:sourceElevationAt(s),grade:gradeAtCourseStation(s),roadRays,edgeRays,terrainRays,roofRays,forest:read('d1091Forest'),weather:{snow:uSnow.value,groundSnow:winterDepth.value,covered:simulatedWeatherShelter(s),skyMask:road.geometry.attributes.aOpenSky?.array[Math.min(road.geometry.attributes.aOpenSky.count-1,2*Math.round(simulatedRenderStations.rowAtStation(s)))],dryMask:road.geometry.attributes.aD1091DryMask?.array[Math.min(road.geometry.attributes.aD1091DryMask.count-1,2*Math.round(simulatedRenderStations.rowAtStation(s)))],snowMask:read('d1091RoadSnowMask')},croixRoundabout:d1091Runtime&&croixRoundaboutOwner?{startSpan:croixRoundaboutOwner.physicalPatch.startSpan,endSpan:croixRoundaboutOwner.physicalPatch.endSpan,skipped:croixRoundaboutOwner.skip.filter(Boolean).length,triangles:croixRoundaboutOwner.physicalPatch.triangles.length}:null,ownerProof:window.vrideD1091Qa?.(),renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown',lost:gl.isContextLost(),composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,model:read('d1091Profile'),terrain:read('d1091TerrainOwner'),structure:read('sellaFilletStructure'),rails:read('simulatedBridgeRails'),retention:read('sellaRetainedGround'),ridge:read('sellaRidgeStats'),side:read('sellaRoadsideStats'),flank:read('sellaEastFlankStats'),nearCut:read('sellaNearCutDatumStats'),png:window.__lpScreenshot};};
'''
CAPTURE=r'''if(window.__lpFrames){if(window.__lpWarm>0)window.__lpWarm--;else if(window.__lpFrames.length<160){window.__lpFrames.push(performance.now());if(window.__lpFrames.length===18)window.__lpScreenshot=renderer.domElement.toDataURL("image/png");}}'''
def prepare():
 html=(ROOT/'ride.html').read_text(encoding='utf-8');freeze='  telemetry.live.speed = st.v * 3.6;\n  updatePacerSimulation(dt, paused);';assert html.count(freeze)==1;html=html.replace(freeze,'  if(Number.isFinite(window.__lpFixed)){st.s=window.__lpFixed;st.v=0;}\n'+freeze,1)
 mark='  const leanPoint=sampleRoadContact';assert html.count(mark)==1;html=html.replace(mark,'  if(window.__lpMotion&&bikeAdvancing){const sr=sampleRoadContact(st.s,0,{});window.__lpMotion.push({t:performance.now(),dt,s:st.s,v:st.v,contact:!!sr,y:sr?.y,grade:gradeAtCourseStation(st.s),cam:camera.position.toArray(),q:camera.quaternion.toArray()});}\n'+mark,1)
 mark='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(mark)==1;html=html.replace(mark,'if(window.__lpNormal){uSnow.value=0;snowMesh.visible=false;winterDepth.value=0;}\n'+mark+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;return html[:m.end(1)]+SEEK+html[m.end(1):]
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);p.add_argument('--variant',choices=['glandon','croix'],required=True);p.add_argument('--mode',choices=['baseline','candidate','both'],default='both');p.add_argument('--detail',type=int,default=100);p.add_argument('--boot-only',action='store_true');p.add_argument('--normal-weather',action='store_true');p.add_argument('--christmas',action='store_true');p.add_argument('--continuation',action='store_true');p.add_argument('--include-roundabout',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 route=('sim-combo-marmotte-'+a.variant+'-huez'+('' if a.direction=='F' else '-return')) if a.continuation else ('sim-' if a.direction=='F' else 'sim-reverse-')+'marmotte-'+a.variant; length=175236.21 if a.variant=='glandon' else 177954.48; offset=0 if a.variant=='glandon' else 2718.05; tunnelA=151142.004+offset;tunnelB=151367.658+offset;bridge=150141.5+offset;plateau=151819.75+offset;poses=[bridge,tunnelA-22,tunnelA+4,(tunnelA+tunnelB)/2,tunnelB-4,tunnelB+22,plateau];edges=[tunnelA,tunnelB];poses=sorted(poses if a.direction=='F' else [length-x for x in poses]);edges=sorted(edges if a.direction=='F' else [length-x for x in edges]);html=prepare();proof={}
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('window.__lpNormal='+str(a.normal_weather).lower()+';window.__lpChristmas='+str(a.christmas).lower());ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({startWhenPedaling:false,graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda m:err.append(m.text) if m.type=='error' and ('Shader Error' in m.text or 'WebGLProgram' in m.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1'+('&qaD1091Corridor=1' if mode=='candidate' else '')+('&theme=christmas' if a.christmas else ''),wait_until='domcontentloaded',timeout=120000)
    try:page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=90000)
    except Exception:print('BOOT FAILURE',mode,err,page.locator('body').inner_text()[:1000],flush=True);raise
    print(mode,'boot complete',round(time.monotonic()-boot,2),err,flush=True);proof[mode]={'poses':{},'motion':{},'errors':err,'route':route,'detail':a.detail}
    if mode=='candidate':
     model=page.evaluate('window.vrideD1091Qa()');assert model and model['tunnel'];t=model['tunnel'];b=model['bridge'];ta,tb=t['start'],t['end'];edges=[ta,tb];poses=sorted([(b['start']+b['end'])/2,ta-22,ta+4,(ta+tb)/2,tb-4,tb+22,tb+452 if a.direction=='F' else ta-452]);proof[mode]['model']=model
    roundabout=page.evaluate('window.__lpRoundabout()') if a.include_roundabout else None
    if roundabout:proof[mode]['roundaboutStations']=roundabout
    extra=[(roundabout['entry']+roundabout['repeat'])/2,(roundabout['repeat']+roundabout['exit'])/2] if roundabout else []
    for i,pose in enumerate((poses+extra) if not a.boot_only else poses[1:2]):
     page.evaluate('s=>window.__lpSeek(s)',pose);page.wait_for_function('window.__lpFrames.length>=20',timeout=60000);q=page.evaluate('window.__lpAudit()');(a.out/f'{a.direction}-{mode}-{pose}.png').write_bytes(base64.b64decode(q.pop('png').split(',',1)[1]));proof[mode]['poses'][str(pose)]=q;print(mode,'pose',pose,'model',bool(q['model']),'road max',max((r.get('error') or 0) for r in q['roadRays']),'buried',sum(bool(r.get('buried')) for r in q['roadRays']),'roof',min([r['clearance'] for r in q['roofRays'] if r['clearance'] is not None],default=None),'terrain max',max([r['error'] for r in q['terrainRays'] if r['error'] is not None],default=None),'renderer',q['renderer'],flush=True)
     assert q['composer']==(a.detail>=55) and not q['lost'] and 'NVIDIA' in q['renderer'] and ((mode=='candidate')==bool(q['model']));assert mode=='baseline' or all(r.get('error') is not None and r['error']<.15 and not r['buried'] and r['bikeFit'] for r in q['roadRays']),q['roadRays'];assert not err,err
     if i==3 and not a.boot_only:
      page.wait_for_function('window.__lpFrames.length>=160',timeout=90000);frames=page.evaluate('window.__lpFrames');d=sorted(b-a for a,b in zip(frames,frames[1:]));proof[mode]['p95ms']=d[int(.95*(len(d)-1))]; print(mode,'p95',proof[mode]['p95ms'],flush=True)
     (a.out/f'{a.direction}-proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
    if not a.boot_only:
     for edge in edges:
      page.evaluate('s=>window.__lpStart(s)',edge-35);page.wait_for_function('m=>window.__lpMotion?.at(-1)?.s>=m',arg=edge+35,timeout=90000);trace=page.evaluate('window.__lpStop()');proof[mode]['motion'][str(edge)]=trace;assert all(r['contact'] for r in trace) and not err;print(mode,'edge motion',edge,len(trace),'speed range',min(r['v'] for r in trace),max(r['v'] for r in trace),flush=True);(a.out/f'{a.direction}-proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
