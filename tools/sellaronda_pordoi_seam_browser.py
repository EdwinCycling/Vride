"""Loopback-only Three diagnostic. No production app/route or user tabs."""
import argparse,functools,http.server,json,pathlib,threading,hashlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass

def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start(); errors=[]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']);browser_version=browser.version;page=browser.new_page(viewport={'width':1360,'height':900});page.on('pageerror',lambda e:errors.append(str(e)));page.goto(f'http://127.0.0.1:{server.server_port}/docs/route-candidates/pordoi-native-seam-diagnostic.html',wait_until='networkidle');page.wait_for_function('window.qa !== undefined',timeout=20000);stats=page.evaluate('window.qa.stats'); probes=page.evaluate('window.qa.contactProbe()'); assert all(p['terrainHits']==0 and p['roadHits']>=1 and p['roadErrorM']<.0002 for p in probes),probes; stats['nativeContactProbes']=probes; print('stats',json.dumps(stats),flush=True);
   for name,s,d in [('forward-entry',31420,1),('forward-hairpin',31610,1),('reverse-hairpin',31610,-1),('reverse-entry',32170,-1),('held-link',31441,1)]:
    page.evaluate('([s,d])=>window.qa.view(s,d)',[s,d]);page.screenshot(path=str(a.out/(name+'.png')));print('screenshot',name,flush=True)
   page.evaluate('window.qa.view(31420,1,true)');page.screenshot(path=str(a.out/'forward-contact-markers.png'));page.evaluate('window.qa.over()');page.screenshot(path=str(a.out/'overview.png'));browser.close();assert not errors,errors; (a.out/'diagnostic-stats.json').write_text(json.dumps({'status':'local-render-only-visual-hold','browserVersion':browser_version,'threeVersion':'0.160.0','errors':errors,'stats':stats,'screenshots':{f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(a.out.glob('*.png'))}},indent=2)); assert stats['sourceCells']==371970 and stats['comparisonSamples']==2433 and stats['missingComparisonSamples']==0
 finally:server.shutdown()
if __name__=='__main__':main()
