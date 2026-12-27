"""Offline native composer paired additional Sella curves vs already-approved fillets, source and physical profile exact."""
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
SEEK=r"""
function qaSellaFilletStation(s){const pose=at(s,mkPose()),f=simulatedStations.rowAtStation(s),i=Math.floor(f),j=Math.min(ctrl.length-1,i+1),t=f-i,raw=new V3().lerpVectors(ctrl[i],ctrl[j],t),ray=new THREE.Raycaster(),roadAudit={count:0,missing:0,buried:0,error:0,center:0};for(let m=s-5;m<=s+5;m+=2.5)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(m,lane,{});if(!q){roadAudit.missing++;continue;}if(lane===0){const c=at(m,mkPose()).p;roadAudit.center=Math.max(roadAudit.center,Math.hypot(c.x-q.x,c.z-q.z));}ray.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));ray.near=.0001;ray.far=20;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];if(!h)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(10-h.distance));if(g&&g.distance<9.9)roadAudit.buried++;}return {station:s,rawXYZ:raw.toArray(),actualXYZ:pose.p.toArray(),forward:pose.t.toArray(),shift:Math.hypot(pose.p.x-raw.x,pose.p.z-raw.z),heightError:Math.abs(pose.p.y-simulatedStations.elevationAt(s)),sourceElevation:sourceElevationAt(s),rawGrade:rawGradeAtCourseStation(s),sourceGrade:simulatedStations.gradeAt(s),easedGrade:gradeAtCourseStation(s),inverseStation:simulatedRenderStations.stationAtRow(renderRowAtStation(s)),roadAudit,sheltered:simulatedWeatherShelter(s)};}
window.__qaSellaFilletMotion=({s,count,step})=>{overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaSellaFilletResult=null;window.__qaSellaFilletCapture={start:s,count,step,warm:3,frames:[]};};
function qaSourceTerrainFingerprint(p){if(!p)return null;let a=2166136261,b=3339675911;const buf=new ArrayBuffer(8),dv=new DataView(buf);function add(v){dv.setFloat64(0,Number(v),true);for(let i=0;i<8;i++){const c=dv.getUint8(i);a=Math.imul(a^c,16777619)>>>0;b=Math.imul(b^c,2246822519)>>>0;}}const keys=[...p.cells.keys()].sort((x,y)=>x-y);for(const k of keys)add(k);let nodes=0;if(p.nodes){for(const n of [...p.nodes].sort((a,b)=>a.k-b.k)){add(n.x);add(n.z);add(n.baseY??n.y);add(n.delta);nodes++;}}else if(p.values){for(const[k,n]of [...p.values].sort((a,b)=>a[0]-b[0])){add(k);add(n.x);add(n.z);add(n.h);add(n.v);nodes++;}}return {cells:keys.length,nodes,a,b};}
window.__qaSellaFilletScene=()=>{const q=window.vrideSimulatedSellaValleyQa?.(),read=k=>JSON.parse(document.documentElement.dataset[k]??'null');return {fillets:read('sellaFillets'),structure:read('sellaFilletStructure'),retention:read('sellaRetainedGround'),ridge:read('sellaRidgeStats'),side:read('sellaRoadsideStats'),flank:read('sellaEastFlankStats'),nearCut:read('sellaNearCutDatumStats'),terrainFingerprints:[simulatedSellaRidge,simulatedSellaRoadside,simulatedSellaEastFlank,simulatedSellaNearCutDatum].map(qaSourceTerrainFingerprint),woods:window.vrideSimulatedSellaWoodlandQa?.()?.roots.map(p=>[p.x,p.z,p.h,p.type,p.rotation,p.y])??null,village:window.vrideSellaVillageExpansionQa?.()?.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM])??null,rails:read('simulatedBridgeRails'),roof:window.__roofStats??null,length:LEN,ascent:real.simulation.ascentMeters,physicalLength:simulatedStations.horizontalLengthM,composer:activeGraphicsProfile.composerEnabled,sourceScenery:q?{buildings:q.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]),plants:q.plants.map(p=>[p.id,p.x,p.y,p.z,p.h]),forest:q.forestPilot.map(p=>[p.x,p.y,p.z,p.h,p.rotation]),stats:q.stats}:null,protected:[qaSellaFilletStation(SIM_ROUTE_ID.endsWith('reverse')?40206.4887712732:11180)]};};
"""
CAPTURE=r"""
if(window.__qaSellaFilletCapture){const q=window.__qaSellaFilletCapture;st.v=0;if(q.warm>0)q.warm--;else{q.frames.push({...qaSellaFilletStation(st.s),camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),contextLost:renderer.getContext().isContextLost(),png:renderer.domElement.toDataURL()});if(q.frames.length>=q.count){window.__qaSellaFilletResult=q.frames;window.__qaSellaFilletCapture=null;}else{st.s=q.start+q.frames.length*q.step;st.v=0;}}}
"""
def make_html(baseline):
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='const SIM_SELLA_FILLET=SIM_ROUTE&&';assert html.count(needle)==1
 # Baseline keeps all original audited fillets; only additional source-paired arcs disabled by QA query.
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;return html[:m.end(1)]+SEEK+html[m.end(1):]
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],required=True);p.add_argument('--mode',choices=['baseline','candidate','both'],default='candidate');p.add_argument('--detail',type=int,default=85);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 route='sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse';poses=[('paired-hairpin',7927.5,2,2.5)] if a.direction=='F' else [('paired-hairpin',27554.5,2,2.5)]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';html='';proof={}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline road geometry QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
    html=make_html(mode=='baseline');ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1'+('&qaSellaAdditionalCurves=off' if mode=='baseline' else ''),wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print(mode,'boot complete',round(time.monotonic()-boot,2),flush=True)
    scene=page.evaluate('window.__qaSellaFilletScene()');proof[mode]={'scene':scene,'poses':{},'errors':err};(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof},indent=2),encoding='utf-8');print(mode,'scene',json.dumps({k:v for k,v in scene.items() if k not in ('sourceScenery','woods','village')}),flush=True);assert scene['composer'] and scene['sourceScenery'] and scene['nearCut'] and scene['nearCut']['lowSupportMaxError']==0
    if mode=='candidate':
     assert scene['fillets'] and scene['fillets']['accepted']>700 and scene['fillets']['maxShift']<=.85 and scene['fillets']['additionalCurves']['added']>300 and scene['fillets']['additionalCurves']['sharpAdded']>=1,scene
     assert scene['structure']['unmappedBridgeRows']==scene['structure']['unmappedRoofRows']==0,scene['structure']
     assert scene['structure']['rawBridgeRows']==scene['structure']['renderBridgeRows'] and scene['structure']['rawRoofRows']==scene['structure']['renderRoofRows'],scene['structure']
    for name,s,count,step in poses:
     page.evaluate('p=>window.__qaSellaFilletMotion(p)',{'s':s,'count':count,'step':step});page.wait_for_function('!!window.__qaSellaFilletResult',timeout=240000);frames=page.evaluate('window.__qaSellaFilletResult');assert len(frames)==count
     for i,f in enumerate(frames):
      (a.out/(a.direction+'-'+mode+'-'+name+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));r=f['roadAudit'];assert not f['contextLost'] and abs(f['station']-(s+i*step))<.001 and f['shift']<=.850001 and f['heightError']<1e-5 and abs(f['inverseStation']-f['station'])<1e-5 and abs(f['rawGrade']-f['sourceGrade'])<1e-9 ,f
      assert not r['missing'] and not r['buried'] and r['error']<.10 and r['center']<.015,f
     proof[mode]['poses'][name]=frames;print(mode,name,json.dumps(frames),flush=True);(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof},indent=2),encoding='utf-8')
    assert not err,err;ctx.close()
   if 'baseline' in proof and 'candidate' in proof:
    old,new=proof['baseline'],proof['candidate'];a0,b0=old['scene'],new['scene'];assert a0['length']==b0['length'] and a0['ascent']==b0['ascent'] and a0['physicalLength']==b0['physicalLength'];assert a0['roof']==b0['roof'] and a0['retention']==b0['retention'],(a0['roof'],b0['roof'],a0['retention'],b0['retention']);assert a0['sourceScenery']==b0['sourceScenery'], 'source scenery changed';active=lambda d:{k:v for k,v in d.items() if k not in ('blockedRoad','blockedCut')};assert all(active(a0[k])==active(b0[k]) for k in ('ridge','side','flank')),'active old source terrain changed';assert a0['terrainFingerprints']==b0['terrainFingerprints'],'actual source terrain cell/node fingerprint changed';assert a0['woods']==b0['woods'] and a0['village']==b0['village'],'source woods/village changed';nearKeys=['cells','changed','minDeltaM','boundaryNodes','changedStructureMasks','lowSupportSamples','lowSupportMaxError','triangles'];assert all(a0['nearCut'][k]==b0['nearCut'][k] for k in nearKeys),{k:(a0['nearCut'][k],b0['nearCut'][k]) for k in nearKeys};assert b0['fillets']['additionalCurves']['priorPreserved']==a0['fillets']['accepted'];
    for name in old['poses']:
     for a1,b1 in zip(old['poses'][name],new['poses'][name]):assert a1['station']==b1['station'] and a1['sourceElevation']==b1['sourceElevation'] and a1['rawGrade']==b1['rawGrade'] and a1['easedGrade']==b1['easedGrade']
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
