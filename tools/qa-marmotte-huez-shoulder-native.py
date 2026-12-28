"""Synthetic offline native Huez shoulder support on complete single-pass Marmottes."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,time,runpy
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
common=runpy.run_path(str(ROOT/'tools/qa-d1091-native.py'))
Quiet,Server=common['Quiet'],common['Server']
AUDIT=r'''
window.__marmotteShoulderAudit=()=>{const ray=new THREE.Raycaster(),meshes=[];scene.traverse(o=>{if(o.isMesh&&(o.name==='Virtual derived downhill shoulder fill'||o.name==='Virtual road embankment'))meshes.push(o);});const fills=meshes.filter(o=>o.name==='Virtual derived downhill shoulder fill'),lane={count:0,missing:0,buried:0,intrusion:0,error:0},roots={count:0,misses:0,maxError:0},cam=camera.position;
 for(let t=st.s-20;t<=st.s+20;t+=5)for(const d of [-3.35,-2.4,0,2.4,3.35]){lane.count++;const q=sampleRoadContact(t,d,{});if(!q){lane.missing++;continue;}ray.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));ray.near=0;ray.far=20;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0],u=ray.intersectObjects(meshes,false)[0];if(!h)lane.missing++;else lane.error=Math.max(lane.error,Math.abs(10-h.distance));if(g&&g.distance<9.9)lane.buried++;if(u&&u.distance<9.9)lane.intrusion++;}
 for(const o of fills){const a=o.geometry.attributes.position;for(let i=0;i<a.count;i++){if(roots.count>=100)break;const x=a.getX(i),y=a.getY(i),z=a.getZ(i);if(Math.hypot(x-cam.x,z-cam.z)>280||Math.abs(y-meshH(x,z)-.025)>.06)continue;roots.count++;ray.set(new V3(x,y+3,z),new V3(0,-1,0));ray.far=6;const h=ray.intersectObject(terrain,true)[0];if(!h)roots.misses++;else roots.maxError=Math.max(roots.maxError,Math.abs(h.point.y-y+.025));}}
 const q=window.__lpAudit();delete q.png;return {lane,roots,fillMeshes:fills.length,fillTriangles:fills.reduce((n,o)=>n+o.geometry.attributes.position.count/3,0),supportMeshes:meshes.length-fills.length,rendererCounters:{draw:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries},scope:JSON.parse(document.documentElement.dataset.marmotteHuezSideFill??'null'),base:q};};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);p.add_argument('--variant',choices=['glandon','croix'],required=True);p.add_argument('--mode',choices=['baseline','candidate'],default='candidate');p.add_argument('--detail',type=int,default=75);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=common['prepare']().replace('window.__lpWarm=12','window.__lpWarm=80');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+AUDIT+html[m.end(1):];route=('sim-' if a.direction=='F' else 'sim-reverse-')+'marmotte-'+a.variant;length=175236.21 if a.variant=='glandon' else 177954.48;offset=0 if a.variant=='glandon' else 2718.27;poses=[162682.78914981516+offset,167590+offset];poses=poses if a.direction=='F' else [length-x for x in poses]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';proof={'route':route,'mode':a.mode,'detail':a.detail,'poses':{},'errors':[]}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer']);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block')
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   ctx.route('**/*',offline);ctx.add_init_script('window.__lpNormal=true;window.__lpChristmas=false;localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+',startWhenPedaling:false}));');page=ctx.new_page();err=proof['errors'];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda m:err.append(m.text) if m.type=='error' and ('Shader Error' in m.text or 'WebGLProgram' in m.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1'+('&qaMarmotteHuezShoulder=off' if a.mode=='baseline' else ''),wait_until='domcontentloaded',timeout=120000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=90000);proof['boot']=round(time.monotonic()-boot,2);print('boot',proof['boot'],err,flush=True)
   for pose in poses:
    page.evaluate('s=>window.__lpSeek(s)',pose);page.wait_for_function('window.__lpFrames.length>=160',timeout=90000);frames=page.evaluate('window.__lpFrames');d=sorted(b-a for a,b in zip(frames,frames[1:]));q=page.evaluate('window.__marmotteShoulderAudit()');q['p95ms']=d[int(.95*(len(d)-1))];png=page.evaluate('window.__lpScreenshot');(a.out/f'{pose:.3f}.png').write_bytes(base64.b64decode(png.split(',',1)[1]));proof['poses'][str(pose)]=q;print('pose',pose,'scope',q['scope'],'lane',q['lane'],'roots',q['roots'],'p95',q['p95ms'],flush=True)
    assert q['base']['ownerProof'] and q['base']['renderer'].find('NVIDIA')>=0 and not q['base']['lost'] and not err;assert bool(q['scope'])==(a.mode=='candidate');assert q['lane']['missing']==q['lane']['buried']==q['lane']['intrusion']==0;assert q['lane']['error']<.15;assert all(r.get('bikeFit') and not r['buried'] for r in q['base']['roadRays']);(a.out/'proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
   if a.mode=='candidate':
    start=poses[1]-35;page.evaluate('s=>window.__lpStart(s)',start);page.wait_for_function('m=>window.__lpMotion?.at(-1)?.s>=m',arg=start+70,timeout=90000);trace=page.evaluate('window.__lpStop()');proof['motion']=trace;assert all(r['contact'] for r in trace) and not err;print('motion',len(trace),flush=True);(a.out/'proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
   ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
