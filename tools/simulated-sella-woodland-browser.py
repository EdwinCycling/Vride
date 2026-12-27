"""Actual Sella representative woodland native composer, original generic baseline vs source-owned candidate."""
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
window.__qaWoodlandStart=({s,count})=>{overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaWoodlandDone=null;window.__qaWoodlandCapture={s,count,warm:4,frames:[]};};
'''
CAPTURE=r'''
if(window.__qaWoodlandCapture){const q=window.__qaWoodlandCapture;st.v=0;if(q.warm>0)q.warm--;else{const ray=new THREE.Raycaster(),roadRays=[];for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(st.s,lane,{});if(!p)throw Error('missing contact');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}const info=window.vrideSimulatedSellaWoodlandQa?.(),roots=(info?.roots??[]).map(p=>({...p,d:Math.hypot(p.x-camera.position.x,p.z-camera.position.z)})).sort((a,b)=>a.d-b.d),visible=roots.filter(p=>{const t=new V3(p.x,p.y+p.h*.55,p.z).project(camera);return t.z>-1&&t.z<1&&Math.abs(t.x)<1&&Math.abs(t.y)<1&&p.d<1400;}),rootRays=[];for(const p of roots.slice(0,20)){ray.set(new V3(p.x,p.y+8,p.z),new V3(0,-1,0));ray.near=0;ray.far=16;const hit=ray.intersectObject(terrain,true)[0];rootRays.push({error:hit?Math.abs(8-hit.distance):null,x:p.x,z:p.z,type:p.type,h:p.h,d:p.d});}q.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),grade:gradeAtCourseStation(st.s),elevation:sourceElevationAt(st.s),composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),roadRays,rootRays,woodland:info?{stats:info.stats,genericSuppressed:info.genericSuppressed,visibleProjected:visible.length,nearProjected:visible.filter(p=>p.d<250).length,nearest:roots[0]?.d,nearTree:nearTreeLOD.stats(),nearSource:nearTreeLOD.probe(camera.position.x,camera.position.z,150).filter(p=>p.source==='Source woodland conifer proxy')}:null,oldSource:window.vrideSimulatedSellaValleyQa?.().stats??null,png:renderer.domElement.toDataURL('image/png')});if(q.frames.length>=q.count){window.__qaWoodlandDone=q.frames;window.__qaWoodlandCapture=null;}else{st.s=q.s+q.frames.length*2.5;st.v=0;}}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);p.add_argument('--mode',choices=['baseline','candidate','both'],default='both');p.add_argument('--detail',type=int,default=85);p.add_argument('--poses',type=float,nargs='+');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True);poses=a.poses or ([17400] if a.direction=='F' else [3750,21300]);route='sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse'
 def prepare(mode):
  html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='const sellaWoodlandModule=SIM_ROUTE&&';assert html.count(needle)==1
  if mode=='baseline':html=html.replace(needle,'const sellaWoodlandModule=false&&SIM_ROUTE&&',1)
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
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source woodland QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
    html=prepare(mode);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print(mode,'boot',round(time.monotonic()-boot,2),flush=True);proof[mode]={}
    for pose in poses:
     page.evaluate('p=>window.__qaWoodlandStart(p)',{'s':pose,'count':2 if mode=='candidate' else 1});page.wait_for_function('!!window.__qaWoodlandDone',timeout=240000);frames=page.evaluate('window.__qaWoodlandDone');proof[mode][str(pose)]=frames
     for i,f in enumerate(frames):
      (a.out/(a.direction+'-'+str(int(pose))+'-'+mode+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert not f['contextLost'] and f['composer'] and f['station']==pose+i*2.5 and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in f['roadRays']) and f['oldSource']['mountedBuildings'] in (29,30) and f['oldSource']['mountedPlants']==361 and f['oldSource']['forestPilotRoots']==475,f
      if mode=='candidate':
       w=f['woodland'];assert w['stats']['accepted']>5500 and w['stats']['registered']==w['stats']['accepted'] and w['stats']['visibleCount']<=w['stats']['maxVisibleCount'] and w['visibleProjected']>50 and w['genericSuppressed']['trees']>0 and all(r['error'] is not None and r['error']<.1 for r in f['rootRays']),f
      else:assert f['woodland'] is None
     print(mode,pose,json.dumps([{k:v for k,v in f.items() if k!='rootRays'} for f in frames]),flush=True);(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof,'errors':err},indent=2),encoding='utf-8');assert not err,err
    ctx.close()
   if 'baseline' in proof and 'candidate' in proof:
    for pose in poses:
     x=proof['baseline'][str(pose)][0];y=proof['candidate'][str(pose)][0];assert x['oldSource']==y['oldSource'] and x['grade']==y['grade'] and x['elevation']==y['elevation'] and all(abs(a-b)<.03 for a,b in zip(x['camera'],y['camera']))
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
