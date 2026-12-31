"""QA-only source-high tree presentation on exact selective .26. No ride/asset source mutation."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,tempfile,subprocess,math
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
# .24 previously reviewed prototype tree placement source; use its exact geometry
# and source owner gate only in the isolated QA browser response. Production .26
# shared scenery remains untouched. The file was restored byte-for-byte in .25.
def qa_assets(root,html):
 src=subprocess.check_output(['git','show','1735a846:assets/simulated-scenery.mjs'],cwd=root).decode('utf-8')
 current=subprocess.check_output(['git','show','60103637:assets/simulated-scenery.mjs'],cwd=root)
 assert (root/'assets/simulated-scenery.mjs').read_bytes().replace(b'\r\n',b'\n')==current.replace(b'\r\n',b'\n'),'shared scenery drift, re-review before QA'
 src="import {attachSourceHighTreeFade} from './source-high-tree-presentation.mjs';\n"+src
 src=src.replace('mesh.userData.sceneryType=type;', "mesh.userData.sceneryType=type;const sourceIndices=items.flatMap((p,i)=>p.sourceId?[i]:[]),sourceFade=sourceIndices.length?attachSourceHighTreeFade(THREE,mesh,sourceIndices):null;if(sourceFade)addEventListener('pagehide',e=>{if(!e.persisted)sourceFade.dispose();});")
 src=src.replace("sourceKind:pine?'exact-pine':'exact-broadleaf',tint:[p.tint,p.tint,p.tint]", "sourceKind:pine?'exact-pine':'exact-broadleaf',tint:[p.tint,p.tint,p.tint],...(p.sourceId?{owner:p.sourceId,minDetail:80,presentation:sourceFade.presentation(i)}:{})")
 src=src.replace('mesh.setMatrixAt(i,dummy.matrix);tint.setRGB', "mesh.setMatrixAt(i,dummy.matrix);if(p.sourceId){(window.__sourceHighProxyRows??=[]).push({id:p.sourceId,mesh,index:i,original:(()=>{const m=new THREE.Matrix4();mesh.getMatrixAt(i,m);return m.elements.slice();})(),fade:sourceFade});}tint.setRGB")
 assert 'presentation:sourceFade.presentation(i)' in src and 'window.__sourceHighProxyRows' in src
 old='  const landscape=scenery.mountSimulatedScenery';assert html.count(old)==1
 html=html.replace(old,"  const kijkduinLocalTrees=coastKijkduinLocalModule?.planCoastKijkduinLocalTrees({source:coastKijkduinLocalSource,nearest:index.nearest,ground:meshH,clearance:outsideCut,excluded:(x,z)=>cityExcludes(x,z)||!!harbourPlan?.excludes(x,z)||!!coastFurniturePlan?.excludes(x,z,.8)||!!coastBoardsPlan?.excludes(x,z,.3)})??null;\n  const approvedKijkduinTrees=new Set(['G0518.5e0cd1eee14a47dd94b1362add76ca45','G0518.fcb8ea54dc33b4fae0402a0a313c2f1b','G0518.fcb8ea54dc34b4fae0402a0a313c2f1b','G0518.fcb8ea54df7ab4fae0402a0a313c2f1b','G0518.fcb8ea54df7bb4fae0402a0a313c2f1b','G0518.fcb8ea54df7db4fae0402a0a313c2f1b','G0518.fcb8ea54df7fb4fae0402a0a313c2f1b','G0518.fcb8ea54df82b4fae0402a0a313c2f1b','G0518.fcb8ea54df83b4fae0402a0a313c2f1b']);if(kijkduinLocalTrees)kijkduinLocalTrees.trees=kijkduinLocalTrees.trees.filter(t=>approvedKijkduinTrees.has(t.id));\n"+old)
 html=html.replace('coastLowPlants:coastHabitatPlantsPlan?.plants,sourceTreeCoverage:', 'coastLowPlants:coastHabitatPlantsPlan?.plants,coastSourceTrees:kijkduinLocalTrees?.trees,coastSourceTreeClass:coastKijkduinLocalSource?.at,sourceTreeCoverage:')
 html=html.replace('treePlan:{hold:true,count:0,reason:"shared tree visual quality"},treeOwners:[],sourceTrees:[]','treePlan:kijkduinLocalTrees?.stats,treeOwners:landscape.auditHabitats().filter(t=>t.sourceId),sourceTrees:kijkduinLocalTrees?.trees')
 assert 'treeOwners:landscape.auditHabitats()' in html and 'coastSourceTrees:kijkduinLocalTrees' in html
 return html,src

class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r'''
if(SIM_COAST&&testTrainerEnabled)window.__kijkduinLocalNativeProbe=(offset,detail=null)=>{
 const qa=window.vrideKijkduinLocalContextQa?.(),furniture=window.vrideCoastFurnitureQa?.(),gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),rendererName=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
 if(gl.isContextLost()||/swiftshader|software/i.test(rendererName))throw Error('Native hardware renderer unavailable');
 const ox=real.terrainOriginEPSG28992[0],oz=real.terrainOriginEPSG28992[1],x=74318.30-ox,z=oz-453060.36;let best=Infinity,anchor=0;
 for(let i=0;i<real.road.length;i++){const p=real.road[i],d=Math.hypot(p[0]-x,p[2]-z);if(d<best){best=d;anchor=real.stations.stationAtRow(i);}}
 const s=anchor+offset,oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{const p=at(s,mkPose()),ahead=at(s+18,mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);if(detail!==null)nearTreeLOD.setDetail(detail,{treeShadowsEnabled:activeGraphicsProfile.treeShadowsEnabled,composerEnabled:activeGraphicsProfile.composerEnabled});nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);const ray=new THREE.Raycaster(),down=new V3(0,-1,0),cast=(x,y,z,mesh)=>{ray.set(new V3(x,y+15,z),down);ray.near=0;ray.far=100;return ray.intersectObject(mesh,true)[0]?.point.y??null;};
 const rows=[];for(let t=s-15;t<=s+45;t+=3)for(const lane of [-1,0,1]){const a=sampleRoadContact(t,lane,{});if(!a){rows.push({station:t,lane,missing:true});continue;}rows.push({station:t,lane,x:a.x,y:a.y,z:a.z,road:cast(a.x,a.y,a.z,road),land:cast(a.x,a.y,a.z,terrain),terrain:meshH(a.x,a.z)});}
 let supports=[],treeRoots=[],projected=0,treeProjected=0,triangles=0,batches=0;
 if(qa){const group=scene.getObjectByName('Kijkduin BGT/AHN6 local context');if(!group?.visible)throw Error('Local city group not visible');group.traverse(m=>{if(m.isMesh){batches++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
  for(const b of qa.buildings){for(let i=0;i<b.supports.length;i+=Math.max(1,Math.floor(b.supports.length/12))){const [x,z,h,top]=b.supports[i];supports.push({id:b.id,x,z,h,top,actual:cast(x,h,z,terrain)});}const x=(b.box.x0+b.box.x1)/2,z=(b.box.z0+b.box.z1)/2,v=new V3(x,meshH(x,z)+3,z).project(camera);if(Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02&&v.z>=-1&&v.z<=1)projected++;}
  for(const b of qa.treeOwners){const v=new V3(b.x,b.y+b.height*.5,b.z).project(camera);if(Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02&&v.z>=-1&&v.z<=1)treeProjected++;treeRoots.push({...b,actual:cast(b.x,b.y,b.z,terrain)});}
 }
 const treeLOD=nearTreeLOD.probe(camera.position.x,camera.position.z,175).filter(p=>p.sourceHigh),proxyRows=(window.__sourceHighProxyRows??[]).map(p=>{const matrix=new THREE.Matrix4();p.mesh.getMatrixAt(p.index,matrix);return {id:p.id,fade:p.fade.fadeAt(p.index),matrix:matrix.elements.slice(),original:p.original};});const start=performance.now();if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const frameSubmitMs=performance.now()-start;
 return {offset,station:s,anchor,camera:camera.position.toArray(),version:window.VRIDE_VERSION,renderer:rendererName,lost:gl.isContextLost(),composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,rows,supports,treeRoots,projected,treeProjected,triangles,batches,frameSubmitMs,treeLOD,nearTreeStats:nearTreeLOD.stats(),proxyRows,qa:qa?{material:qa.material,city:qa.city,treePlan:qa.treePlan,sourceAtColumn:qa.sourceAtColumn}:null,furniture:furniture.items.map(({id,type,x,y,z,yaw,sourceRD})=>({id,type,x,y,z,yaw,sourceRD})),frame:renderer.domElement.toDataURL('image/png')};
 }finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R','both'],default='both');p.add_argument('--native',action='store_true');p.add_argument('--resume-baseline',action='store_true');p.add_argument('--validate-only',action='store_true');a=p.parse_args();root=a.root.resolve()
 html=(root/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m and 'window.vrideKijkduinLocalContextQa' in html;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];candidateHtml,candidateScenery=qa_assets(root,instrumented)
 if a.validate_only:
  with tempfile.TemporaryDirectory() as d:
   c=pathlib.Path(d)/'check.mjs';c.write_text(m.group(1)+PROBE,encoding='utf-8');subprocess.run(['node','--check',str(c)],check=True);c.write_text(re.search(r'<script type="module">([\s\S]*?)</script>',candidateHtml).group(1),encoding='utf-8');subprocess.run(['node','--check',str(c)],check=True);c.write_text(candidateScenery,encoding='utf-8');subprocess.run(['node','--check',str(c)],check=True)
  print('Native instrumented syntax PASS; no GPU');return
 if not a.native:raise RuntimeError('Explicit --native requires GPU owner permission')
 a.out.mkdir(parents=True,exist_ok=True);server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=candidateHtml if mode=='candidate' else instrumented)
    if path=='/assets/simulated-scenery.mjs' and mode=='candidate':return route.fulfill(status=200,content_type='text/javascript',body=candidateScenery)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline local coast QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for direction,route in [('F','sim-coast-hoeken-noordwijk'),('R','sim-coast-noordwijk-hoeken')]:
    if a.direction not in (direction,'both'):continue
    proof=a.out/f'{direction}-proof.json';report=json.loads(proof.read_text()) if a.resume_baseline and proof.exists() else {}
    for mode in ('baseline','candidate'):
     if mode=='baseline' and len(report.get('baseline',[]))==4:print('Reusing exact captured baseline',direction,flush=True);continue
     print('Loading',direction,mode,flush=True);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
     page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000);page.wait_for_function('typeof window.__kijkduinLocalNativeProbe==="function" && !!window.vrideCoastFurnitureQa?.()',timeout=180000)
     report[mode]=[]
     for off in (-75,-30,-7,35):
      r=page.evaluate('v=>window.__kijkduinLocalNativeProbe(v)',off);assert r,err;
      if mode=='candidate' and ((direction=='F' and off==-7) or (direction=='R' and off==-75)):
       for _ in range(12):
        if any(x['fade']>=.98 for x in r['proxyRows']):break
        page.wait_for_timeout(300);r=page.evaluate('v=>window.__kijkduinLocalNativeProbe(v)',off)
       assert any(x['fade']>=.98 for x in r['proxyRows']),r['proxyRows']
      uri=r.pop('frame');(a.out/f'{direction}-{mode}-{off}.png').write_bytes(base64.b64decode(uri.split(',',1)[1]));assert r['composer'] and not r['lost'];bad=[x for x in r['rows'] if x.get('missing') or x['road'] is None or abs(x['road']-x['y'])>=.1 or x['terrain']-x['y']>=.15];r['roadFailures']=bad;print(json.dumps({'roadFailures':len(bad),'sample':bad[:2]}),flush=True) if bad else None;
      assert r['qa'] and r['qa']['city']['mountedBuildings']==20 and r['qa']['city']['minRoadM']>=10 and r['qa']['sourceAtColumn']==5
      assert r['supports'] and all(x['actual'] is not None and abs(x['actual']-x['h'])<.1 and x['top']>=x['h']-.001 for x in r['supports'])
      if mode=='candidate':
       assert r['nearTreeStats']['active']<=20 and r['nearTreeStats']['triangles']<=180000;assert len(r['treeRoots'])==9 and len(r['proxyRows'])==9 and all(x['actual'] is not None and abs(x['actual']-x['y'])<.1 for x in r['treeRoots']);assert all(x['matrix']==x['original'] for x in r['proxyRows'])
      else:assert not r['treeRoots'] and r['qa']['treePlan']['hold'] and not r['proxyRows']
      report[mode].append(r);(a.out/f'{direction}-proof.json').write_text(json.dumps(report,indent=2));print(json.dumps({'direction':direction,'mode':mode,'offset':off,'mappedVisible':r['projected'],'treeVisible':r['treeProjected'],'supports':len(r['supports']),'actualTrees':len(r['treeRoots']),'roadRows':len(r['rows']),'triangles':r['triangles'],'batches':r['batches'],'renderer':r['renderer'],'frameSubmitMs':r['frameSubmitMs']}),flush=True)
     if mode=='candidate' and direction=='F':
      report['transition']=[]
      for detail in (50,100):
       r=page.evaluate('v=>window.__kijkduinLocalNativeProbe(...v)',[-7,detail]);uri=r.pop('frame');(a.out/f'F-candidate-transition-D{detail}.png').write_bytes(base64.b64decode(uri.split(',',1)[1]));assert all(x['matrix']==x['original'] for x in r['proxyRows']);assert (all(x['fade']==0 for x in r['proxyRows']) if detail==50 else any(x['fade']>=.98 for x in r['proxyRows']));assert r['nearTreeStats']['active']<=20 and r['nearTreeStats']['triangles']<=180000;report['transition'].append({'detail':detail,**r})
      (a.out/f'{direction}-proof.json').write_text(json.dumps(report,indent=2))
     assert not err,err;ctx.close()
    for b,c in zip(report['baseline'],report['candidate']):
     assert b['roadFailures']==c['roadFailures'],'candidate road failures differ from baseline';assert b['camera']==c['camera'] and b['station']==c['station'] and b['length']==c['length'] and b['ascent']==c['ascent'];assert b['furniture']==c['furniture'] and b['qa']['city']==c['qa']['city'] and b['qa']['material']==c['qa']['material'];assert len(b['rows'])==len(c['rows'])
     for x,y in zip(b['rows'],c['rows']):
      for key in x:
       assert (x[key]==y[key]) or (isinstance(x[key],(int,float)) and isinstance(y[key],(int,float)) and abs(x[key]-y[key])<.00005),(key,x,y)
    assert max(x['projected'] for x in report['candidate'])>=2;assert max(x['fade'] for f in report['candidate'] for x in f['proxyRows'])>=.98
    report['complete']=True;(a.out/f'{direction}-proof.json').write_text(json.dumps(report,indent=2))
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
