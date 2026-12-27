"""Native source village exact footprint architecture A/B, original source scenery and terrain preserved."""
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
window.__qaVillageScene=()=>{const v=window.vrideSellaVillageExpansionQa?.(),old=window.vrideSimulatedSellaValleyQa?.(),woods=window.vrideSimulatedSellaWoodlandQa?.(),read=k=>JSON.parse(document.documentElement.dataset[k]??'null');const rays=[],ray=new THREE.Raycaster();for(const b of v?.buildings??[]){const f=b.foundation;for(const k of [0,Math.floor((f.length/18)/2)*18]){const x=f[k],y=f[k+1],z=f[k+2];ray.set(new V3(x,y+8,z),new V3(0,-1,0));ray.near=0;ray.far=16;const h=ray.intersectObject(terrain,true)[0];rays.push({id:b.id,error:h?Math.abs(h.point.y-y-.05):null,foundation:b.maxFoundationM,cap:b.foundationCapM,minRoad:b.minRoad});}}return {length:LEN,ascent:real.simulation.ascentMeters,composer:activeGraphicsProfile.composerEnabled,fillets:read('sellaFillets'),structure:read('sellaFilletStructure'),retention:read('sellaRetainedGround'),ridge:read('sellaRidgeStats'),side:read('sellaRoadsideStats'),roof:window.__roofStats??null,oldSource:old?{stats:old.stats,buildings:old.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]),plants:old.plants.map(p=>[p.id,p.x,p.y,p.z,p.h]),forest:old.forestPilot.map(p=>[p.x,p.y,p.z,p.h,p.rotation])}:null,woodland:woods?woods.roots.map(p=>[p.x,p.z,p.h,p.type,p.rotation,p.y]):null,village:v?{stats:v.stats,buildings:v.buildings.map(b=>[b.id,b.sourceId,b.center,b.bounds,b.maxFoundationM,b.sourceZone,b.use,b.roofType])}:null,rays};};
window.__qaVillageStart=({s,count})=>{overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaVillageResult=null;window.__qaVillageCapture={s,count,warm:3,frames:[]};};
'''
CAPTURE=r'''
if(window.__qaVillageCapture){const q=window.__qaVillageCapture;st.v=0;if(q.warm>0)q.warm--;else{const ray=new THREE.Raycaster(),roadRays=[];for(let s=st.s-5;s<=st.s+5;s+=2.5)for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(s,lane,{});if(!p)throw Error('missing road');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}const v=window.vrideSellaVillageExpansionQa?.(),visible=(v?.buildings??[]).filter(b=>{const x=b.center[0],z=b.center[1],y=meshH(x,z)+b.visualHeightM*.5,t=new V3(x,y,z).project(camera);return t.z>-1&&t.z<1&&Math.abs(t.x)<1&&Math.abs(t.y)<1&&Math.hypot(x-camera.position.x,z-camera.position.z)<900;});q.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),grade:gradeAtCourseStation(st.s),elevation:sourceElevationAt(st.s),composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),roadRays,visibleProjected:visible.length,nearProjected:visible.filter(b=>Math.hypot(b.center[0]-camera.position.x,b.center[1]-camera.position.z)<250).length,png:renderer.domElement.toDataURL('image/png')});if(q.frames.length>=q.count){window.__qaVillageResult=q.frames;window.__qaVillageCapture=null;}else{st.s=q.s+q.frames.length*2.5;st.v=0;}}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);p.add_argument('--pose',type=float);p.add_argument('--detail',type=int,default=85);p.add_argument('--mode',choices=['baseline','candidate','both'],default='both');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True);pose=a.pose if a.pose is not None else (51000 if a.direction=='F' else 50850);route='sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse'
 def prepare(mode):
  html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='const sellaVillageExpansionModule=SIM_ROUTE&&';assert html.count(needle)==1
  if mode=='baseline':html=html.replace(needle,'const sellaVillageExpansionModule=false&&SIM_ROUTE&&',1)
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
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source village QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
    html=prepare(mode);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print(mode,'boot',round(time.monotonic()-boot,2),flush=True);scene=page.evaluate('window.__qaVillageScene()');proof[mode]={'scene':scene,'errors':err};print(mode,'scene',scene['village']['stats'] if scene['village'] else None,flush=True);assert scene['composer'] and scene['oldSource'] and scene['woodland']
    if mode=='candidate':assert scene['village']['stats']['mountedBuildings']>95 and len(scene['rays'])==2*scene['village']['stats']['mountedBuildings'] and all(r['error'] is not None and r['error']<.01 and r['foundation']<=r['cap'] and r['minRoad']>=35 for r in scene['rays']),scene
    else:assert scene['village'] is None
    page.evaluate('p=>window.__qaVillageStart(p)',{'s':pose,'count':2 if mode=='candidate' else 1});page.wait_for_function('!!window.__qaVillageResult',timeout=240000);frames=page.evaluate('window.__qaVillageResult');proof[mode]['frames']=frames
    for i,f in enumerate(frames):
     (a.out/(a.direction+'-'+str(int(pose))+'-'+mode+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert not f['contextLost'] and f['composer'] and f['station']==pose+i*2.5 and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in f['roadRays']),f
     if mode=='candidate':assert f['visibleProjected']>8,f
    print(mode,pose,json.dumps(frames),flush=True);(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof},indent=2),encoding='utf-8');assert not err,err;ctx.close()
   if 'baseline' in proof and 'candidate' in proof:
    old,new=proof['baseline']['scene'],proof['candidate']['scene'];assert all(old[k]==new[k] for k in ['length','ascent','fillets','structure','retention','ridge','side','roof','oldSource','woodland']);x=proof['baseline']['frames'][0];y=proof['candidate']['frames'][0];assert x['grade']==y['grade'] and x['elevation']==y['elevation'] and all(abs(a-b)<.03 for a,b in zip(x['camera'],y['camera']))
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
