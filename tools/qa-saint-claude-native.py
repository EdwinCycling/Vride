"""Offline native actual road F/R Saint-Claude source landmark A/B, no trainer/cloud writes."""
import argparse,base64,functools,json,pathlib,re,threading,time,runpy
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1];common=runpy.run_path(str(ROOT/'tools/qa-d1091-native.py'));Quiet,Server=common['Quiet'],common['Server']
AUDIT=r"""
window.__saintAudit=()=>{const q=window.__saintQa,b=q?.b,group=scene.getObjectByName('Église Saint-Claude de la Tête des Sables — source-aligned representative landmark'),ray=new THREE.Raycaster(),down=new V3(0,-1,0),foundation={tested:0,missing:0,error:0},lane={tested:0,intrusion:0};if(!b)return null;for(const [x,z,y] of b.support.filter((_,i)=>i%4===0)){ray.set(new V3(x,y+15,z),down);ray.far=30;const h=ray.intersectObject(terrain,true);foundation.tested++;if(!h.length)foundation.missing++;else foundation.error=Math.max(foundation.error,Math.min(...h.map(a=>Math.abs(a.point.y-y))));}for(let s=st.s-35;s<=st.s+35;s+=5)for(const d of [-3.35,0,3.35]){const p=sampleRoadContact(s,d,{});if(!p)continue;lane.tested++;ray.set(new V3(p.x,p.y+35,p.z),down);ray.far=70;if(group&&ray.intersectObject(group,true).length)lane.intrusion++;}const count=group?.children.length??0,box=group?new THREE.Box3().setFromObject(group):null,center=new V3(b.center[0],b.base+8,b.center[1]).project(camera),spire=new V3(b.center[0],b.base+20.609,b.center[1]).project(camera),base=window.__lpAudit();delete base.png;return {foundation,lane,count,box:box?{min:box.min.toArray(),max:box.max.toArray()}:null,center:center.toArray(),spire:spire.toArray(),baseY:b.base,footprintRoadM:b.minRoad,stats:q.mount.stats.saintClaude??null,allVillageStats:q.mount.stats,base};};
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',choices=['sim-marmotte-glandon','sim-reverse-marmotte-glandon','sim-marmotte-croix','sim-reverse-marmotte-croix'],required=True);p.add_argument('--mode',choices=['baseline','candidate'],required=True);p.add_argument('--detail',type=int,default=75);p.add_argument('--quick',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=common['prepare']().replace('window.__lpWarm=12','window.__lpWarm=80');mark='  updateSimulatedScenery=(x,z,time=0,station=0,dx=1,dz=0)=>';assert html.count(mark)==1;html=html.replace(mark,"if(testTrainerEnabled&&franceWestVillage)window.__saintQa={b:franceWestVillagePlan.buildings.find(b=>b.id==='BATIMENT0000000349131051'),mount:franceWestVillage};\n"+mark,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+AUDIT+html[m.end(1):];L=175236.21 if 'glandon' in a.route else 177954.48;poses=[4585,4603,4620] if not a.route.startswith('sim-reverse-') else [L-4700,L-4670,L-4650];poses=poses[1:2] if a.quick else poses
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';proof={'route':a.route,'mode':a.mode,'detail':a.detail,'poses':{},'errors':[]}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer']);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block')
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source landmark QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   ctx.route('**/*',offline);ctx.add_init_script('window.__lpNormal=true;window.__lpChristmas=false;localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+',startWhenPedaling:false,rideTimeMode:"noon"}));');page=ctx.new_page();err=proof['errors'];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda m:err.append(m.text) if m.type=='error' and ('Shader Error' in m.text or 'WebGLProgram' in m.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1'+('&qaSaintClaude=1' if a.mode=='candidate' else ''),wait_until='domcontentloaded',timeout=120000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=90000);proof['boot']=round(time.monotonic()-boot,2);print('boot',proof['boot'],err,flush=True)
   for pose in poses:
    page.evaluate('s=>window.__lpSeek(s)',pose);page.wait_for_function('window.__lpFrames.length>=160',timeout=90000);frames=page.evaluate('window.__lpFrames');d=sorted(b-a for a,b in zip(frames,frames[1:]));q=page.evaluate('window.__saintAudit()');assert q,err;q['p95ms']=d[int(.95*(len(d)-1))];png=page.evaluate('window.__lpScreenshot');(a.out/f'{pose:.3f}.png').write_bytes(base64.b64decode(png.split(',',1)[1]));proof['poses'][str(pose)]=q;print('pose',pose,'stats',q['stats'],'ground',q['foundation'],'lane',q['lane'],'center',q['center'],'p95',q['p95ms'],flush=True)
    assert bool(q['stats'])==(a.mode=='candidate') and not err and not q['base']['lost'] and 'NVIDIA' in q['base']['renderer'];assert q['foundation']['tested']>0 and q['foundation']['missing']==0 and q['foundation']['error']<.02 and q['lane']['intrusion']==0;assert all(r.get('bikeFit') and not r['buried'] for r in q['base']['roadRays']);(a.out/'proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
   ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
