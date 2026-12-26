"""Local-only smoke check for the shared virtual-route station map; no account or ride."""
import functools, http.server, json, pathlib, threading, math, sys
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

def main():
 server=QuietServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   # This harness checks only the unauthenticated 3D engine. Stub account/cloud
   # entrypoints in this ephemeral browser context, never in the application.
   # No auth cookies, storage, network calls or real trainer are used.
   def offline_only(route):
    url=route.request.url
    if not url.startswith(base+'/'): return route.abort()
    if urlparse(url).path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):
     return route.fulfill(status=200,content_type='text/javascript',body='// Offline route-engine harness: account integration deliberately absent.')
    return route.continue_()
   for route_id,probe in [('sim-sellaronda-forward',28200.2),('sim-sellaronda-reverse',23354.8),('sim-combo-marmotte-croix-huez',154762.8),('sim-coast-hoeken-noordwijk',12307.8),('sim-coast-noordwijk-hoeken',12505.7)]:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block')
    ctx.route('**/*',offline_only)
    page=ctx.new_page()
    errors=[]; failed=[]
    def onerror(e): errors.append(str(e))
    page.on('pageerror',onerror)
    page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={route_id}&testTrainer=1',wait_until='domcontentloaded',timeout=120000)
    print(json.dumps({'route':route_id,'loaded':page.url}),flush=True)
    page.wait_for_function('typeof window.vrideSimulatedStationQaAt === "function" || !!window.__ICSA_BOOT?.failure',timeout=90000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.vrideSimulatedStationQaAt})')
    assert boot['probe']=='function',{'route':route_id,'boot':boot,'pageErrors':errors,'localFailures':failed}
    result=page.evaluate('d=>{const p=window.vrideSimulatedStationQaAt(d),f=window.vrideSimulatedStationQaAt;return [f(0),p,f(p.lengthM)]}',probe)
    for r in result:
     assert abs(r['station']-r['inverseStation'])<1e-6,r
     assert r['contactXYZ'] is not None,r
     assert abs(r['xyz'][1]-r['elevationM'])<1e-6,r
     assert abs(r['contactXYZ'][1]-r['xyz'][1])<.001,r
     assert math.dist((r['contactXYZ'][0],r['contactXYZ'][2]),(r['xyz'][0],r['xyz'][2]))<3.6,r
    if route_id=='sim-combo-marmotte-croix-huez': assert result[1]['rawGrade']<-7,result[1]
    print(json.dumps({'route':route_id,'browser':browser.version,'probes':result,'pageErrors':errors}),flush=True)
    assert not errors,errors
    page.remove_listener('pageerror',onerror)
    page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=90000)
    assert not page.evaluate('window.__ICSA_BOOT?.failure || null'),route_id
    page.close()
    ctx.close()
   browser.close()
 finally: server.shutdown()
if __name__=='__main__': main()
