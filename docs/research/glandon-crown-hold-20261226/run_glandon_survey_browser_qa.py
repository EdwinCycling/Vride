import pathlib,threading,functools,http.server,json,time
from playwright.sync_api import sync_playwright
r=pathlib.Path('.').resolve();repo=r.parent/'vride-glandon-source-visual-20261226';out=r/'glandon-survey-browser-proof';out.mkdir(exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(repo))) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/.vride-local/glandon-survey-proof/index.html'; logs=[];poses=[]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1200,'height':750},device_scale_factor=1);page.on('pageerror',lambda e:logs.append(str(e)));page.goto(url,wait_until='networkidle',timeout=90000);page.wait_for_function('window.qaReady===true',timeout=90000);meta=page.evaluate('window.qa.meta'); count=meta['camCount'];
  for rev in [False,True]:
   for k in range(7):
    idx=round(count*.45)+k*(1 if not rev else -1);pose=page.evaluate('([idx,rev])=>window.qa.pose(idx,rev)',[idx,rev]);page.wait_for_timeout(100);name=f'{"R" if rev else "F"}-{k}.png';page.screenshot(path=str(out/name),timeout=30000);pose['screenshot']=name;poses.append(pose)
  browser.close()
 report=dict(meta=meta,errors=logs,poses=poses,verified=not logs and len(poses)==14,source='Dedicated local QA proof, not production browser/runtime riding');(out/'browser-report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items()if k!='poses'},indent=2));print('F/R frames',len(poses),'grades',poses[0]['localGradePct'],poses[-1]['localGradePct'])
 server.shutdown()
