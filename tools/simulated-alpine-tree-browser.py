"""Offline normal renderer France forest source coverage A/B, no live trainer/save.
Use frozen isolated .36+forest runtime, not user's Chrome or production."""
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
PROBE=r"""
function qaForestSnapshot(full){
 const qa=window.__forestQA,plan=qa?.plan,mount=qa?.mount,ray=new THREE.Raycaster(),v=new V3(),scale=new V3(),tmp=new THREE.Matrix4(),frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 const source={stats:mount?.stats??null,regions:plan?.regions??[],genericSuppressed:qa?.landscape.stats.sourceForestSuppressed??null,visibleRoots:0,frustumRoots:0,visibleTriangles:0,frustumTriangles:0,highTriangles:0,highRoots:0,duplicateVisible:0,matrixBytes:0,templateBytes:0,rootCount:0,rootMaxError:0,meshRays:0,meshMisses:0,meshMaxError:0,cutOverlap:0,genericOverlap:0,protectedWaterOverlap:0};
 if(mount){
  const target=window.__forestLodTarget;if(Number.isInteger(target)){const c=mount.group.children[target],q={index:target,highRoots:0,proxyRoots:0,frustumRoots:0,center:c.position.toArray()};if(c.visible)for(const o of c.children)if(o.visible){if(o.userData.forestDetail)q.highRoots+=o.count;else q.proxyRoots+=o.count;if(frustum.intersectsObject(o))q.frustumRoots+=o.count;}source.targetLod=q;}
  const visible=new Set(),geom=new Set(),all=new Map(),materials=new Set();let rootFingerprint=2166136261;for(const p of plan.roots)for(const y of [p.x,p.y,p.z,p.scale,p.angle,p.tint,p.radius])rootFingerprint=Math.imul(rootFingerprint^Math.round(y*100000),16777619)>>>0;source.rootFingerprint=rootFingerprint;
  mount.group.traverse(o=>{if(!o.isInstancedMesh)return;let vis=true;for(let p=o;p;p=p.parent)if(!p.visible)vis=false;const triangles=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*o.count;geom.add(o.geometry);materials.add(o.material);source.matrixBytes+=o.instanceMatrix.array.byteLength+(o.instanceColor?.array.byteLength??0);if(vis){source.visibleRoots+=o.count;source.visibleTriangles+=triangles;if(frustum.intersectsObject(o)){source.frustumRoots+=o.count;source.frustumTriangles+=triangles;}if(o.userData.forestDetail){source.highTriangles+=triangles;source.highRoots+=o.count;}}if(full||vis)for(let i=0;i<o.count;i++){o.getMatrixAt(i,tmp);v.setFromMatrixPosition(tmp).applyMatrix4(o.matrixWorld);const k=Math.round(v.x)+','+Math.round(v.z);if(vis){if(visible.has(k))source.duplicateVisible++;visible.add(k);}if(full&&!all.has(k))all.set(k,v.clone());}});
  source.surfaceMaterials=[...materials].map(m=>({patched:m.userData.alpineSurfacePatched??null,program:m.customProgramCacheKey()}));for(const g of geom)source.templateBytes+=(g.index?.array.byteLength??0)+Object.values(g.attributes).reduce((a,v)=>a+v.array.byteLength,0);
  if(full){const water=glandonFullModule?.glandonFullWaterBounds(grandMaisonWaterPlan)??null;for(let i=0;i<plan.roots.length;i++){const p=plan.roots[i],y=meshH(p.x,p.z),q=all.get(Math.round(p.x)+','+Math.round(p.z));source.rootCount++;if(!q)source.rootMaxError=Infinity;else source.rootMaxError=Math.max(source.rootMaxError,Math.abs(q.y-(y-.1)),Math.abs(q.x-p.x),Math.abs(q.z-p.z));if(!qa.module.franceForestOutsideCut(p.x,p.z,p.radius+2,harbourWaterGrid,simulatedCutIndex))source.cutOverlap++;if(water&&p.x+p.radius>=water[0]&&p.x-p.radius<=water[2]&&p.z+p.radius>=water[1]&&p.z-p.radius<=water[3])source.protectedWaterOverlap++;if(i%Math.max(1,Math.floor(plan.roots.length/100))===0){source.meshRays++;ray.set(new V3(p.x,y+10,p.z),new V3(0,-1,0));ray.near=.0001;ray.far=20;const h=ray.intersectObject(terrain,true)[0];if(!h)source.meshMisses++;else source.meshMaxError=Math.max(source.meshMaxError,Math.abs(h.point.y-y));}}
   qa.landscape.group.traverse(o=>{if(!o.isInstancedMesh||!['pine','broad','house'].includes(o.userData.sceneryType))return;for(let i=0;i<o.count;i++){o.getMatrixAt(i,tmp);v.setFromMatrixPosition(tmp).applyMatrix4(o.matrixWorld);scale.setFromMatrixScale(tmp);if(plan.excludes(v.x,v.z,(o.userData.sceneryType==='house'?5.4:o.userData.sceneryType==='broad'?4.2:2.5)*scale.x-1e-5))source.genericOverlap++;}});}
 }return source;
}
if(window.__forestCapture&&--window.__forestCapture.frames===0){
 const qa=window.__forestCapture;window.__forestCapture=null;const png=renderer.domElement.toDataURL(),ray=new THREE.Raycaster(),cast=(p,obj)=>{ray.set(new V3(...p),new V3(0,-1,0));ray.near=.0001;ray.far=20;return ray.intersectObject(obj,true)[0]??null;};
 const roadAudit={count:0,missing:0,buried:0,error:0};for(let s=Math.max(0,st.s-20);s<=Math.min(LEN-1,st.s+20);s+=5)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){roadAudit.missing++;continue;}const h=cast([q.x,q.y+10,q.z],road),t=cast([q.x,q.y+10,q.z],terrain);if(!h)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(10-h.distance));if(t&&t.distance<9.9)roadAudit.buried++;}
 window.__forestResult={source:qaForestSnapshot(qa.full),weather:settings.weather,station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),length:LEN,ascent:real.simulation.ascentMeters,grade:liveGradeAt(st.s/LEN),composer:activeGraphicsProfile.composerEnabled,bloom:bloom?.enabled??null,contextLost:renderer.getContext().isContextLost(),roadAudit,png};
}
if(window.__forestMotion){const m=window.__forestMotion;if(m.warm>0)m.warm--;else{const png=(m.frames.length===0||m.frames.length===5)?renderer.domElement.toDataURL():null,q=sampleRoadContact(st.s,0,{}),source=qaForestSnapshot(false);m.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),contact:q?[q.x,q.y,q.z]:null,source,contextLost:renderer.getContext().isContextLost(),png});if(m.frames.length>=6){window.__forestMotionResult=m.frames;window.__forestMotion=null;}else{st.s=m.start+m.frames.length*4.5;st.v=0;}}}
"""
SEEK="""
window.__forestSeek=({s,full})=>{st.s=s;st.v=0;window.__forestResult=null;window.__forestCapture={frames:3,full};};
window.__forestMove=s=>{st.s=s;st.v=0;window.__forestMotionResult=null;window.__forestMotion={start:s,warm:3,frames:[]};};
// Prospectively choose a projected near-chunk distance crossing, not a
// screenshot-result-selected example. Actual root/visibility measured after.
window.__forestLodWindow=center=>{
 const qa=window.__forestQA,m=qa.mount,limit=qa.plan.budget.nearVisibleM;let best=null;
 for(let s=Math.max(0,center-1400);s<Math.min(LEN-30,center+1400);s+=4.5){const a=sampleRoadContact(s,0,{}),b=sampleRoadContact(s+22.5,0,{}),c=sampleRoadContact(s+5,0,{});if(!a||!b||!c)continue;const dx=c.x-a.x,dz=c.z-a.z,dl=Math.hypot(dx,dz)||1;
  for(let i=0;i<m.group.children.length;i++){const chunk=m.group.children[i];if(!chunk.children.some(o=>o.userData.forestDetail))continue;const x=chunk.position.x-a.x,z=chunk.position.z-a.z,d0=Math.hypot(x,z),d1=Math.hypot(chunk.position.x-b.x,chunk.position.z-b.z),heading=(dx*x+dz*z)/(dl*d0||1);if(d0<limit+4||d0>limit+20||d1>limit-3||heading<.5)continue;const score=heading*1000+(d0-d1)-Math.abs(s-center)*.003;if(!best||score>best.score)best={s,chunkIndex:i,d0,d1,heading,score};}
 }
 if(best)window.__forestLodTarget=best.chunkIndex;return best;
};

"""
# Physical route sectors prospectively fixed from prior actual normal frames
# and source forest coverage, before viewing forest output.
STATIONS={'sim-glandon-north-forward':[10000.,15994.84058],'sim-glandon-north-reverse':[16434.37,9934.37],'sim-huez-classic-rifnel-forward':[2000.,7000.,12000.],'sim-huez-classic-rifnel-reverse':[12700.,7700.,2700.]}
COMBINED={'sim-marmotte-glandon':[162682.78914981516,45898.21248646047]}
def make_html(baseline,root):
 html=(root/'ride.html').read_text(encoding='utf-8')
 needle='const franceForestFit=real.terrainOriginEPSG2154&&';assert html.count(needle)==1
 # Original exact baseline module is supplied via the offline route below.
 needle='  updateSimulatedScenery=(x,z,time=0,station=0,dx=1,dz=0)=>';assert html.count(needle)==1
 html=html.replace(needle,'window.__forestQA={plan:franceForestPlan,mount:franceForest,module:franceForestModule,landscape};\n'+needle,1)
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1
 # Define snapshot function once at module end, avoiding per-frame declaration.
 i=PROBE.index('if(window.__forestCapture')
 html=html.replace(needle,needle+'\n'+PROBE[i:],1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);return html[:m.end(1)]+SEEK+PROBE[:i]+html[m.end(1):]
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--route',action='append');p.add_argument('--detail',type=int,default=75);p.add_argument('--mode',choices=['both','baseline','candidate'],default='both');p.add_argument('--baseline-module',type=pathlib.Path,required=True,help='Exact .40 source forest module bytes');p.add_argument('--lod',action='store_true');p.add_argument('--resume',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(a.root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';html=''
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if mode=='baseline' and path=='/assets/simulated-france-forest.mjs':return route.fulfill(status=200,content_type='application/javascript',body=a.baseline_module.read_bytes())
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline source forest QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or list(STATIONS):
    stations=STATIONS.get(rid,COMBINED.get(rid));assert stations
    for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
     html=make_html(mode=='baseline',a.root);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
     boot=time.perf_counter();page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000);bootMs=(time.perf_counter()-boot)*1000
     for i,station in enumerate(stations):
      if a.resume and (a.out/(rid+'-'+mode+'-'+str(i)+'.json')).exists():continue
      page.evaluate('p=>window.__forestSeek(p)',{'s':station,'full':i==0});page.wait_for_function('!!window.__forestResult',timeout=180000);res=page.evaluate('window.__forestResult');name=rid+'-'+mode+'-'+str(i);(a.out/(name+'.png')).write_bytes(base64.b64decode(res.pop('png').split(',',1)[1]));proof={'id':rid,'mode':mode,'region':i,'bootMs':bootMs,'proof':res,'errors':err};(a.out/(name+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps(proof),flush=True);assert not err and not res['contextLost'] and res['composer']==(a.detail>=55),err;assert res['bloom']==(a.detail>=55)
      road=res['roadAudit'];assert not road['missing'] and not road['buried'] and road['error']<.10,road
      source=res['source'];assert source['duplicateVisible']==0
      if mode=='baseline':assert source['stats']['total']>100 and all(m['patched'] is None for m in source['surfaceMaterials'])
      else:
       assert source['stats']['total']>100 and all(m['patched'] is True for m in source['surfaceMaterials']) and source['highTriangles']<=(0 if a.detail<45 else 300000 if a.detail<90 else 450000) and source['frustumRoots']<=source['visibleRoots']
       if i==0:assert source['rootCount']==source['stats']['total'] and source['rootMaxError']<.002 and source['meshRays']>=100 and source['meshMisses']+source['cutOverlap']+source['genericOverlap']+source['protectedWaterOverlap']==0 and source['meshMaxError']<.006,source
       if (a.out/(rid+'-baseline-'+str(i)+'.json')).exists():
        old=json.loads((a.out/(rid+'-baseline-'+str(i)+'.json')).read_text())['proof'];assert res['source']['rootFingerprint']==old['source']['rootFingerprint'] and res['source']['stats']['total']==old['source']['stats']['total'] and res['length']==old['length'] and res['ascent']==old['ascent'] and abs(res['grade']-old['grade'])<1e-8 and max(abs(x-y) for x,y in zip(res['camera'],old['camera']))<1e-6 and max(abs(x-y) for x,y in zip(res['quaternion'],old['quaternion']))<1e-6
     page.evaluate('s=>window.__forestMove(s)',stations[1]);page.wait_for_function('!!window.__forestMotionResult',timeout=120000);motion=page.evaluate('window.__forestMotionResult');assert len(motion)==6
     for i,f in enumerate(motion):
      png=f.pop('png');assert not f['contextLost'] and f['contact'] and abs(f['station']-(stations[1]+i*4.5))<.001 and f['source']['duplicateVisible']==0
      if png:(a.out/(rid+'-'+mode+'-motion-'+str(i)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
     if mode=='candidate' and (a.out/(rid+'-baseline-motion.json')).exists():
      old=json.loads((a.out/(rid+'-baseline-motion.json')).read_text());assert len(old)==6 and all(max(abs(x-y) for x,y in zip(a['camera'],b['camera']))<1e-6 and max(abs(x-y) for x,y in zip(a['quaternion'],b['quaternion']))<1e-6 and max(abs(x-y) for x,y in zip(a['contact'],b['contact']))<1e-6 for a,b in zip(motion,old))
     (a.out/(rid+'-'+mode+'-motion.json')).write_text(json.dumps(motion,indent=2),encoding='utf-8');print(json.dumps({'id':rid,'mode':mode,'motionFrames':len(motion),'stationRange':[motion[0]['station'],motion[-1]['station']]}),flush=True);assert not err,err
     if a.lod and rid=='sim-glandon-north-forward':
      lod=page.evaluate('s=>window.__forestLodWindow(s)',stations[0]);assert lod,'No prospective LOD crossing'
      # Seek far-away Huez first to clear Glandon high-LOD hysteresis, then
      # target start. Only local offline QA; no ride/account history.
      page.evaluate('s=>window.__forestSeek({s,full:false})',stations[1]);page.wait_for_function('!!window.__forestResult',timeout=120000)
      page.evaluate('s=>window.__forestMove(s)',lod['s']);page.wait_for_function('!!window.__forestMotionResult',timeout=120000);frames=page.evaluate('window.__forestMotionResult');assert len(frames)==6
      for i,f in enumerate(frames):
       png=f.pop('png');assert not f['contextLost'] and f['contact'] and f['source']['duplicateVisible']==0 and f['source']['highTriangles']<=300000
       if png:(a.out/(rid+'-'+mode+'-lod-'+str(i)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
      out={'prospective':lod,'frames':frames};(a.out/(rid+'-'+mode+'-lod.json')).write_text(json.dumps(out,indent=2),encoding='utf-8');print(json.dumps({'LOD':lod,'target':[f['source']['targetLod'] for f in frames]}),flush=True)
      assert frames[0]['source']['targetLod']['highRoots']==0 and frames[-1]['source']['targetLod']['highRoots']>0,out
     ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
