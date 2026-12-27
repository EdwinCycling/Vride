"""Native Sella engineered cut material/rim A/B: same road/profile/scenery, actual cut grass/root contact."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,time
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
window.__qaCutScene=()=>{const read=k=>JSON.parse(document.documentElement.dataset[k]??'null'),old=window.vrideSimulatedSellaValleyQa?.(),woods=window.vrideSimulatedSellaWoodlandQa?.(),village=window.vrideSellaVillageExpansionQa?.(),q=scene.getObjectByName('Virtual cut slopes and shoulders'),wall=q.children.filter(m=>m.name==='Virtual rendered cut wall'||m.name==='Virtual derived downhill shoulder fill'),grass=q.children.filter(m=>m.name==='Virtual rooted grass'),ray=new THREE.Raycaster(),M=new THREE.Matrix4(),v=new V3(),rootRays=[];for(const m of grass){for(const i of [0,Math.floor(m.count/2)]){m.getMatrixAt(i,M);v.setFromMatrixPosition(M).applyMatrix4(m.matrixWorld);ray.set(new V3(v.x,v.y+2,v.z),new V3(0,-1,0));ray.near=0;ray.far=4;const h=ray.intersectObjects(wall,false).find(a=>Math.abs(a.point.y-v.y-.035)<.01);rootRays.push({error:h?Math.abs(h.point.y-v.y-.035):null});}}return {length:LEN,ascent:real.simulation.ascentMeters,composer:activeGraphicsProfile.composerEnabled,fillets:read('sellaFillets'),structure:read('sellaFilletStructure'),retention:read('sellaRetainedGround'),ridge:read('sellaRidgeStats'),side:read('sellaRoadsideStats'),roof:window.__roofStats??null,oldSource:old?{stats:old.stats,buildings:old.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]),plants:old.plants.map(p=>[p.id,p.x,p.y,p.z,p.h]),forest:old.forestPilot.map(p=>[p.x,p.y,p.z,p.h,p.rotation])}:null,woodland:woods?woods.roots.map(p=>[p.x,p.z,p.h,p.type,p.rotation,p.y]):null,village:village?village.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]):null,cutMaterial:window.vrideSellaCutSurfaceQa?.()??null,wallTriangles:wall.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0),grassRootCount:grass.reduce((n,m)=>n+m.count,0),rootRays};};
window.__qaCutStart=({s,count,material})=>{if(Number.isFinite(material))window.vrideSellaCutSurfaceQa?.(material);overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaCutResult=null;window.__qaCutCapture={s,count,warm:3,frames:[]};};
'''
CAPTURE=r'''
if(window.__qaCutCapture){const q=window.__qaCutCapture;st.v=0;if(q.warm>0)q.warm--;else{const ray=new THREE.Raycaster(),roadRays=[];for(let s=st.s-5;s<=st.s+5;s+=2.5)for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(s,lane,{});if(!p)throw Error('missing road');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}q.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),grade:gradeAtCourseStation(st.s),elevation:sourceElevationAt(st.s),composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),roadRays,cut:window.vrideSellaCutSurfaceQa?.()??null,png:renderer.domElement.toDataURL('image/png')});if(q.frames.length>=q.count){window.__qaCutResult=q.frames;window.__qaCutCapture=null;}else{st.s=q.s+q.frames.length*2.5;st.v=0;}}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],default='F');p.add_argument('--poses',type=float,nargs='+',default=[10200,10350]);p.add_argument('--detail',type=int,default=85);p.add_argument('--mode',choices=['baseline','candidate','both'],default='both');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True);route='sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse'
 def prepare(mode):
  html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='const sellaCutScoped=SIM_ROUTE&&';assert html.count(needle)==1
  if mode=='baseline':html=html.replace(needle,'const sellaCutScoped=false&&SIM_ROUTE&&',1)
  needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;return html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';html='';proof={}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source cut QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
    html=prepare(mode);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print(mode,'boot',round(time.monotonic()-boot,2),flush=True);scene=page.evaluate('window.__qaCutScene()');proof[mode]={'scene':scene,'poses':{},'errors':err};print(mode,'cut stats',scene['cutMaterial'],'wall triangles',scene['wallTriangles'],'grass rays',len(scene['rootRays']),flush=True);assert scene['composer'] and scene['oldSource'] and scene['woodland']
    if mode=='candidate':assert scene['cutMaterial']['active']>1000 and scene['cutMaterial']['protected']>1000 and len(scene['rootRays'])>10 and all(r['error'] is not None and r['error']<.01 for r in scene['rootRays']),scene
    else:assert scene['cutMaterial'] is None
    for pose in a.poses:
     page.evaluate('p=>window.__qaCutStart(p)',{'s':pose,'count':2 if mode=='candidate' else 1,'material':1});page.wait_for_function('!!window.__qaCutResult',timeout=240000);frames=page.evaluate('window.__qaCutResult');proof[mode]['poses'][str(pose)]=frames
     for i,f in enumerate(frames):
      (a.out/(a.direction+'-'+str(int(pose))+'-'+mode+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert not f['contextLost'] and f['composer'] and f['station']==pose+i*2.5 and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in f['roadRays']),f
     print(mode,pose,json.dumps(frames),flush=True);(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof},indent=2),encoding='utf-8');assert not err,err
    ctx.close()
   if 'baseline' in proof and 'candidate' in proof:
    old,new=proof['baseline']['scene'],proof['candidate']['scene'];assert all(old[k]==new[k] for k in ['length','ascent','fillets','structure','retention','ridge','side','roof','oldSource','woodland','village']);assert new['wallTriangles']>old['wallTriangles']
    for pose in a.poses:
     x=proof['baseline']['poses'][str(pose)][0];y=proof['candidate']['poses'][str(pose)][0];assert x['grade']==y['grade'] and x['elevation']==y['elevation'] and all(abs(a-b)<.03 for a,b in zip(x['camera'],y['camera']))
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
