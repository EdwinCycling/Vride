"""Loopback synthetic trainer curlew proof; never touches real account or APIs."""
import argparse,functools,http.server,json,pathlib,re,subprocess,sys,threading,time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
HOOK=r'''
if(testTrainerEnabled&&herriotCurlewQA&&WORLD_ROUTE){window.__curlewRunner={
 meta(){const r=selectedWorldItinerary();return {recordKey:r.recordKey,distance:r.distanceMeters,progress:st.s,state:worldRouteRuntime.getState(),detail:settings.graphicsDetail,peloton:window.vrideWorldRaceConfig?.enabled===true,lost:renderer.getContext().isContextLost()};},
 seek(s){if(herriotCurlewRequest)throw Error('No seek after arm');window.icsaActivity.paused=true;const old=worldRouteRuntime.getState().progressMeters;if(s<old)throw Error('Monotonic pre-stage seek only');const result=worldRouteRuntime.advance(s-old);st.s=st.dist=result.state.progressMeters;st.v=st.target=st.power=0;cameraViewIndex=0;laneOffset=targetLaneOffset=rideCornerOffset=0;const p=at(st.s,mkPose());updateWorldTerrainDetail(p.p.x,p.p.z);updateWorldRoadStreaming(p.p.x,p.p.z,true);updateWorldRoadside(p.p.x,p.p.z);return result.state;},
 plan(){return placementRuntime?.audit();},pause(v){window.icsaActivity.paused=v;},camera(v){cameraViewIndex=v;},
 actor(){const a=scene.getObjectByName('Local QA Herriot curlew overflight');if(!a)return null;a.updateMatrixWorld(true);return {root:a.position.toArray(),quaternion:a.quaternion.toArray(),wings:['L','R'].map(k=>a.getObjectByName('BirdWing'+k)?.quaternion.toArray()),wrists:['L','R'].map(k=>a.getObjectByName('BirdWrist'+k)?.quaternion.toArray())};}
};}
'''
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--speed',type=float,choices=(4,6,9),default=6);p.add_argument('--detail',type=int,choices=(35,85),default=85);p.add_argument('--switch-camera',action='store_true');p.add_argument('--peloton',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 public=a.root/'output/netlify-public';html=(public/'ride.html').read_text(encoding='utf8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+HOOK+html[m.end(1):];m=re.search(r'<script type="module">([\s\S]*?)</script>',html);(a.out/'instrumented.mjs').write_text(m.group(1),encoding='utf8');subprocess.run(['node','--check',str(a.out/'instrumented.mjs')],check=True)
 report={'commit':subprocess.check_output(['git','-C',str(a.root),'rev-parse','HEAD'],text=True).strip(),'speed':a.speed,'detail':a.detail,'peloton':a.peloton,'errors':[],'frames':[]};save=lambda:(a.out/'proof.json').write_text(json.dumps(report,indent=2),encoding='utf8')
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
   ctx.route('**/*',route);ctx.add_init_script("sessionStorage.setItem('icsa-test-trainer','1');localStorage.setItem('vride-settings-v1',JSON.stringify({graphicsDetail:%d,pacersEnabled:false,lanePosition:'center',startWhenPedaling:true,startPedalWatts:500,startWhenPedalingConfigured:true,rideTimeMode:'noon',windBeaufort:0,weather:'golden'}));document.addEventListener('DOMContentLoaded',()=>{if(!document.getElementById('vr-share')){const e=document.createElement('input');e.type='checkbox';e.id='vr-share';e.hidden=true;document.body.append(e);}})"%a.detail)
   page=ctx.new_page();page.on('pageerror',lambda e:report['errors'].append(str(e)));page.on('console',lambda msg:report['errors'].append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
   page.goto(f'{base}/ride.html?course=world&route=herriot-swaledale&race={int(a.peloton)}&testTrainer=1&qaHerriotCurlew=1&testSpeedKmh={a.speed*3.6}&testPowerWatts=200&testCadence=85',wait_until='domcontentloaded',timeout=180000)
   page.wait_for_function('!!window.__curlewRunner&&!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
   if not page.locator('#pedalStartNow').is_visible():page.locator('#routeStartAction').click()
   page.locator('#pedalStartNow').click();page.wait_for_function('!!window.icsaActivity',timeout=30000);page.evaluate('window.__curlewRunner.pause(true)');page.wait_for_function('!!window.__curlewRunner.plan()?.stream&&!window.__curlewRunner.plan()?.pending',timeout=120000)
   meta=page.evaluate('window.__curlewRunner.meta()');report['meta']=meta;assert meta['recordKey']=='herriot-swaledale@herriot-dales-r2-a9f3703f246290f3' and not meta['lost'];prior=page.evaluate('window.__curlewRunner.plan().items.map(p=>p.objectId)');report['priorIds']=prior;save()
   report['seek']=page.evaluate('window.__curlewRunner.seek(450)');page.wait_for_timeout(500);page.evaluate('window.vrideHerriotCurlewQA.arm()');page.evaluate('window.__curlewRunner.pause(false)')
   if a.peloton:
    assert meta['peloton'], 'Actual race selection unavailable; cannot claim exclusion'
    page.wait_for_function("window.vrideHerriotCurlewQA.audit().status==='HOLD'",timeout=60000);q=page.evaluate('window.vrideHerriotCurlewQA.audit()');page.wait_for_timeout(800);after=page.evaluate('window.vrideHerriotCurlewQA.audit()');report['negative']={'before':q,'after':after,'meta':page.evaluate('window.__curlewRunner.meta()'),'actor':page.evaluate('window.__curlewRunner.actor()'),'ownerIds':page.evaluate('window.__curlewRunner.plan().items.map(p=>p.objectId)')};save();assert q['armed'] and q['error']=='Ineligible solo mode' and q['entry'] is None and q['survey'] is None and not q['actorMounted'] and not after['actorMounted'] and report['negative']['actor'] is None and report['negative']['meta']['recordKey']==meta['recordKey'] and report['negative']['meta']['peloton'] and not report['negative']['meta']['lost'] and report['negative']['ownerIds']==prior and not report['errors'];ctx.close();b.close();return
   page.wait_for_function("['ready','flight','HOLD'].includes(window.vrideHerriotCurlewQA.audit().status)",timeout=120000);q=page.evaluate('window.vrideHerriotCurlewQA.audit()');report['survey']=q;save();assert q['status']!='HOLD',q
   s=q['survey'];assert s['n']==3601 and s['maxStep']<=.5 and s['minGround']>=4.5 and s['minRoad']>=5.5 and s['minOwner']>2.1 and s['ownerIds']==prior
   print('SURVEY', {k:s[k] for k in ('n','minGround','minRoad','minOwner','maxStep')},flush=True)
   page.wait_for_function("['flight','HOLD'].includes(window.vrideHerriotCurlewQA.audit().status)",timeout=120000);q=page.evaluate('window.vrideHerriotCurlewQA.audit()');report['entry']=q;save();assert q['status']=='flight',q;assert not q['entry']['current']['visible'] and not q['entry']['previous']['visible'] and q['entry']['current']['range']>150
   deadline=time.time()+180;paused=False;shot=False;switched=False
   while time.time()<deadline:
    q=page.evaluate('window.vrideHerriotCurlewQA.audit()');actor=page.evaluate('window.__curlewRunner.actor()');row={'status':q['status'],'t':q['t'],'closest':q['closest'],'actor':actor,'visible':q['actorFrustum']};report['frames'].append(row);save()
    if q['status']=='HOLD':raise AssertionError(q)
    if q['status']=='retired':break
    if q['t']>3.1 and q['t']<9 and q['actorFrustum'] and not shot:page.screenshot(path=str(a.out/'overflight.jpg'),type='jpeg',quality=90);shot=True
    if q['t']>5 and not paused:
     page.evaluate('window.__curlewRunner.pause(true)');page.wait_for_timeout(200);before=page.evaluate('window.vrideHerriotCurlewQA.audit()');page.wait_for_timeout(400);after=page.evaluate('window.vrideHerriotCurlewQA.audit()');report['pause']={'before':before['t'],'after':after['t'],'rootBefore':before['root'],'rootAfter':after['root']};assert before['t']==after['t'] and before['root']==after['root'];page.evaluate('window.__curlewRunner.pause(false)');paused=True
    if a.switch_camera and q['t']>10 and not switched:page.evaluate('window.__curlewRunner.camera(2)');page.wait_for_timeout(500);page.screenshot(path=str(a.out/'chase.jpg'),type='jpeg',quality=85);page.evaluate('window.__curlewRunner.camera(0)');switched=True
    page.wait_for_timeout(250)
   end=page.evaluate('window.vrideHerriotCurlewQA.audit()');report['exit']=end;report['finalMeta']=page.evaluate('window.__curlewRunner.meta()');report['afterIds']=page.evaluate('window.__curlewRunner.plan().items.map(p=>p.objectId)');save();assert end['status']=='retired' and not end['actorMounted'] and end['exit'] and end['flightVisibleFrames']>0 and shot and end['closest']['horizontal']<2.5 and end['closest']['eyeGap']>3.2 and report['afterIds']==prior and not report['finalMeta']['lost'] and not report['errors'],end
   ctx.close();b.close()
 finally:save();server.shutdown()
if __name__=='__main__':main()
