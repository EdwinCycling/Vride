"""Synthetic local Galibier terrain A/B; no account or external APIs."""
import argparse,base64,functools,json,pathlib,threading,time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from importlib.machinery import SourceFileLoader
ROOT=pathlib.Path(__file__).resolve().parents[1];h=SourceFileLoader('native_d1091',str(ROOT/'tools/qa-d1091-native.py')).load_module()
a=argparse.ArgumentParser();a.add_argument('--out',type=pathlib.Path,required=True);a.add_argument('--direction',choices=['F','R'],required=True);a.add_argument('--detail',type=int,default=100);a.add_argument('--quick',action='store_true');a.add_argument('--perf-single',action='store_true');a.add_argument('--mode',choices=['baseline','candidate','both','abba'],default='both');o=a.parse_args();o.out.mkdir(parents=True,exist_ok=True)
route='sim-galibier-north-'+('forward' if o.direction=='F' else 'reverse');html=h.prepare().replace('window.__lpSeek=s=>', '''window.__galPositions=()=>{const targets=[[13924,11313],[13935,11377.7],[13951,11379]],out=[];for(const [x,z] of targets){let best=Infinity,station=0;for(let s=0;s<LEN;s+=20){const pose=at(s,mkPose()),d=Math.hypot(pose.p.x-x,pose.p.z-z);if(d<best){best=d;station=s;}}out.push({station,best});}return out;};window.__galGroundRays=()=>{const ray=new THREE.Raycaster(),out=[];if(!galibierShelfPlan)return out;for(const c of galibierShelfPlan.cells.values())for(let u=.04;u<1;u+=.05)for(let v=.04;v<1;v+=.05){const x=c.x+u*TC,z=c.z+v*TC,near=simulatedRoadIndex.nearest(x,z,100);if(near&&near.d<22)continue;const y=meshH(x,z);ray.set(new V3(x,y+5,z),new V3(0,-1,0));ray.far=10;const hits=ray.intersectObject(terrain,true);out.push({x,z,error:hits.length?Math.min(...hits.map(h=>Math.abs(h.point.y-y))):null,duplicate:new Set(hits.map(h=>h.point.y.toFixed(5))).size>1});}return out;};window.__lpSeek=s=>''',1)
server=h.Server(('127.0.0.1',0),functools.partial(h.Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer']);proof={}
  def offline(r):
   url=r.request.url
   if not url.startswith(base+'/'):return r.abort()
   path=urlparse(url).path
   if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
   if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source QA.')
   if path.startswith('/api/'):return r.abort()
   return r.continue_()
  for run,mode in enumerate(['baseline','candidate','candidate','baseline'] if o.mode=='abba' else ['baseline','candidate'] if o.mode=='both' else [o.mode]):
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('window.__lpNormal=true;window.__lpChristmas=false;localStorage.setItem("vride-settings-v1",JSON.stringify({startWhenPedaling:false,graphicsDetail:'+str(o.detail)+'}));');p=ctx.new_page();err=[];p.on('pageerror',lambda e:err.append(str(e)));p.on('console',lambda m:err.append(m.text) if m.type=='error' and ('Shader Error' in m.text or 'WebGLProgram' in m.text) else None)
   boot=time.monotonic();p.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1'+('&qaGalibierShelf=1' if mode=='candidate' else '&qaGalibierShelf=off'),wait_until='domcontentloaded',timeout=120000);p.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=120000);source=p.evaluate('window.vrideGalibierShelfQa?.()??null');assert bool(source)==(mode=='candidate'),source;print('BOOT',route,mode,round(time.monotonic()-boot,2),source and source['stats'],flush=True)
   if mode=='candidate':
    toes=p.evaluate('window.vrideGalibierShelfToesQa?.()??[]');assert len(toes)==2,toes;print('TOES',toes,flush=True)
   points=p.evaluate('window.__galPositions()');print(points,flush=True);key=f'{run}-{mode}' if o.mode=='abba' else mode;proof[key]={'route':route,'source':source,'points':points,'poses':{},'errors':err}
   for i,q in enumerate(points):
    if o.perf_single and i!=1:continue
    p.evaluate('([s,w])=>{window.__lpSeek(s);window.__lpWarm=w;}',[q['station'],15 if o.quick else 65]);p.wait_for_function('window.__lpFrames.length>=160' if i==1 and not o.quick else 'window.__lpFrames.length>=22',timeout=90000);r=p.evaluate('window.__lpAudit()');frames=p.evaluate('window.__lpFrames');dt=sorted(b-a for a,b in zip(frames,frames[1:]));r['p95ms']=dt[int(.95*(len(dt)-1))];(o.out/f'{o.direction}-{o.detail}-{key}-{i}.png').write_bytes(base64.b64decode(r.pop('png').split(',',1)[1]));assert 'NVIDIA' in r['renderer'] and not r['lost'] and not err,err;assert all(a.get('error') is not None and a['error']<.15 and not a['buried'] and a['bikeFit'] for a in r['roadRays']),r['roadRays'];proof[key]['poses'][str(i)]=r;print(i,mode,'p95',r['p95ms'],'source',bool(source),'grade',r['grade'],flush=True)
   if o.perf_single and mode=='baseline' and r['p95ms']>35:raise RuntimeError('Baseline machine not quiet; stopping pacing benchmark')
   proof[key]['sourceGroundRays']=rays=p.evaluate('window.__galGroundRays()');assert not rays or (len(rays)>100 and all(q['error'] is not None and q['error']<.002 and not q['duplicate'] for q in rays)),[q for q in rays if q['error'] is None or q['error']>=.002 or q['duplicate']];(o.out/f'{o.direction}-{o.detail}-proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8');ctx.close()
  if o.mode=='both':
   for i,a in proof['baseline']['poses'].items():
    b=proof['candidate']['poses'][i]
    for key in ('xyz','sourceY','grade','roadRays','length','ascent'):assert a[key]==b[key],key
  browser.close()
finally:server.shutdown()
