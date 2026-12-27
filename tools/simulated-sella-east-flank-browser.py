"""Native normal-composer Sella source-relative side relief, exact road + scenery grounding gate."""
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
window.__qaSideScene=()=>{const q=window.vrideSimulatedSellaValleyQa?.(),w=window.vrideSimulatedSellaWoodlandQa?.(),g=window.vrideSimulatedGenericHabitatQa?.(),read=k=>JSON.parse(document.documentElement.dataset[k]??'null');const ray=new THREE.Raycaster(),groundRays=[],woodRays=[],genericRays=[];function check(x,z,y){ray.set(new V3(x,y+20,z),new V3(0,-1,0));ray.near=0;ray.far=40;const h=ray.intersectObject(terrain,true)[0];return {x,z,y,error:h?Math.abs(h.point.y-y):null};}const p=simulatedSellaEastFlank;if(p){const cells=[...p.cells.values()];for(let i=0;i<cells.length;i+=Math.max(1,Math.floor(cells.length/45))){const c=cells[i],x=c.x+p.grid.step*.37,z=c.z+p.grid.step*.61,y=meshH(x,z);groundRays.push(check(x,z,y));}}const affected=(w?.roots??[]).filter(r=>p?.heightAt(r.x,r.z)!=null&&Math.abs(p.heightAt(r.x,r.z)-baseMeshH(r.x,r.z))>.05);for(let i=0;i<affected.length;i+=Math.max(1,Math.floor(affected.length/35))){const r=affected[i],v=check(r.x,r.z,meshH(r.x,r.z));v.rootY=r.y;v.type=r.type;woodRays.push(v);}const gr=(g?.roots??[]).filter(r=>p?.heightAt(r.x,r.z)!=null&&Math.abs(p.heightAt(r.x,r.z)-baseMeshH(r.x,r.z))>.05);for(let i=0;i<gr.length;i+=Math.max(1,Math.floor(gr.length/30))){const r=gr[i],v=check(r.x,r.z,meshH(r.x,r.z));v.rootY=r.y;genericRays.push(v);}return {length:LEN,ascent:real.simulation.ascentMeters,composer:activeGraphicsProfile.composerEnabled,fillets:read('sellaFillets'),structure:read('sellaFilletStructure'),retention:read('sellaRetainedGround'),ridge:read('sellaRidgeStats'),roof:window.__roofStats??null,side:read('sellaRoadsideStats'),flank:read('sellaEastFlankStats'),village:window.vrideSellaVillageExpansionQa?.()?.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]),oldSource:q?{stats:q.stats,buildings:q.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]),plants:q.plants.map(p=>[p.id,p.x,p.y,p.z,p.h]),forest:q.forestPilot.map(p=>[p.x,p.y,p.z,p.h,p.rotation])}:null,woodland:w?{stats:w.stats,roots:w.roots.map(p=>[p.x,p.z,p.h,p.type,p.rotation,p.y]),affected:affected.length}:null,genericAffected:gr.length,groundRays,woodRays,genericRays};};
window.__qaSideStart=({s,count})=>{overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaSideResult=null;window.__qaSideCapture={s,count,warm:3,frames:[]};};
'''
CAPTURE=r'''
if(window.__qaSideCapture){const q=window.__qaSideCapture;st.v=0;if(q.warm>0)q.warm--;else{const ray=new THREE.Raycaster(),roadRays=[];for(let s=st.s-5;s<=st.s+5;s+=2.5)for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(s,lane,{});if(!p)throw Error('missing road');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}q.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),grade:gradeAtCourseStation(st.s),elevation:sourceElevationAt(st.s),composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),roadRays,png:renderer.domElement.toDataURL('image/png')});if(q.frames.length>=q.count){window.__qaSideResult=q.frames;window.__qaSideCapture=null;}else{st.s=q.s+q.frames.length*2.5;st.v=0;}}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],default='F');p.add_argument('--poses',type=float,nargs='+',default=[51000]);p.add_argument('--detail',type=int,default=85);p.add_argument('--mode',choices=['baseline','candidate','both'],default='both');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True);route='sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse'
 def prepare(mode):
  html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='const sellaEastFlankModule=sellaRoadsideModule?';assert html.count(needle)==1
  if mode=='baseline':html=html.replace(needle,'const sellaEastFlankModule=false&&sellaRoadsideModule?',1)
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
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source terrain contact QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
    html=prepare(mode);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print(mode,'boot',round(time.monotonic()-boot,2),flush=True);scene=page.evaluate('window.__qaSideScene()');proof[mode]={'scene':scene,'poses':{},'errors':err};print(mode,'scene',json.dumps({k:v if k not in ('oldSource','woodland') else (v.get('stats') if v else None) for k,v in scene.items() if not k.endswith('Rays')}),flush=True)
    assert scene['composer'] and scene['oldSource'] and scene['woodland'] and scene['structure']['unmappedBridgeRows']==scene['structure']['unmappedRoofRows']==0
    if mode=='candidate':
     assert scene['flank'] and scene['flank']['cells']>1000 and scene['flank']['minRoadM']>=450 and scene['flank']['triangles']<=20000 and scene['woodland']['affected']>20 and len(scene['groundRays'])>=40 and len(scene['woodRays'])>=20,scene
     for r in scene['groundRays']+scene['woodRays']+scene['genericRays']:
      assert r['error'] is not None and r['error']<.01 and ('rootY' not in r or abs(r['rootY']-r['y'])<.01),r
    else:assert scene['flank'] is None
    for pose in a.poses:
     page.evaluate('p=>window.__qaSideStart(p)',{'s':pose,'count':2 if mode=='candidate' else 1});page.wait_for_function('!!window.__qaSideResult',timeout=240000);frames=page.evaluate('window.__qaSideResult');proof[mode]['poses'][str(pose)]=frames
     for i,f in enumerate(frames):
      (a.out/(a.direction+'-'+str(int(pose))+'-'+mode+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert not f['contextLost'] and f['composer'] and f['station']==pose+i*2.5 and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in f['roadRays']),f
     print(mode,pose,json.dumps(frames),flush=True);(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof},indent=2),encoding='utf-8');assert not err,err
    ctx.close()
   if 'baseline' in proof and 'candidate' in proof:
    old,new=proof['baseline']['scene'],proof['candidate']['scene'];assert all(old[k]==new[k] for k in ['length','ascent','fillets','structure','retention','ridge','roof','side','oldSource','village']),{k:old[k]==new[k] for k in ['length','ascent','fillets','structure','retention','ridge','roof','side','oldSource','village']};baseline={tuple(r[:2]):r for r in old['woodland']['roots']};candidate={tuple(r[:2]):r for r in new['woodland']['roots']};common=set(baseline)&set(candidate);assert len(common)>len(baseline)*.95 and all(baseline[k][:5]==candidate[k][:5] for k in common);print('woodland common',len(common),'baseline',len(baseline),'candidate',len(candidate),flush=True)
    for pose in a.poses:
     x=proof['baseline']['poses'][str(pose)][0];y=proof['candidate']['poses'][str(pose)][0];assert x['grade']==y['grade'] and x['elevation']==y['elevation'] and all(abs(a-b)<.03 for a,b in zip(x['camera'],y['camera']))
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
