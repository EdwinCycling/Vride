"""Local non-riding source QA; never launch production route or trainer."""
import argparse,pathlib,threading,functools,http.server,json
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser();p.add_argument('repo',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);p.add_argument('--intervals',nargs='+',default=['west','bend']);p.add_argument('--frames',type=int,default=7);p.add_argument('--tag',default='');args=p.parse_args();args.out.mkdir(parents=True,exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(args.repo)))as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright()as pw:
  browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--disable-dev-shm-usage']);report={}
  for interval in args.intervals:
   page=browser.new_page(viewport={'width':1200,'height':750},device_scale_factor=1);logs=[];poses=[];page.on('pageerror',lambda e:logs.append(str(e)));url=f'http://127.0.0.1:{server.server_port}/.vride-local/glandon-full-width-{interval}{args.tag}/index.html';page.goto(url,wait_until='networkidle',timeout=90000);page.wait_for_function('window.qaReady===true',timeout=90000);meta=page.evaluate('window.qa.meta');rays=page.evaluate('window.qa.rayContact()');count=meta['cameraCount'];step=max(1,round(count*.04));center=count//2;half=(args.frames-1)/2
   for rev in (False,True):
    for k in range(args.frames):
     index=max(1,min(count-2,round(center+(k-half)*step*(1 if not rev else -1))));pose=page.evaluate('([idx,rev])=>window.qa.pose(idx,rev)',[index,rev]);page.wait_for_timeout(100);name=f'{interval}-{"R" if rev else "F"}-{k}.png';page.screenshot(path=str(args.out/name),timeout=30000);pose['screenshot']=name;poses.append(pose)
   report[interval]={'meta':meta,'rays':rays,'errors':logs,'poses':poses,'verified':rays['road']['verified'] and rays['seam']['verified'] and not logs and len(poses)==2*args.frames and all(v['localGradePct']>0 if not v['reverse'] else v['localGradePct']<0 for v in poses)};page.close();(args.out/'browser-report.json').write_text(json.dumps(report,indent=2));print(interval,'frames',len(poses),'errors',logs,'verified',report[interval]['verified'],flush=True)
  browser.close()
 server.shutdown()
assert all(v['verified']for v in report.values())



