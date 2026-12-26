"""Offline actual standard-frame static d75 Huez source-relative terrain A/B against .32.
Baseline/candidate are separate local contexts so original scenery is grounded on original terrain.
No external account/trainer/history writes. Production ride file unmodified.
Use isolated .32 runtime candidate with actual Huez mount.
"""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r'''
if(window.__glandonTerrainCapture&&--window.__glandonTerrainCapture.frames===0){
 const qa=window.__glandonTerrainCapture;window.__glandonTerrainCapture=null;const png=renderer.domElement.toDataURL(),ray=new THREE.Raycaster(),cast=(p,obj,far=20)=>{ray.set(new V3(...p),new V3(0,-1,0));ray.near=.0001;ray.far=far;return(Array.isArray(obj)?ray.intersectObjects(obj,true):ray.intersectObject(obj,true))[0]??null;};
 const roadAudit={count:0,missing:0,buried:0,error:0};for(let s=Math.max(0,st.s-20);s<=Math.min(LEN-1,st.s+20);s+=5)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){roadAudit.missing++;continue;}const h=cast([q.x,q.y+10,q.z],road),t=cast([q.x,q.y+10,q.z],terrain);if(!h)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(10-h.distance));if(t&&t.distance<9.9)roadAudit.buried++;}
 const auditPlan=(plan,mount)=>{const fineAudit={interior:0,terrainMissing:0,fineMissing:0,coarseOverlap:0,seam:0,seamMissing:0,maxSamplerError:0,maxSeamError:0,floraCount:0,floraRayMissing:0,maxFloraRootError:0,maxFloraGroundError:0};
 if(!qa.full||!plan||!mount)return fineAudit;
 const mesh=mount.mesh,coarse=terrain.children.filter(m=>m!==mesh),cells=[...plan.cells.values()];
  for(let i=0;i<cells.length;i+=Math.max(1,Math.floor(cells.length/12))){const c=cells[i],step=plan.grid.step;
   for(const [u,v] of [[.28,.37],[.66,.61]]){const x=c.x+step*u,z=c.z+step*v,y=meshH(x,z),all=cast([x,y+10,z],terrain),fine=cast([x,y+10,z],mesh),old=cast([x,y+10,z],coarse);fineAudit.interior++;if(!all)fineAudit.terrainMissing++;else fineAudit.maxSamplerError=Math.max(fineAudit.maxSamplerError,Math.abs(all.point.y-y));if(!fine)fineAudit.fineMissing++;if(old)fineAudit.coarseOverlap++;}
   for(const [x,z,dx,dz] of [[c.x,c.z+step*.37,1,0],[c.x+step,c.z+step*.59,1,0],[c.x+step*.43,c.z,0,1],[c.x+step*.61,c.z+step,0,1]])for(const e of [-.05,0,.05]){const xx=x+dx*e,zz=z+dz*e,y=meshH(xx,zz),h=cast([xx,y+10,zz],terrain);fineAudit.seam++;if(!h)fineAudit.seamMissing++;else fineAudit.maxSeamError=Math.max(fineAudit.maxSeamError,Math.abs(h.point.y-y));}
  }
  const landscape=scene.getObjectByName('Virtual roadside landscape'),m=new THREE.Matrix4(),v=new V3();landscape?.traverse(obj=>{if(!obj.isInstancedMesh)return;for(let i=0;i<obj.count;i++){obj.getMatrixAt(i,m);v.setFromMatrixPosition(m).applyMatrix4(obj.matrixWorld);const y=plan.heightAt(v.x,v.z);if(y===null)continue;fineAudit.floraCount++;fineAudit.maxFloraRootError=Math.max(fineAudit.maxFloraRootError,Math.abs(v.y+.10-y));if(fineAudit.floraCount<=100){const p=cast([v.x,y+10,v.z],mesh);if(!p)fineAudit.floraRayMissing++;else fineAudit.maxFloraGroundError=Math.max(fineAudit.maxFloraGroundError,Math.abs(p.point.y-y));}}});
 return fineAudit;};
 const fineAudit=auditPlan(simulatedHuezRelief,huezTerrainMount),glandonFineAudit=auditPlan(simulatedGlandonRelief,glandonTerrainMount);
 const protectedWater=glandonFullModule?.glandonFullWaterBounds(grandMaisonWaterPlan)??null,owners={cutOverlap:0,waterOverlap:0,sourceOverlap:0,minRoad:Infinity,boundaryChanged:0,geometryBytes:0,triangles:0,renderedVertices:0};
 for(const [plan,mount] of [[simulatedGlandonRelief,glandonTerrainMount],[simulatedHuezRelief,huezTerrainMount]])if(plan&&mount){
  for(const c of plan.cells.values()){const q=plan.grid.step;if(qa.full&&((plan===simulatedHuezRelief&&qaHuezSourceMask?.huezFarRelativeProtectedRect(c.x,c.z,q))||(plan===simulatedGlandonRelief&&glandonFullPlan&&glandonFullModule.glandonFullProtectedRect(c.x,c.z,q))))owners.sourceOverlap++;if(simulatedCutIndex.cells.has(c.key??c.j*plan.grid.nx+c.i))owners.cutOverlap++;if(protectedWater&&protectedWater[0]<=c.x+q&&protectedWater[2]>=c.x&&protectedWater[1]<=c.z+q&&protectedWater[3]>=c.z)owners.waterOverlap++;owners.minRoad=Math.min(owners.minRoad,c.distanceM);}
  for(const n of plan.nodes??[])if(n.boundary&&Math.abs(n.delta)>1e-7)owners.boundaryChanged++;
  mount.mesh.traverse(o=>{if(!o.isMesh)return;owners.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;owners.renderedVertices+=o.geometry.attributes.position.count;owners.geometryBytes+=(o.geometry.index?.array.byteLength??0)+Object.values(o.geometry.attributes).reduce((a,v)=>a+v.array.byteLength,0);});
 }
 const actualMemory={renderer:{...renderer.info.memory},jsHeapUsed:performance.memory?.usedJSHeapSize??null,jsHeapLimit:performance.memory?.jsHeapSizeLimit??null,regionGeometryBytes:owners.geometryBytes};
 const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),visibility={totalChunks:0,frustumChunks:0,frustumTriangles:0};huezTerrainMount?.mesh.traverse(o=>{if(!o.isMesh)return;visibility.totalChunks++;if(frustum.intersectsObject(o)){visibility.frustumChunks++;visibility.frustumTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
 window.__glandonTerrainResult={visibility,weather:settings.weather,station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),length:LEN,ascent:real.simulation.ascentMeters,grade:liveGradeAt(st.s/LEN),stats:huezTerrainMount?.stats??null,glandon:glandonTerrainMount?.stats??null,duplicateOwner:simulatedHuezRelief&&simulatedGlandonRelief?[...simulatedHuezRelief.cells.values()].filter(c=>simulatedGlandonRelief.contains(c.i,c.j)).length:0,composer:activeGraphicsProfile.composerEnabled,bloom:bloom?.enabled??null,contextLost:renderer.getContext().isContextLost(),planMs:qaGlandonPlanMs,mountMs:qaGlandonMountMs,roadAudit,fineAudit,glandonFineAudit,owners,actualMemory,protectedWater,png};
}
if(window.__glandonTerrainMotion){const m=window.__glandonTerrainMotion;if(m.warm>0)m.warm--;else{const renderAt=performance.now(),png=(m.frames.length===0||m.frames.length===7)?renderer.domElement.toDataURL():null,q=sampleRoadContact(st.s,0,{});m.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),contact:q?[q.x,q.y,q.z]:null,renderAt,contextLost:renderer.getContext().isContextLost(),png});if(m.frames.length>=8){window.__glandonTerrainMotionResult=m.frames;window.__glandonTerrainMotion=null;}else{st.s=m.start+m.frames.length*1.25;st.v=0;}}}
'''
SEEK='''\nwindow.__glandonTerrainSeek=({s,full})=>{st.s=s;st.v=0;window.__glandonTerrainResult=null;window.__glandonTerrainCapture={frames:3,full};};\nwindow.__glandonTerrainMove=s=>{st.s=s;st.v=0;window.__glandonTerrainMotionResult=null;window.__glandonTerrainMotion={start:s,warm:3,frames:[]};};'''
# Prespecified physical route positions spanning lower, central and upper ascent.
# First station in each direction prospectively selected from the rare max-difference projected position; second is matched midpoint benchmark.
STATIONS={'sim-huez-classic-rifnel-forward':[2000.,7000.,12000.],'sim-huez-classic-rifnel-reverse':[12700.,7700.,2700.]}
COMBINED_STATIONS={'sim-marmotte-glandon':[162682.78914981516,45898.21248646047]}
def make_html(baseline,root):
 html=(root/'ride.html').read_text(encoding='utf-8')
 needle='const glandonTerrainModule=SIM_ROUTE&&real.terrainOriginEPSG2154?await '
 assert html.count(needle)==1;html=html.replace(needle,'const qaGlandonStart=performance.now();\n'+needle,1)
 needle='const huezSourceFit=SIM_ROUTE&&';assert html.count(needle)==1
 if baseline:html=html.replace(needle,'const huezSourceFit=false&&SIM_ROUTE&&',1)
 needle='const glandonTerrainMount=';assert html.count(needle)==1
 plan='simulatedHuezRelief=huezTerrainModule?.combineRelativeTerrainPlans(simulatedGlandonRelief,huezTerrainPlan)?.huez??null;';assert html.count(plan)==1;html=html.replace(plan,plan+'\nconst qaHuezSourceMask=huezTerrainModule?await import("./assets/simulated-huez-far-relative-source.mjs?v=1"):null;const qaGlandonPlanMs=performance.now()-qaGlandonStart;',1)
 html=html.replace(needle,'const qaGlandonMountStart=performance.now();\n'+needle,1)
 mount='const huezTerrainMount=simulatedHuezRelief?huezTerrainModule.mountSimulatedHuezFarRelativeTerrain(THREE,terrain,terrainMat,tGeo,simulatedHuezRelief):null;';assert html.count(mount)==1;html=html.replace(mount,mount+'\nconst qaGlandonMountMs=performance.now()-qaGlandonMountStart;',1)
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+PROBE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);return html[:m.end(1)]+SEEK+html[m.end(1):]
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--route',action='append');p.add_argument('--detail',type=int,default=75);p.add_argument('--mode',choices=['both','baseline','candidate'],default='both');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(a.root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';html=''
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline source terrain QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or list(STATIONS):
    stations=STATIONS.get(rid,COMBINED_STATIONS.get(rid));assert stations,rid
    for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
     html=make_html(mode=='baseline',a.root);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.perf_counter();page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
     bootMs=(time.perf_counter()-boot)*1000
     for i,station in enumerate(stations):
      page.evaluate('p=>window.__glandonTerrainSeek(p)',{'s':station,'full':i==0});page.wait_for_function('!!window.__glandonTerrainResult',timeout=180000);res=page.evaluate('window.__glandonTerrainResult');name=rid+'-'+mode+'-'+str(i);(a.out/(name+'.png')).write_bytes(base64.b64decode(res.pop('png').split(',',1)[1]));proof={'id':rid,'mode':mode,'region':i,'bootMs':bootMs,'proof':res,'errors':err};(a.out/(name+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps(proof),flush=True);assert not err and not res['contextLost'] and res['composer']==(a.detail>=55),err;assert res['bloom']==(a.detail>=55)
      road=res['roadAudit'];assert not road['missing'] and not road['buried'] and road['error']<.10,road
      if rid in COMBINED_STATIONS:
       assert res['glandon'] and res['glandon']['minRoadM']>=40 and res['glandon']['triangles']<=130000
       assert res['length']==175236.21 and res['duplicateOwner']==0 and res['protectedWater'] is not None
       o=res['owners'];assert o['cutOverlap']==0 and o['waterOverlap']==0 and o['sourceOverlap']==0 and o['boundaryChanged']==0 and o['minRoad']>=40 and o['triangles']<=180000 and o['geometryBytes']>0,o
       if i==0:
        q=res['glandonFineAudit'];assert q['interior']>0 and q['seam']>0 and q['terrainMissing']+q['fineMissing']+q['coarseOverlap']+q['seamMissing']+q['floraRayMissing']==0 and q['maxSamplerError']<.006 and q['maxSeamError']<.006 and q['maxFloraRootError']<.004 and q['maxFloraGroundError']<.006,q
      if mode=='baseline':assert res['stats'] is None
      else:
       st=res['stats'];q=res['fineAudit'];assert st and st['cells']>=4 and st['triangles']<=50000 and st['minRoadM']>=40 and st['chunks']>1 and st['renderedTriangles']==st['triangles'] and res['visibility']['totalChunks']==st['chunks'] and 0<=res['visibility']['frustumTriangles']<=st['triangles'] and res['duplicateOwner']==0
       if rid in COMBINED_STATIONS:assert res['owners']['triangles']==st['triangles']+res['glandon']['triangles']
       if i==0:
        assert q['interior']>0 and q['seam']>0;q0=q['terrainMissing']+q['fineMissing']+q['coarseOverlap']+q['seamMissing']+q['floraRayMissing'];assert q0==0 and q['maxSamplerError']<.006 and q['maxSeamError']<.006 and q['maxFloraRootError']<.004 and q['maxFloraGroundError']<.006,q
       if (a.out/(rid+'-baseline-'+str(i)+'.json')).exists():
        baseproof=json.loads((a.out/(rid+'-baseline-'+str(i)+'.json')).read_text(encoding='utf-8'))['proof'];assert res['length']==baseproof['length'] and res['ascent']==baseproof['ascent'] and abs(res['grade']-baseproof['grade'])<1e-8 and max(abs(x-y) for x,y in zip(res['camera'],baseproof['camera']))<1e-6 and max(abs(x-y) for x,y in zip(res['quaternion'],baseproof['quaternion']))<1e-6,(res,baseproof)
     page.evaluate('s=>window.__glandonTerrainMove(s)',stations[1]);page.wait_for_function('!!window.__glandonTerrainMotionResult',timeout=120000);motion=page.evaluate('window.__glandonTerrainMotionResult');assert len(motion)==8
     for i,f in enumerate(motion):
      png=f.pop('png');
      if png:(a.out/(rid+'-'+mode+'-motion-'+str(i)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));
      assert not f['contextLost'] and f['contact'] and abs(f['station']-(stations[1]+i*1.25))<.001
     if mode=='candidate' and (a.out/(rid+'-baseline-motion.json')).exists():
      old=json.loads((a.out/(rid+'-baseline-motion.json')).read_text(encoding='utf-8'));assert len(old)==8;assert all(max(abs(x-y) for x,y in zip(a['camera'],b['camera']))<1e-6 and max(abs(x-y) for x,y in zip(a['quaternion'],b['quaternion']))<1e-6 and max(abs(x-y) for x,y in zip(a['contact'],b['contact']))<1e-6 for a,b in zip(motion,old))
     (a.out/(rid+'-'+mode+'-motion.json')).write_text(json.dumps(motion,indent=2),encoding='utf-8');print(json.dumps({'id':rid,'mode':mode,'motionFrames':len(motion),'stationRange':[motion[0]['station'],motion[-1]['station']],'headlessFrameIntervalsMs':[motion[i]['renderAt']-motion[i-1]['renderAt'] for i in range(2,len(motion)-1)]}),flush=True);assert not err,err
     ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
