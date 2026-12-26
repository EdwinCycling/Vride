"""Actual offline route-picker catalogue and climb-detail browser regression."""
import functools,http.server,json,pathlib,threading,sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
def main():
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT / 'output' / 'netlify-public')));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 expected=json.loads((ROOT/'assets/simulated-routes/climbs.json').read_text(encoding='utf-8'))['routes']
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block'); requests=[]
   def offline_only(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path;requests.append(path)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline route catalogue test: account deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   ctx.route('**/*',offline_only);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(f'{base}/ride.html?testTrainer=1&open=routes',wait_until='domcontentloaded',timeout=120000)
   page.locator('#routeLibraryDialog[open] .rl-card[data-rl-route="sim-sellaronda-forward"]').wait_for(timeout=120000)
   ids=['sim-sellaronda-forward','sim-sellaronda-reverse','sim-marmotte-glandon','sim-reverse-marmotte-glandon','sim-marmotte-croix','sim-reverse-marmotte-croix','sim-coast-hoeken-noordwijk']
   result=[]
   for rid in ids:
    card=page.locator(f'#routeLibraryDialog .rl-card[data-rl-route="{rid}"]').first; card.wait_for(); text=card.inner_text();card.click()
    detail=page.locator('#routeLibraryDialog .rl-detail');detail.wait_for(); segments=detail.locator('.rl-segment');gates=expected[rid]['climbs']
    assert segments.count()==len(gates),(rid,segments.all_text_contents(),gates)
    assert segments.locator('b').all_text_contents()==[c['name'] for c in gates]
    assert all(f"Virtuele cat. {g['category']}" in segments.nth(i).inner_text() for i,g in enumerate(gates))
    bands=detail.locator('.rl-chart rect[fill="#fb78412e"]');assert bands.count()==len(gates),(rid,bands.count())
    if gates:
     segments.first.click();assert segments.first.get_attribute('aria-pressed')=='true';assert detail.locator('.rl-chart rect[fill="#fb784196"]').count()==1
    else:assert 'Nog geen benoemde klimsegmenten beschikbaar' in detail.inner_text()
    result.append({'id':rid,'card':text,'gates':segments.all_text_contents(),'distanceEta':detail.locator('.rl-metrics').inner_text()});page.locator('#routeLibraryDialog [data-rl-action="back"]').click()
   assert requests.count('/assets/simulated-routes/climbs.json')==1,requests.count('/assets/simulated-routes/climbs.json')
   assert not any(p in requests for p in ['/assets/simulated-routes/coast.json','/assets/simulated-routes/france.json','/assets/simulated-routes/sellaronda.json']),requests
   assert not errors,errors
   print(json.dumps({'browser':browser.version,'results':result,'catalogueRequests':requests.count('/assets/simulated-routes/climbs.json'),'errors':errors},ensure_ascii=True),flush=True);ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
