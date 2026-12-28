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
window.__lpSourceStation=at=>{const a=lowerPordoiDerived?.changed?.slice().sort((x,y)=>x.at-y.at);if(!a?.length)return null;let i=a.findIndex(q=>q.at>=at);if(i<1)i=i<0?a.length-1:1;const l=a[i-1],r=a[i];return l.s+(r.s-l.s)*(at-l.at)/(r.at-l.at);};
window.__lpSeek=s=>{overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);if(!window.icsaActivity)window.beginIcsActivity();window.__lpFixed=s;st.s=s;st.v=0;window.icsaActivity.paused=true;window.__lpFrames=[];window.__lpWarm=12;window.__lpScreenshot=null;};
window.__lpStart=s=>{window.__lpFixed=undefined;window.__lpMotion=[];st.s=st.dist=s;st.v=13;st.target=st.power=200;rideCornerPreview=null;window.icsaActivity.paused=false;};
window.__lpStop=()=>{window.icsaActivity.paused=true;const a=window.__lpMotion;window.__lpMotion=null;return a;};
window.__lpPixelAudit=spots=>{const ray=new THREE.Raycaster(),meshes=[];scene.updateMatrixWorld(true);scene.traverseVisible(o=>{if(o.isMesh&&!o.userData?.isSky)meshes.push(o);});return spots.map(([x,y])=>{ray.setFromCamera(new THREE.Vector2(x/1360*2-1,1-y/900*2),camera);const hit=ray.intersectObjects(meshes,false).filter(h=>h.distance<4000).slice(0,4);return {pixel:[x,y],hits:hit.map(h=>{const o=h.object,p=h.point,m=new THREE.Matrix4().copy(o.matrixWorld);if(o.isInstancedMesh&&h.instanceId!=null){const local=new THREE.Matrix4();o.getMatrixAt(h.instanceId,local);m.multiply(local);}const root=new V3().setFromMatrixPosition(m),ground=meshH(root.x,root.z),delta=ground-baseMeshH(root.x,root.z);const box=o.geometry.boundingBox??(o.geometry.computeBoundingBox(),o.geometry.boundingBox);let minY=Infinity,maxY=-Infinity;for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const v=new V3(x,y,z).applyMatrix4(m);minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y);}return{name:o.name,parent:o.parent?.name,type:o.type,matName:o.material?.name,meshId:o.uuid,instance:h.instanceId??null,hit:p.toArray(),distance:h.distance,material:o.material?.color?.getHexString?.(),root:root.toArray(),ground,baseGround:baseMeshH(root.x,root.z),delta,minY,maxY,rootGap:root.y-ground,meshBottomGap:minY-ground};})};});};
window.__lpAudit=()=>{const s=st.s,pose=at(s,mkPose()),ray=new THREE.Raycaster(),roadRays=[],edgeRays=[],terrainRays=[];const walls=scene.getObjectByName('Virtual cut slopes and shoulders');const supports=scene.children.filter(m=>m.name?.includes('Earth and stone road support')&&m.name?.includes('simulated'));
 for(let t=s-10;t<=s+10;t+=5)for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(t,lane,{});if(!p){roadRays.push({missing:true});continue;}ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}
 for(let t=s-10;t<=s+10;t+=5)for(const side of [-1,1]){const p=sampleRoadContact(t,0,{});if(!p)continue;const x=p.x-p.tz*3.8*side,z=p.z+p.tx*3.8*side,y=p.y;ray.set(new V3(x,y+5,z),new V3(0,-1,0));ray.near=0;ray.far=10;const hits=[...ray.intersectObject(walls,true),...ray.intersectObjects(supports,true),...ray.intersectObject(terrain,true)];edgeRays.push({error:Math.min(...hits.map(h=>Math.abs(h.point.y-y)),Infinity),x,z});
 for(const d of [20,35]){const xx=p.x-p.tz*d*side,zz=p.z+p.tx*d*side,yy=meshH(xx,zz);ray.set(new V3(xx,yy+15,zz),new V3(0,-1,0));ray.near=0;ray.far=30;const hh=ray.intersectObject(terrain,true);terrainRays.push({error:hh.length?Math.min(...hh.map(h=>Math.abs(h.point.y-yy))):null,duplicate:new Set(hh.map(h=>h.point.y.toFixed(5))).size>1});}}
 const gl=renderer.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info'),read=k=>JSON.parse(document.documentElement.dataset[k]??'null');return {s,xyz:pose.p.toArray(),camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),sourceY:sourceElevationAt(s),grade:gradeAtCourseStation(s),roadRays,edgeRays,terrainRays,renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown',lost:gl.isContextLost(),composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,revision:real.simulation.geometryRevision??null,model:read('lowerPordoiModel'),legacyTrim:read('lowerPordoiLegacyShoulderTrim'),sideFill:read('lowerPordoiSideFill'),support:read('lowerPordoiSupport'),climbs:real.climbs?.map(c=>({id:c.id,profileKey:c.profileKey,start:c.startMeters,end:c.summitMeters})),terrain:read('lowerPordoiTerrain'),structure:read('sellaFilletStructure'),sourceStructure:read('lowerPordoiStructures'),rails:read('simulatedBridgeRails'),retention:read('sellaRetainedGround'),ridge:read('sellaRidgeStats'),side:read('sellaRoadsideStats'),flank:read('sellaEastFlankStats'),nearCut:read('sellaNearCutDatumStats'),png:window.__lpScreenshot};};
'''
CAPTURE=r'''if(window.__lpFrames){if(window.__lpWarm>0)window.__lpWarm--;else if(window.__lpFrames.length<600){window.__lpFrames.push(performance.now());if(window.__lpFrames.length===18)window.__lpScreenshot=renderer.domElement.toDataURL("image/png");}}'''
def prepare():
 html=(ROOT/'ride.html').read_text(encoding='utf-8');html=html.replace('const localClimate=routeClimate(ref?.id??COURSE,ref?.ratio??0,pose.p.y,uTime.value,real?.simulation?.region);','const localClimate=window.__lpDry?{snow:0,cover:0}:routeClimate(ref?.id??COURSE,ref?.ratio??0,pose.p.y,uTime.value,real?.simulation?.region);').replace('stormDepth=warmRoute(expeditionId)?0:stepSnowCover(stormDepth,elapsed,wx.snow,wx.rain);','stormDepth=window.__lpDry||warmRoute(expeditionId)?0:stepSnowCover(stormDepth,elapsed,wx.snow,wx.rain);');freeze='  telemetry.live.speed = st.v * 3.6;\n  updatePacerSimulation(dt, paused);';assert html.count(freeze)==1;html=html.replace(freeze,'  if(Number.isFinite(window.__lpFixed)){st.s=window.__lpFixed;st.v=0;}\n'+freeze,1)
 mark='  const leanPoint=sampleRoadContact';assert html.count(mark)==1;html=html.replace(mark,'  if(window.__lpMotion&&bikeAdvancing){const sr=sampleRoadContact(st.s,0,{});window.__lpMotion.push({t:performance.now(),dt,s:st.s,v:st.v,contact:!!sr,y:sr?.y,grade:gradeAtCourseStation(st.s),cam:camera.position.toArray(),q:camera.quaternion.toArray()});}\n'+mark,1)
 mark='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(mark)==1;html=html.replace(mark,mark+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;return html[:m.end(1)]+SEEK+html[m.end(1):]
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);p.add_argument('--route');p.add_argument('--christmas',action='store_true');p.add_argument('--mode',choices=['baseline','candidate','both'],default='both');p.add_argument('--detail',type=int,default=100);p.add_argument('--boot-only',action='store_true');p.add_argument('--diagnostic',action='store_true');p.add_argument('--normal-release',action='store_true');p.add_argument('--dry-diagnose',action='store_true');p.add_argument('--abba',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 route=a.route or ('sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse');poses=[26402,26558,26664,26984,27008] if a.direction=='F' else [24457,24482,24800,24906,25065];edges=[26410,27000] if a.direction=='F' else [24464,25055];html=prepare();proof={}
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
   for cycle,mode in enumerate(['baseline','candidate','candidate','baseline'] if a.abba else (['baseline','candidate'] if a.mode=='both' else [a.mode])):
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({startWhenPedaling:false,graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda m:err.append(m.text) if m.type=='error' and ('Shader Error' in m.text or 'WebGLProgram' in m.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1'+('&qaLowerPordoiModel=on' if mode=='candidate' and not a.normal_release else '')+('&theme=christmas' if a.christmas else ''),wait_until='domcontentloaded',timeout=120000)
    try:page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=90000)
    except Exception:print('BOOT FAILURE',mode,err,page.locator('body').inner_text()[:1000],flush=True);raise
    if a.route:
     if mode!='candidate':raise ValueError('Derivative probe uses candidate only')
     poses=page.evaluate('a=>a.map(s=>window.__lpSourceStation(s))',[26402,26558,26664,26984,27008] if a.direction=='F' else [27008,26984,26664,26558,26402]);edges=page.evaluate('a=>a.map(s=>window.__lpSourceStation(s))',[26410,27000] if a.direction=='F' else [27000,26410]);assert all(isinstance(s,(int,float)) for s in poses+edges)
    print(mode,'boot complete',round(time.monotonic()-boot,2),err,flush=True);key=mode+('-'+str(cycle) if a.abba else '');proof[key]={'poses':{},'motion':{},'errors':err}
    for i,pose in enumerate(([poses[2]] if a.route else ([26664] if a.direction=='F' else [24906])) if a.diagnostic else (poses[1:2] if a.abba or a.boot_only else poses)):
     page.evaluate('s=>window.__lpSeek(s)',pose);page.wait_for_function('window.__lpFrames.length>=20',timeout=60000);q=page.evaluate('window.__lpAudit()');(a.out/f'{a.direction}-{key}-{pose}.png').write_bytes(base64.b64decode(q.pop('png').split(',',1)[1]));proof[key]['poses'][str(pose)]=q;print(mode,'pose',pose,'model',bool(q['model']),'road',q['roadRays'],'edge',q['edgeRays'],'terrain',q['terrainRays'],'renderer',q['renderer'],flush=True)
     assert q['composer']==(a.detail>=55) and not q['lost'] and 'NVIDIA' in q['renderer'] and ((mode=='candidate')==bool(q['model']));assert all(r.get('error') is not None and r['error']<.1 and not r['buried'] for r in q['roadRays']);assert not err,err
     if a.diagnostic:
      spots=[[695,248],[698,248],[691,247],[1286,378]] if a.direction=='F' else [[1067,124],[1197,70],[990,172]];proof[key]['pixelAudit']=page.evaluate('spots=>window.__lpPixelAudit(spots)',spots);print('PIXEL',json.dumps(proof[key]['pixelAudit']),flush=True)
     if (a.abba or i==1) and not a.boot_only and not a.diagnostic:
      page.wait_for_function('window.__lpFrames.length>=600',timeout=90000);frames=page.evaluate('window.__lpFrames');d=sorted(b-a for a,b in zip(frames,frames[1:]));proof[key]['p95ms']=d[int(.95*(len(d)-1))]; print(mode,'p95',proof[key]['p95ms'],flush=True)
     if a.dry_diagnose and pose==(poses[2] if a.route else ([26664] if a.direction=='F' else [24906])[0]):
      spots=[[912,365],[918,364],[907,366],[696,241],[1286,378],[1090,325]] if a.direction=='F' else [[1067,124],[1197,70],[990,172]];page.evaluate('s=>{window.__lpDry=true;window.__lpSeek(s);window.__lpWarm=30;}',pose);page.wait_for_function('window.__lpFrames.length>=20',timeout=60000);dry=page.evaluate('window.__lpAudit()');(a.out/f'{a.direction}-{key}-{pose}-dry.png').write_bytes(base64.b64decode(dry.pop('png').split(',',1)[1]));proof[key]['dryAudit']=dry;proof[key]['dryPixelAudit']=page.evaluate('spots=>window.__lpPixelAudit(spots)',spots);page.evaluate('window.__lpDry=false');assert not err,err
     (a.out/f'{a.direction}-proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
    if not a.boot_only and not a.abba and not a.diagnostic:
     for edge in edges:
      page.evaluate('s=>window.__lpStart(s)',edge-35);page.wait_for_function('m=>window.__lpMotion?.at(-1)?.s>=m',arg=edge+35,timeout=90000);trace=page.evaluate('window.__lpStop()');proof[key]['motion'][str(edge)]=trace;assert all(r['contact'] for r in trace) and not err;print(mode,'edge motion',edge,len(trace),'speed range',min(r['v'] for r in trace),max(r['v'] for r in trace),flush=True);(a.out/f'{a.direction}-proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
