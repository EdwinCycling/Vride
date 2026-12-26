"""Offline actual SIM engine F/R water, terrain clipping, pavement and saddle view.
Temporary diagnostic instrumentation only. No account/trainer/history writes.
"""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re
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
if(SIM_COAST&&testTrainerEnabled)window.__waterProbe=(mode='audit')=>{
 const qa=window.vrideSimulatedHarbourWaterQa?.();if(!qa||!harbourWater)return null;
 if(mode!=='audit'&&window.__waterProbeResult){const saved=window.__waterProbeResult,oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();try{const s=mode==='rider'?saved.best.s:qa.anchorM,p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);if(mode==='rider'){camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);}else if(mode==='close'){const b=qa.boats[0];camera.position.set(b.x+8,b.waterY+12,b.z-8);camera.lookAt(b.x,b.waterY+1.3,b.z);}else{camera.position.set(qa.center[0]-65,60,qa.center[1]-72);camera.lookAt(qa.center[0],3,qa.center[1]);}camera.updateMatrixWorld(true);renderer.render(scene,camera);return {...saved,png:renderer.domElement.toDataURL('image/png')};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}}
 const oldS=st.s,oldCamera=camera.position.clone(),oldQ=camera.quaternion.clone(),r=new THREE.Raycaster(),down=new V3(0,-1,0),points=[];
 const pick=(a,b,c,u,v)=>({x:a.x*(1-u-v)+b.x*u+c.x*v,z:a.z*(1-u-v)+b.z*u+c.z*v});
 const errors=[];let missing=0,terrainHits=0,waterLevelError=0,floorMissing=0,wallGroundError=0,checked=0,roadMissing=0,roadYError=0,roadChecks=0,gradeMin=Infinity,gradeMax=-Infinity;
 const cast=(x,y,z,mesh)=>{r.set(new V3(x,y,z),down);r.near=0;r.far=100;r.firstHitOnly=false;return r.intersectObject(mesh,true);};
 scene.updateMatrixWorld(true);
 for(const t of qa.cutters){const [a,b,c]=t;for(const [u,v] of [[1/3,1/3],[.2,.2],[.6,.2],[.2,.6]]){
   const p=pick(a,b,c,u,v),top=cast(p.x,30,p.z,harbourWater.water),bottom=cast(p.x,30,p.z,harbourWater.floor),groundHits=cast(p.x,30,p.z,terrain);checked++;
   if(!top.length)missing++;else waterLevelError=Math.max(waterLevelError,Math.abs(top[0].point.y-qa.waterY));
   if(!bottom.length||bottom[0].point.y>=qa.waterY)floorMissing++;
   if(groundHits.some(h=>h.point.y>qa.waterY+.01)){terrainHits++;if(errors.length<4)errors.push({p,h:groundHits[0].point.y});}
  }points.push(pick(a,b,c,1/3,1/3));}
 for(const p of qa.wallContact)wallGroundError=Math.max(wallGroundError,Math.abs(meshH(p.x,p.z)-p.groundY));
 for(let s=Math.max(0,qa.anchorM-160);s<=Math.min(LEN,qa.anchorM+160);s+=4){const p=at(s,mkPose()),grade=simulatedStations.gradeAt(s);gradeMin=Math.min(gradeMin,grade);gradeMax=Math.max(gradeMax,grade);for(const lane of [-2.4,0,2.4]){roadChecks++;const c=sampleRoadContact(s,lane,{});if(!c){roadMissing++;continue;}const hits=cast(c.x??p.p.x,c.y+10,c.z??p.p.z,road);if(!hits.length)roadMissing++;else roadYError=Math.max(roadYError,Math.abs(hits[0].point.y-c.y));}}
 const frame=s=>{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);return p;};
 function visible(p,y=qa.waterY+.002){const target=new V3(p.x,y,p.z),proj=target.clone().project(camera);if(proj.z< -1||proj.z>1||Math.abs(proj.x)>.90||Math.abs(proj.y)>.90)return null;const dir=target.clone().sub(camera.position),n=dir.length();r.set(camera.position,dir.normalize());r.near=.1;r.far=n-.025;const hits=r.intersectObject(terrain,true);r.far=100;return !hits.length?{x:proj.x,y:proj.y}:null;}
 const choices=[];
 // Project first and raycast only visible candidates, with at most 5m spacing.
 for(let s=Math.max(0,qa.anchorM-140);s<=Math.min(LEN,qa.anchorM+120);s+=5){frame(s);let visibleCount=0;for(const p of points)if(visible(p))visibleCount++;let visibleMasts=0,visibleHulls=0;for(const b of qa.boats){if(visible(b,b.waterY+7.0))visibleMasts++;if(visible(b,b.waterY+.55))visibleHulls++;}choices.push({s,visibleCount,visibleMasts,visibleHulls});}
 choices.sort((a,b)=>(b.visibleCount+8*b.visibleHulls+5*b.visibleMasts)-(a.visibleCount+8*a.visibleHulls+5*a.visibleMasts)||Math.abs(a.s-qa.anchorM)-Math.abs(b.s-qa.anchorM));const best=choices[0];
 let landscapeOverlap=0,landscapeChecks=0;const landscape=scene.getObjectByName('Virtual roadside landscape'),mat=new THREE.Matrix4(),v=new V3();if(landscape)landscape.traverse(o=>{if(o.isInstancedMesh)for(let i=0;i<o.count;i++){o.getMatrixAt(i,mat);v.setFromMatrixPosition(mat).applyMatrix4(o.matrixWorld);if(Math.hypot(v.x-qa.center[0],v.z-qa.center[1])<120){landscapeChecks++;if(harbourWaterPlan.excludes(v.x,v.z,0))landscapeOverlap++;}}});
 const apron=harbourWater.group.getObjectByName('Ground-contact representative paved quay apron');let apronChecks=0,apronMissing=0,apronHeightError=0;for(let i=0;i<qa.apronPositions.length;i+=9){const x=(qa.apronPositions[i]+qa.apronPositions[i+3]+qa.apronPositions[i+6])/3,z=(qa.apronPositions[i+2]+qa.apronPositions[i+5]+qa.apronPositions[i+8])/3;const hit=apron&&cast(x,30,z,apron);apronChecks++;if(!hit?.length)apronMissing++;else apronHeightError=Math.max(apronHeightError,Math.abs(hit[0].point.y-meshH(x,z)-.028));}
 const boats=qa.boats.map(b=>({x:b.x,z:b.z,yaw:b.yaw,clearanceM:b.clearanceM,mooringDistance:b.mooring.distanceM,waterContact:cast(b.x,30,b.z,harbourWater.water).length>0}));const bollardError=Math.max(0,...qa.bollards.map(b=>Math.abs(meshH(b.x,b.z)-b.y)));
 const result={stats:qa.stats,boats,bollardError,landscapeChecks,landscapeOverlap,apronChecks,apronMissing,apronHeightError,anchorM:qa.anchorM,graphicsDetail:settings.graphicsDetail,cutoffTriangles:qa.cutters.length,checked,missing,terrainHits,waterLevelError,floorMissing,wallGroundError,roadMissing,roadYError,roadChecks,gradeMin,gradeMax,errors,best,choices:choices.slice(0,5),length:LEN,ascent:real.simulation.ascentMeters};
 try{
  if(mode==='rider'){const p=frame(best.s);st.s=best.s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,best.s,p.t.x,p.t.z);renderer.render(scene,camera);result.png=renderer.domElement.toDataURL('image/png');}
  else if(mode==='overview'){const p=at(qa.anchorM,mkPose());st.s=qa.anchorM;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,qa.anchorM,p.t.x,p.t.z);camera.position.set(qa.center[0]-65,60,qa.center[1]-72);camera.lookAt(qa.center[0],3,qa.center[1]);camera.updateMatrixWorld(true);renderer.render(scene,camera);result.png=renderer.domElement.toDataURL('image/png');}
 }finally{st.s=oldS;camera.position.copy(oldCamera);camera.quaternion.copy(oldQ);}
 window.__waterProbeResult=result;return result;
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');p.add_argument('--detail',type=int,default=35);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def route_only(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline water QA: account deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',route_only);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();errors=[];failed=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__waterProbe})');assert boot['probe']=='function' and not boot.get('failure'),{'route':rid,'boot':boot,'errors':errors,'localFailures':failed}
    res=page.evaluate('window.__waterProbe()');print(json.dumps({'route':rid,'result':res,'errors':errors}),flush=True);assert res and res['stats']['minRoadM']>=22,res
    assert res['checked']>160 and res['missing']==res['terrainHits']==res['floorMissing']==res['roadMissing']==0 and res['waterLevelError']<.001 and res['wallGroundError']<.001 and res['roadYError']<.1,res
    for view in ['rider','overview','close']:
     capture=page.evaluate('v=>window.__waterProbe(v)',view);png=capture.pop('png');(a.out/(rid+'-'+view+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
    assert len(res['boats'])==2 and all(b['waterContact'] and b['clearanceM']>=.65 for b in res['boats']) and res['bollardError']<.001 and res['landscapeOverlap']==0 and res['apronChecks']>0 and res['apronMissing']==0 and res['apronHeightError']<.025 and res['best']['visibleMasts']>=1,res
    assert not errors,errors
    print(json.dumps({'route':rid,'browser':browser.version,'bestRiderView':res['best'],'pageErrors':errors}),flush=True);page.close();ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
