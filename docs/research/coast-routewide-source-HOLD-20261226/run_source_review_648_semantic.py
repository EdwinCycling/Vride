import functools,http.server,pathlib,threading,sys,json,time,statistics
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[2];out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
reports=json.load(open(out/"report.json")) if (out/"report.json").exists() else []; sourceStations=[32680.,32994.,33060.]
try:
 with sync_playwright() as pw:
  chrome=pathlib.Path('C:/Program Files/Google/Chrome/Application/chrome.exe')
  browser=pw.chromium.launch(headless=True,executable_path=str(chrome)if chrome.exists()else None,args=['--disable-background-networking','--disable-extensions','--no-default-browser-check','--disable-sync','--enable-unsafe-swiftshader'])
  for direction in ['F','R']:
   for mode in (['shrubs'] if len(sys.argv)>2 and sys.argv[2]=='shrubs' else ['prior','semantic']):
    page=browser.new_page(viewport={'width':1240,'height':820},device_scale_factor=1);page.set_default_timeout(120000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));start=time.monotonic()
    page.goto(f'http://127.0.0.1:{server.server_port}/.vride-local/coast-source-review-648-semantic/index.html?mode={mode}&dir={direction}',wait_until='domcontentloaded',timeout=120000)
    page.wait_for_function('window.qaCoastalSourceReview?.ready===true',timeout=180000)
    api=page.evaluate('()=>({stats:qaCoastalSourceReview.stats,course:qaCoastalSourceReview.course,reviewOnly:qaCoastalSourceReview.reviewOnly})')
    checks=[];ownership=[];poses=[]
    for j,s in enumerate(sourceStations):
     pose=page.evaluate('(s)=>qaCoastalSourceReview.sourcePose(s)',s);page.screenshot(path=str(out/f'{mode}-{direction}-{j}.png'));poses.append(pose);checks.append(page.evaluate('(m)=>qaCoastalSourceReview.raycastProbe(m)',pose['distance']));ownership.extend(page.evaluate('(s)=>qaCoastalSourceReview.ownershipProbe(s)',s));
    middle=poses[1];page.evaluate('(m)=>qaCoastalSourceReview.pose(m)',middle['distance']);bench=[page.evaluate('()=>qaCoastalSourceReview.benchmark()')for _ in range(3)];motion=[]
    for j in range(5):
     m=middle['distance']+j*.6;motion.append(page.evaluate('(m)=>qaCoastalSourceReview.pose(m)',m));page.screenshot(path=str(out/f'{mode}-{direction}-motion-{j}.png'))
    report={'mode':mode,'direction':direction,'api':api,'poses':poses,'raycasts':checks,'ownershipRaycasts':ownership,'motion':motion,'bench':bench,'elapsedSec':time.monotonic()-start,'pageErrors':errors};reports.append(report)
    (out/'report.json').write_text(json.dumps(reports,indent=2));print(mode,direction,'done',errors,'render triangles',[v['mesh']['triangles']for v in poses],'benchmark ms',[v['singleRenderAndFinishMs']for v in bench],flush=True)
    assert not errors and all(x['hit']and x['error']<=.002 for x in checks) and all(x['hit']and x['error']<=.002 for x in ownership)
    page.close()
  browser.close()
finally:server.shutdown()



