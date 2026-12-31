"""Private native road-source witness; does NOT change or activate placement.
Requires explicit serialized GPU slot, an exact baseline public build, and a
previous native area-coverage proof. Run twice with different actual motion.
"""
import argparse,functools,http.server,json,pathlib,re,subprocess,sys,threading,time
from urllib.parse import urlparse,quote
from playwright.sync_api import sync_playwright
MODULES={'placement-source-readiness.mjs','placement-road-source-witness.mjs','placement-source-reservations.mjs'}
HOOK="""
if(WORLD_ROUTE&&testTrainerEnabled){window.__qaRoadSourceState=()=>({progress:st.s,route:worldSelectedCircuit?.id,distance:worldSelectedCircuit?.distanceMeters,version:window.VRIDE_VERSION,plan:placementRuntime?.audit(),sceneDraws:renderer.info.render.calls,residentRoadChunks:document.documentElement.dataset.roadChunksLoaded});}
"""
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=pathlib.Path,required=True);p.add_argument('--expected-commit',required=True);p.add_argument('--areas-proof',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--after-motion-m',type=float,default=0);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 branch=pathlib.Path(__file__).resolve().parents[1];public=a.root/'output/netlify-public';head=subprocess.check_output(['git','-C',str(a.root),'rev-parse','HEAD'],text=True).strip();assert head==a.expected_commit,(head,a.expected_commit)
 area_proof=json.loads(a.areas_proof.read_text(encoding='utf8'));assert area_proof['commit']==head,'Fresh same-commit area proof required; old coordinates are exploratory only'
 meta=area_proof['meta'];assert isinstance(meta['id'],str) and meta['id'] and meta['graphicsDetail']==85
 areas=area_proof['sceneWitness'][0]['coverage'];assert areas and len(areas)<1000
 # Only serve a response copy of the exact baseline ride HTML; the normal
 # public source files and runtime are not modified.
 inject=branch/'tools/placement-road-source-native-instrumentation.mjs';tmp=a.out/'instrumented.html';node="import fs from 'node:fs'; import {injectRoadSourceWitness} from "+json.dumps(inject.as_uri())+";fs.writeFileSync(process.argv[2],injectRoadSourceWitness(fs.readFileSync(process.argv[1],'utf8')));"
 subprocess.run(['node','--input-type=module','-e',node,str(public/'ride.html'),str(tmp)],check=True);html=tmp.read_text(encoding='utf8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+HOOK+html[m.end(1):];m=re.search(r'<script type="module">([\s\S]*?)</script>',html);(a.out/'instrumented.mjs').write_text(m.group(1),encoding='utf8');subprocess.run(['node','--check',str(a.out/'instrumented.mjs')],check=True)
 report={'commit':head,'branch':subprocess.check_output(['git','-C',str(branch),'rev-parse','HEAD'],text=True).strip(),'errors':[],'networkFailures':[],'areaCount':len(areas),'requestedMotion':a.after_motion_m};save=lambda:(a.out/'proof.json').write_text(json.dumps(report,indent=2),encoding='utf8');server=Server(('127.0.0.1',0),functools.partial(Handler,directory=str(public)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer']);ctx=b.new_context(viewport={'width':1360,'height':900},service_workers='block')
   def route(req):
    if not req.request.url.startswith(base+'/'):return req.abort()
    u=urlparse(req.request.url).path
    if u=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if u.startswith('/assets/landscape-objects/') and u.rsplit('/',1)[1] in MODULES:return req.fulfill(status=200,content_type='application/javascript',body=(branch/'assets/landscape-objects'/u.rsplit('/',1)[1]).read_text(encoding='utf8'))
    if u in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline private QA.')
    if u.startswith('/api/'):return req.abort()
    return req.continue_()
   ctx.route('**/*',route);ctx.add_init_script("window.__qaRoadSourceBaselineCommit="+json.dumps(head)+";sessionStorage.setItem('icsa-test-trainer','1');localStorage.setItem('vride-settings-v1',JSON.stringify({graphicsDetail:85,startWhenPedaling:true,startPedalWatts:500,startWhenPedalingConfigured:true,rideTimeMode:'noon',windBeaufort:0,weather:'golden'}));");page=ctx.new_page();page.on('pageerror',lambda e:report['errors'].append(str(e)));page.on('console',lambda msg:report['errors'].append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.on('requestfailed',lambda r:report['networkFailures'].append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
   page.goto(f'{base}/ride.html?course=world&route={quote(meta["id"],safe="")}&audit=woodland&testTrainer=1&testPowerWatts=200&testCadence=85',wait_until='domcontentloaded',timeout=180000)
   deadline=time.monotonic()+180
   while not page.evaluate('!!window.__qaRoadSourceWitness&&!!window.__qaRoadSourceState&&!!window.__ICSA_BOOT?.firstFrameAt'):
    if report['errors']:raise RuntimeError('Fatal startup error: '+str(report['errors']))
    if time.monotonic()>deadline:raise RuntimeError('First-frame timeout')
    page.wait_for_timeout(1000)
   if not page.locator('#pedalStartNow').is_visible():page.locator('#routeStartAction').click()
   page.locator('#pedalStartNow').click();page.wait_for_function('!!window.icsaActivity&&!!window.__qaRoadSourceState().plan?.stream&&!window.__qaRoadSourceState().plan.pending',timeout=90000)
   initial=page.evaluate('window.__qaRoadSourceState()');report['initialMovingPlan']=initial
   assert initial['version']==meta['version'] and initial['route']==meta['id'] and initial['distance']==meta['distance'],'Exact route/release/distance mismatch'
   assert initial['plan']['key']==area_proof['plan']['key'],'Exact placement context (route/direction/season/laps) mismatch'
   if a.after_motion_m>0:page.wait_for_function('(m)=>window.__qaRoadSourceState().progress>=m',arg=initial['progress']+a.after_motion_m,timeout=120000)
   page.evaluate('window.icsaActivity.paused=true');page.wait_for_timeout(500);report['before']=page.evaluate('window.__qaRoadSourceState()');w=page.evaluate('(areas)=>window.__qaRoadSourceWitness(areas)',areas);report['roadWitness']=w;report['after']=page.evaluate('window.__qaRoadSourceState()')
   # Witnessing does not create, retire or remount placement owners.
   report['unchangedPlan']=report['before']['plan']['items']==report['after']['plan']['items'] and report['before']['plan']['decisions']==report['after']['plan']['decisions'];assert report['unchangedPlan'];assert not report['errors'];assert w['terrainComplete'] is False and w['staticComplete'] is False and w['placementReady'] is False
   print('ROAD WITNESS',w['requiredCount'],w['residentAtSnapshot'],w['sourceSlice']['complete'],w['sourceSlice']['digest'],w['unresolved'],'scratch',w['scratchParts'],w['scratchBytes'],w['elapsedMs'],flush=True);save();ctx.close();b.close()
 finally:save();server.shutdown()
if __name__=='__main__':main()
