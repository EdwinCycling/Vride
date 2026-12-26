"""Offline Chrome smoke for generated climb list, HUD and actual climb-tracker wiring.
Uses a transient HTML instrumentation hook in the test context only. Synthetic
station/time inputs are discarded, no account, physical trainer, history or API.
"""
import functools, http.server, json, pathlib, threading, math, sys, re
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
class QuietServer(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):
   super().handle_error(request,address)

# Instrument only the offline served document; the app source remains unchanged.
PROBE=r'''
if(SIM_ROUTE&&testTrainerEnabled)window.__simClimbBrowserProbe=()=>{
 const original={activity:window.icsaActivity,elapsed:window.icsaElapsed,s:st.s};
 const gateList=warmupSelectedClimbs().map(c=>({name:c.name,direction:c.direction,category:c.category,status:c.categoryStatus,sourceKind:c.sourceKind,start:c.startMeters,end:c.summitMeters,length:c.lengthMeters,ascent:c.ascentMeters}));
 renderWarmupCockpit();
 const cards=[...document.querySelectorAll('#warmupClimbList > span')].map(e=>e.textContent);
 let seconds=0;
 const fake={climbResults:[]};
 const readHud=()=>({hidden:climbEventHud.panel.hidden,title:$('climbEventTitle').textContent,category:$('climbEventCategory').textContent,state:$('climbEventState').textContent,progress:$('climbEventProgress').style.width,active:document.body.classList.contains('climb-active'),power:$('climbEventPowerAvg').textContent});
 const tick=(station,force=true)=>{st.s=station;seconds+=2;updateSimulatedClimbDisplay(force);return readHud();};
 const reset=()=>{window.icsaActivity=null;updateSimulatedClimbDisplay(true);window.icsaActivity=fake;};
 let out;
 try {
  window.icsaElapsed=()=>seconds;reset();
  const c=real.climbs[0];
  const upcoming=tick(Math.max(0,c.startMeters-1));
  tick(c.summitMeters+1);const afterTeleport=fake.climbResults.length;
  reset();tick(Math.max(0,c.startMeters-1));const active=tick(c.startMeters+1);
  for(let d=c.startMeters+51;d<c.summitMeters;d+=50)tick(d,false);
  const complete=tick(Math.min(LEN,c.summitMeters+1));
  const afterFinish=fake.climbResults.length;
  tick(Math.min(LEN,c.summitMeters+2));const afterRepeat=fake.climbResults.length;
  const last=real.climbs.at(-1);
  reset();tick(Math.max(0,last.startMeters-1));tick(last.startMeters+1);
  for(let d=last.startMeters+51;d<last.summitMeters;d+=50)tick(d,false);
  const final=tick(Math.min(LEN,last.summitMeters+1));
  const records=fake.climbResults.map(c=>({name:c.name,category:c.category,status:c.categoryStatus,source:c.sourceKind,complete:c.complete,elapsed:c.elapsedSeconds,avgPower:c.averagePower,avgHeartRate:c.averageHeartRate,personalBest:c.personalBest,profileKey:c.profileKey}));
  out={gateList,cards,upcoming,active,complete,final,afterTeleport,afterFinish,afterRepeat,records};
 } finally {
  window.icsaActivity=null;updateSimulatedClimbDisplay(true);
  window.icsaElapsed=original.elapsed;window.icsaActivity=original.activity;st.s=original.s;
 }
 return out;
};
'''

def main():
 server=QuietServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8')
 match=re.search(r'<script type="module">([\s\S]*?)</script>',html); assert match
 instrumented=html[:match.end(1)]+PROBE+html[match.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline_only(route):
    url=route.request.url
    if not url.startswith(base+'/'): return route.abort()
    path=urlparse(url).path
    if path=='/ride.html': return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):
     return route.fulfill(status=200,content_type='text/javascript',body='// Offline route-engine harness: account integration deliberately absent.')
    if path.startswith('/api/'): return route.abort()
    return route.continue_()
   routes=[('sim-sellaronda-forward',['Passo Gardena','Passo Sella','Passo Pordoi','Passo Campolongo'],'forward'),('sim-sellaronda-reverse',['Passo Campolongo','Passo Pordoi','Passo Sella','Passo Gardena'],'reverse'),('sim-marmotte-glandon',['Col du Glandon','Col du Télégraphe','Col du Galibier','Alpe d’Huez'],'forward')]
   for route_id,names,direction in routes:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);page=ctx.new_page()
    errors=[];failed=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={route_id}&testTrainer=1',wait_until='domcontentloaded',timeout=120000)
    page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=120000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__simClimbBrowserProbe})');assert boot['probe']=='function' and not boot.get('failure'),{'route':route_id,'boot':boot,'errors':errors,'localFailures':failed}
    result=page.evaluate('window.__simClimbBrowserProbe()')
    assert [g['name'] for g in result['gateList']]==names,result
    assert all(g['direction']==direction and g['status']=='virtual' for g in result['gateList']),result
    assert len(result['cards'])==4 and all('virtual' in c.lower() or 'virtueel' in c.lower() for c in result['cards']),result
    assert result['upcoming']['title']==names[0] and not result['upcoming']['active'],result
    assert result['active']['title']==names[0] and result['active']['active'],result
    assert 'VIRTUAL' in result['active']['category'] or 'VIRTUELE' in result['active']['category'],result
    assert result['afterTeleport']==0 and result['afterFinish']==result['afterRepeat']==1,result
    assert result['complete']['progress']=='100%' and result['final']['progress']=='100%',result
    assert [r['name'] for r in result['records']]==[names[0],names[-1]],result
    assert all(r['complete'] and r['avgPower'] is None and r['avgHeartRate'] is None and r['elapsed']>0 and r['status']=='virtual' and r['source']=='terrain-derived-virtual' for r in result['records']),result
    assert not errors,errors
    print(json.dumps({'route':route_id,'browser':browser.version,'result':result,'pageErrors':errors},ensure_ascii=False),flush=True)
    page.close();ctx.close()
   browser.close()
 finally: server.shutdown()
if __name__=='__main__': main()
