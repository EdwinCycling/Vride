"""Loopback native QA only, synthetic trainer, no external traffic or account writes."""
import argparse, functools, http.server, json, pathlib, re, subprocess, sys, threading, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
HOOK=r'''
if(testTrainerEnabled&&herriotPedestrianQA&&WORLD_ROUTE){window.__marketWalkRunner={
 meta(){const r=selectedWorldItinerary(),p=worldRouteRuntime.getState();let d=0,a=null;for(const l of r.legs){const e=worldRouteRuntimeGraph.segments.find(q=>q.id===l.edgeId);if(l.edgeId==='herriot-dales-road')a=d+(l.reverse?e.lengthMeters-271:271);d+=e.lengthMeters;}return {recordKey:r.recordKey,distance:r.distanceMeters,anchor:a,progress:st.s,state:p,detail:settings.graphicsDetail,lost:renderer.getContext().isContextLost()};},
 seek(s){if(herriotPedestrianRequest)throw Error('No seeks after staging request');window.icsaActivity.paused=true;const old=worldRouteRuntime.getState().progressMeters;if(s<old)throw Error('Monotonic pre-stage seek only');const result=worldRouteRuntime.advance(s-old);st.s=st.dist=result.state.progressMeters;st.v=st.target=st.power=0;cameraViewIndex=0;laneOffset=targetLaneOffset=rideCornerOffset=0;const p=at(st.s,mkPose());updateWorldTerrainDetail(p.p.x,p.p.z);updateWorldRoadStreaming(p.p.x,p.p.z,true);updateWorldRoadside(p.p.x,p.p.z);return result.state;},
 stageView(){camera.updateMatrixWorld();const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));const x=-15254.928040386998,z=-13112.669808870254,y=meshH(x,z);return {visible:frustum.intersectsSphere(new THREE.Sphere(new V3(x,y+.9,z),1.3)),range:camera.position.distanceTo(new V3(x,y+.9,z)),camera:camera.position.toArray()};},
 plan(){return placementRuntime?.audit();},pause(value){window.icsaActivity.paused=value;},
 actor(){const a=scene.getObjectByName('Local QA Herriot Market pedestrian');if(!a)return null;a.updateMatrixWorld(true);const hips=['L','R'].map(k=>a.getObjectByName('ResidentHip_'+k)?.quaternion.toArray()),ankles=['L','R'].map(k=>a.getObjectByName('ResidentAnkle_'+k)?.getWorldPosition(new V3()).toArray());const bb=new THREE.Box3().setFromObject(a,true);return {root:a.position.toArray(),hips,ankles,bounds:[bb.min.toArray(),bb.max.toArray()]};}
};}
'''
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=('forward','reverse'),required=True);p.add_argument('--detail',type=int,choices=(35,85),default=85);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 public=a.root/'output/netlify-public';html=(public/'ride.html').read_text(encoding='utf8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+HOOK+html[m.end(1):];m=re.search(r'<script type="module">([\s\S]*?)</script>',html);(a.out/'instrumented.mjs').write_text(m.group(1),encoding='utf8');subprocess.run(['node','--check',str(a.out/'instrumented.mjs')],check=True)
 report={'commit':subprocess.check_output(['git','-C',str(a.root),'rev-parse','HEAD'],text=True).strip(),'direction':a.direction,'detail':a.detail,'errors':[],'staging':[],'frames':[]};save=lambda:(a.out/'proof.json').write_text(json.dumps(report,indent=2),encoding='utf8')
 server=Server(('127.0.0.1',0),functools.partial(Handler,directory=str(public)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer']);ctx=b.new_context(viewport={'width':1360,'height':900},service_workers='block')
   def route(req):
    if not req.request.url.startswith(base+'/'):return req.abort()
    u=urlparse(req.request.url).path
    if u=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if u in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline synthetic QA account.')
    if u.startswith('/api/'):return req.abort()
    return req.continue_()
   ctx.route('**/*',route);ctx.add_init_script("sessionStorage.setItem('icsa-test-trainer','1');localStorage.setItem('vride-settings-v1',JSON.stringify({graphicsDetail:%d,pacersEnabled:false,startWhenPedaling:true,startPedalWatts:500,startWhenPedalingConfigured:true,rideTimeMode:'noon',windBeaufort:0,weather:'golden'}));document.addEventListener('DOMContentLoaded',()=>{if(!document.getElementById('vr-share')){const e=document.createElement('input');e.type='checkbox';e.id='vr-share';e.hidden=true;document.body.append(e);}})"%a.detail)
   page=ctx.new_page();page.on('pageerror',lambda e:report['errors'].append(str(e)));page.on('console',lambda msg:report['errors'].append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
   name='herriot-swaledale'+('-reverse' if a.direction=='reverse' else '');page.goto(f'{base}/ride.html?course=world&route={name}&race=0&testTrainer=1&qaHerriotPedestrian=1&testSpeedKmh=14.4&testPowerWatts=200&testCadence=85',wait_until='domcontentloaded',timeout=180000)
   page.wait_for_function('!!window.__marketWalkRunner&&!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
   if not page.locator('#pedalStartNow').is_visible():page.locator('#routeStartAction').click()
   page.locator('#pedalStartNow').click();page.wait_for_function('!!window.icsaActivity',timeout=30000);page.evaluate('window.__marketWalkRunner.pause(true)');page.wait_for_function('!!window.__marketWalkRunner.plan()?.stream&&!window.__marketWalkRunner.plan()?.pending',timeout=120000)
   meta=page.evaluate('window.__marketWalkRunner.meta()');report['meta']=meta;assert meta['recordKey'].startswith(name+'@') and not meta['lost'];anchor=meta['anchor'];prior=page.evaluate('window.__marketWalkRunner.plan().items.map(p=>p.objectId)');report['priorIds']=prior;save()
   # Seek only before actor staging. Find actual hidden viewpoint, not a fictional camera.
   chosen=None
   for lead in (260,240,220,200,180,160,140,120,100,80):
    target=anchor-lead
    if target<meta['progress']:continue
    page.evaluate('(s)=>window.__marketWalkRunner.seek(s)',target);page.wait_for_timeout(300);v=page.evaluate('window.__marketWalkRunner.stageView()');report['staging'].append({'progress':target,**v});save()
    if not v['visible']:chosen=target;break
   assert chosen is not None, 'No actual hidden stage; hold rather than spawn'
   page.evaluate('window.vrideHerriotPedestrianQA.arm()');page.evaluate('window.__marketWalkRunner.pause(false)')
   page.wait_for_function("['staged','HOLD'].includes(window.vrideHerriotPedestrianQA.audit().status)",timeout=120000);q=page.evaluate('window.vrideHerriotPedestrianQA.audit()');report['stage']=q;save();assert q['status']=='staged',q
   assert q['survey']['poses']>=162 and q['survey']['rayCount']>=162*19 and q['survey']['minRoad']>=3.095 and q['survey']['priorOwnerIds']==prior
   print('STAGED',q['stageWitness'],flush=True)
   page.wait_for_function("['walking','settled','HOLD'].includes(window.vrideHerriotPedestrianQA.audit().status)",timeout=180000);q=page.evaluate('window.vrideHerriotPedestrianQA.audit()');report['start']=q;save();assert q['status']=='walking',q
   deadline=time.time()+90;paused=False;walk_shot=False
   while time.time()<deadline:
    q=page.evaluate('window.vrideHerriotPedestrianQA.audit()');actor=page.evaluate('window.__marketWalkRunner.actor()');row={'status':q['status'],'elapsed':q['elapsed'],'progress':page.evaluate('window.__marketWalkRunner.meta().progress'),'actor':actor};report['frames'].append(row);save()
    if q['status']=='HOLD':raise AssertionError(q)
    if q['status']=='settled':break
    if q['elapsed']>.8 and not paused:
     page.evaluate('window.__marketWalkRunner.pause(true)');page.wait_for_timeout(250);before=page.evaluate('window.vrideHerriotPedestrianQA.audit()');page.wait_for_timeout(400);after=page.evaluate('window.vrideHerriotPedestrianQA.audit()');report['pause']={'before':before['elapsed'],'after':after['elapsed'],'rootBefore':before['root'],'rootAfter':after['root']};assert before['elapsed']==after['elapsed'] and before['root']==after['root'];page.evaluate('window.__marketWalkRunner.pause(false)');paused=True
    if q['elapsed']>.3 and q['actorFrustum'] and not walk_shot:page.screenshot(path=str(a.out/'walking.jpg'),type='jpeg',quality=85);walk_shot=True
    page.wait_for_timeout(100)
   finish=page.evaluate('window.vrideHerriotPedestrianQA.audit()');report['finish']=finish;save();assert finish['status']=='settled' and finish['finishWitness'] and finish['walkingVisibleFrames']>0 and walk_shot,finish
   page.screenshot(path=str(a.out/'settled.jpg'),type='jpeg',quality=85)
   page.wait_for_function("['retired','HOLD'].includes(window.vrideHerriotPedestrianQA.audit().status)",timeout=180000);report['retire']=page.evaluate('window.vrideHerriotPedestrianQA.audit()');report['finalMeta']=page.evaluate('window.__marketWalkRunner.meta()');report['afterIds']=page.evaluate('window.__marketWalkRunner.plan().items.map(p=>p.objectId)');save();assert report['retire']['status']=='retired' and not report['retire']['actorMounted'] and report['afterIds']==prior and not report['finalMeta']['lost'] and not report['errors'];ctx.close();b.close()
 finally:save();server.shutdown()
if __name__=='__main__':main()

