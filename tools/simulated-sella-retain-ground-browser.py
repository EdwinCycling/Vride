"""Offline actual standard-frame full Sella original virtual ground retention A/B.
Baseline/candidate are separate local contexts so original scenery is grounded on original terrain.
No external account/trainer/history writes. Production ride file unmodified.
Use with an isolated runtime checkout containing the retention candidate (.37 base).
"""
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
PROBE=r'''
if(window.__sellaTerrainCapture&&--window.__sellaTerrainCapture.frames===0){
 const qa=window.__sellaTerrainCapture;window.__sellaTerrainCapture=null;const png=renderer.domElement.toDataURL(),ray=new THREE.Raycaster(),cast=(p,obj,far=20)=>{ray.set(new V3(...p),new V3(0,-1,0));ray.near=.0001;ray.far=far;return(Array.isArray(obj)?ray.intersectObjects(obj,true):ray.intersectObject(obj,true))[0]??null;};
 const roadAudit={count:0,missing:0,buried:0,error:0};for(let s=Math.max(0,st.s-20);s<=Math.min(LEN-1,st.s+20);s+=5)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){roadAudit.missing++;continue;}const h=cast([q.x,q.y+10,q.z],road),t=cast([q.x,q.y+10,q.z],terrain);if(!h)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(10-h.distance));if(t&&t.distance<9.9)roadAudit.buried++;}
 const targetGround=qa.extension?[[-1522.699147551,-2758.276472239],[-1527.164870013,-2755.181175124],[-1525.342347105,-2761.851767502],[-1528.036720935,-2766.057713466]]:[[-1885.200997,-2425.247568],[-1873.080653,-2435.847018],[-1863.622869,-2444.991363],[-1849.325713,-2458.625152],[-1839.866391,-2466.838879],[-1834.700113,-2473.878230]];
 const groundAudit=targetGround.map(([x,z])=>{const y=meshH(x,z),h=cast([x,y+1,z],terrain,2);return {x,z,y,hit:h?.point.y??null,error:h?Math.abs(h.point.y-y):null};});
 const sourceQa=window.vrideSimulatedSellaValleyQa?.(),sourceScenery=sourceQa?{buildings:sourceQa.buildings.map(b=>({id:b.id,bounds:b.bounds,groundRangeM:b.groundRangeM,maxFoundationM:b.maxFoundationM})),plants:sourceQa.plants.map(p=>[p.id,p.x,p.y,p.z]),forest:sourceQa.forestPilot.map(p=>[p.x,p.y,p.z]),stats:sourceQa.stats}:null;
 const pixelAudit=[];if(SIM_ROUTE_ID==='sim-sellaronda-forward'&&Math.abs(st.s-(qa.extension?10820:11260))<.1){for(const [x,y] of (qa.extension?[[300,346],[320,355],[329,375],[360,398]]:[[372,304],[380,311],[390,317],[407,328],[417,336],[434,344]])){ray.setFromCamera(new THREE.Vector2((x+.5)/1240*2-1,1-(y+.5)/820*2),camera);ray.near=.0001;ray.far=9000;const hit=ray.intersectObject(terrain,true)[0];pixelAudit.push({x,y,hit:hit?.point.toArray()??null});}}
 window.__sellaTerrainResult={sourceScenery,weather:settings.weather,station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),length:LEN,ascent:real.simulation.ascentMeters,grade:liveGradeAt(st.s/LEN),stats:sellaRetention?.stats??null,composer:activeGraphicsProfile.composerEnabled,bloom:bloom?.enabled??null,contextLost:renderer.getContext().isContextLost(),roadAudit,groundAudit,pixelAudit,png};
}
if(window.__sellaTerrainMotion){const m=window.__sellaTerrainMotion;if(m.warm>0)m.warm--;else{const png=renderer.domElement.toDataURL(),q=sampleRoadContact(st.s,0,{});m.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),contact:q?[q.x,q.y,q.z]:null,renderAt:performance.now(),contextLost:renderer.getContext().isContextLost(),png});if(m.frames.length>=4){window.__sellaTerrainMotionResult=m.frames;window.__sellaTerrainMotion=null;}else{st.s=m.start+m.frames.length*1.25;st.v=0;}}}
'''
SEEK='''\nwindow.__sellaTerrainSeek=({s,full,extension})=>{st.s=s;st.v=0;window.__sellaTerrainResult=null;window.__sellaTerrainCapture={frames:4,full,extension};};\nwindow.__sellaTerrainMove=s=>{st.s=s;st.v=0;window.__sellaTerrainMotionResult=null;window.__sellaTerrainMotion={start:s,warm:4,frames:[]};};'''
# Prospective western Gardena visible road, ridge and shadowed source context; reverse matched by exact current geographic axis projection.
STATIONS={'sim-sellaronda-forward':[10820.,11260.],'sim-sellaronda-reverse':[40646.45545464249,40206.4887712732]}
def make_html(baseline,root,extension=False):
 html=(root/'ride.html').read_text(encoding='utf-8');needle='const sellaRetentionModule=SIM_ROUTE&&';assert html.count(needle)==1
 if baseline and not extension:html=html.replace(needle,'const sellaRetentionModule=false&&SIM_ROUTE&&',1)
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+PROBE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);return html[:m.end(1)]+SEEK+html[m.end(1):]
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--route',action='append');p.add_argument('--detail',type=int,default=75);p.add_argument('--extension',action='store_true');p.add_argument('--mode',choices=['both','baseline','candidate'],default='both');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(a.root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';html=''
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if a.extension and path=='/assets/simulated-sella-retain-ground.mjs':
     module=(a.root/'assets/simulated-sella-retain-ground.mjs').read_text(encoding='utf-8');assert module.count('if(lo<10900')==1
     if mode=='baseline':module=module.replace('if(lo<10900','if(lo<10950',1)
     return route.fulfill(status=200,content_type='text/javascript',body=module)
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline source terrain QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or list(STATIONS):
    for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
     html=make_html(mode=='baseline',a.root,a.extension);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.perf_counter();page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
     bootMs=(time.perf_counter()-boot)*1000
     for i,station in enumerate(STATIONS[rid]):
      page.evaluate('p=>window.__sellaTerrainSeek(p)',{'s':station,'full':i==0,'extension':a.extension});page.wait_for_function('!!window.__sellaTerrainResult',timeout=180000);res=page.evaluate('window.__sellaTerrainResult');name=rid+'-'+mode+'-'+str(i);(a.out/(name+'.png')).write_bytes(base64.b64decode(res.pop('png').split(',',1)[1]));proof={'id':rid,'mode':mode,'region':i,'bootMs':bootMs,'proof':res,'errors':err};(a.out/(name+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps({**proof,'proof':{k:v for k,v in res.items() if k!='sourceScenery'}}),flush=True);assert not err and not res['contextLost'] and res['composer']==(a.detail>=55),err;assert res['bloom']==(a.detail>=55)
      road=res['roadAudit'];assert not road['missing'] and not road['buried'] and road['error']<.10,road
      if mode=='candidate':
       st=res['stats'];assert st and st['retainedSpans']>0 and st['minClearanceM']>=1.5
       assert all(q['hit'] is not None and q['error']<.01 for q in res['groundAudit']),res['groundAudit']
       if a.detail==75 and res['pixelAudit']:assert all(q['hit'] is not None for q in res['pixelAudit']),res['pixelAudit']
       if (a.out/(rid+'-baseline-'+str(i)+'.json')).exists():
        baseproof=json.loads((a.out/(rid+'-baseline-'+str(i)+'.json')).read_text(encoding='utf-8'))['proof'];assert res['sourceScenery']==baseproof['sourceScenery'], 'Source village/forest placement changed';assert res['length']==baseproof['length'] and res['ascent']==baseproof['ascent'] and abs(res['grade']-baseproof['grade'])<1e-8 and max(abs(x-y) for x,y in zip(res['camera'],baseproof['camera']))<1e-6 and max(abs(x-y) for x,y in zip(res['quaternion'],baseproof['quaternion']))<1e-6,(res,baseproof)
     page.evaluate('s=>window.__sellaTerrainMove(s)',STATIONS[rid][1]);page.wait_for_function('!!window.__sellaTerrainMotionResult',timeout=120000);motion=page.evaluate('window.__sellaTerrainMotionResult');assert len(motion)==4
     for i,f in enumerate(motion):
      (a.out/(rid+'-'+mode+'-motion-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert not f['contextLost'] and f['contact'] and abs(f['station']-(STATIONS[rid][1]+i*1.25))<.001
     if mode=='candidate' and (a.out/(rid+'-baseline-motion.json')).exists():
      old=json.loads((a.out/(rid+'-baseline-motion.json')).read_text(encoding='utf-8'));assert len(old)==4;assert all(max(abs(x-y) for x,y in zip(a['camera'],b['camera']))<1e-6 and max(abs(x-y) for x,y in zip(a['quaternion'],b['quaternion']))<1e-6 and max(abs(x-y) for x,y in zip(a['contact'],b['contact']))<1e-6 for a,b in zip(motion,old))
     (a.out/(rid+'-'+mode+'-motion.json')).write_text(json.dumps(motion,indent=2),encoding='utf-8');print(json.dumps({'id':rid,'mode':mode,'motionFrames':len(motion),'stationRange':[motion[0]['station'],motion[-1]['station']],'headlessFrameIntervalsMs':[motion[i]['renderAt']-motion[i-1]['renderAt'] for i in range(1,len(motion))]}),flush=True);assert not err,err
     ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
