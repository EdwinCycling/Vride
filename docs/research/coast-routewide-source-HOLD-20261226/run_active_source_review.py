import functools,http.server,pathlib,threading,sys,json,time,base64
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[2];out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
reports=[]
try:
 with sync_playwright() as pw:
  chrome=pathlib.Path('C:/Program Files/Google/Chrome/Application/chrome.exe')
  browser=pw.chromium.launch(headless=True,executable_path=str(chrome)if chrome.exists()else None,args=['--disable-background-networking','--disable-extensions','--no-default-browser-check','--disable-sync','--enable-unsafe-swiftshader'])
  for section,sourceStations in [('westland',[2850,3150,3450]),('dune',[30640,30790,30920])]:
   for direction in ['F','R']:
    page=browser.new_page(viewport={'width':1240,'height':820},device_scale_factor=1)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/.vride-local/coast-source-review/index.html?section={section}&dir={direction}',wait_until='domcontentloaded',timeout=120000)
    page.wait_for_function('window.qaCoastalSourceReview?.ready===true',timeout=120000)
    api=page.evaluate('()=>({stats:qaCoastalSourceReview.stats,course:qaCoastalSourceReview.course,reviewOnly:qaCoastalSourceReview.reviewOnly})')
    checks=[];poses=[]
    for j,s in enumerate(sourceStations):
     pose=page.evaluate('(s)=>qaCoastalSourceReview.sourcePose(s)',s);page.screenshot(path=str(out/f'{section}-{direction}-{j}.png'));poses.append(pose);checks.append(page.evaluate('(m)=>qaCoastalSourceReview.raycastProbe(m)',pose['distance']))
    pose=poses[1]
    # Adjacent source motion poses at 6 m/s (0.6m/0.1s) using same exact engine contact.
    for j in range(5):
     m=pose['distance']+j*.6;page.evaluate('(m)=>qaCoastalSourceReview.pose(m)',m);page.screenshot(path=str(out/f'{section}-{direction}-motion-{j}.png'))
    report={'section':section,'direction':direction,'api':api,'poses':poses,'raycasts':checks,'pageErrors':errors};reports.append(report)
    (out/'report.json').write_text(json.dumps(reports,indent=2));print(section,direction,'done',errors,flush=True)
    page.close()
  browser.close()
finally:server.shutdown()
