"""Actual offline SIM northern dune F/R, fixed baseline camera and physical QA."""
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
if(SIM_COAST&&testTrainerEnabled)window.__duneBrowser=(offset=-35,audit=false)=>{
 const qa=window.vrideSimulatedDuneQa?.();if(!qa)return null;
 // Exact same source-origin and camera station as the pre-change baseline.
 const o=real.terrainOriginEPSG28992,c=[87655.17172092748-o[0],o[1]-469694.49094609363],near=simulatedRoadIndex.nearest(...c,40),s=near.segmentProgressMeters+offset;
 const oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone(),r=new THREE.Raycaster(),down=new V3(0,-1,0);let proof=window.__duneAudit;
 try {
  const p=at(s,mkPose()),ahead=at(s+18,mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
  if(audit||!proof){
   let minClearance=Infinity,maxRootError=0,rootFloating=0,wetChanged=0,maskOutside=0,maskChanged=0,groundRays=0,groundMissing=0,groundError=0,roadChecks=0,roadMissing=0,roadError=0,cutRays=0,cutMissing=0,cutError=0,minCutRoad=Infinity;const walls=scene.getObjectByName('Virtual cut slopes and shoulders')?.children.filter(m=>m.name==='Virtual rendered cut wall')??[];
   const cast=(x,y,z,mesh)=>{r.set(new V3(x,y,z),down);r.near=0;r.far=100;return r.intersectObject(mesh,true);};
   for(const a of qa.plants){const n=simulatedRoadIndex.nearest(a.x,a.z,120);if(a.surface==='cut'){minCutRoad=Math.min(minCutRoad,n?.d??Infinity);if(a.y>a.groundY+.001)rootFloating++;continue;}if(n){const row=Math.round(simulatedStations.rowAtStation(n.segmentProgressMeters)),w=n.side<0?simulatedWidths.left[row]:simulatedWidths.right[row];minClearance=Math.min(minClearance,n.d-w);}const h=meshH(a.x,a.z);maxRootError=Math.max(maxRootError,h-a.y);if(a.y>h+.001)rootFloating++;}
   const basePlants=qa.plants.filter(p=>p.surface!=='cut'),cutPlants=qa.plants.filter(p=>p.surface==='cut');for(let i=0;i<basePlants.length;i+=Math.max(1,Math.floor(basePlants.length/60))){const a=basePlants[i],hits=cast(a.x,a.y+20,a.z,terrain);groundRays++;if(!hits.length)groundMissing++;else groundError=Math.max(groundError,Math.abs(hits[0].point.y-meshH(a.x,a.z)));}
   for(let i=0;i<cutPlants.length;i+=Math.max(1,Math.floor(cutPlants.length/60))){const a=cutPlants[i];r.set(new V3(a.x,a.groundY+20,a.z),down);r.near=0;r.far=100;const hits=r.intersectObjects(walls,false);cutRays++;if(!hits.length)cutMissing++;else cutError=Math.max(cutError,Math.abs(hits[0].point.y-a.groundY));}
   const aSand=tGeo.getAttribute('aSimSand').array;for(let i=0;i<aSand.length;i++){if(aSand[i]!==simulatedSea.sand[i]){maskChanged++;if(simulatedSea.wet[i])wetChanged++;if(Math.hypot(X0+(i%TW)*TC-qa.center[0],Z0+Math.floor(i/TW)*TC-qa.center[1])>=158)maskOutside++;}}
   for(let t=qa.anchorM-160;t<=qa.anchorM+160;t+=5)for(const lane of [-2.4,0,2.4]){roadChecks++;const a=sampleRoadContact(t,lane,{});if(!a){roadMissing++;continue;}const hits=cast(a.x,a.y+10,a.z,road);if(!hits.length)roadMissing++;else roadError=Math.max(roadError,Math.abs(hits[0].point.y-a.y));}
   let reliefRays=0,reliefMissing=0,reliefError=0,seamError=0,reliefChangesAtRoad=0;
   if(simulatedDuneRelief){const {div,width,fine}=simulatedDuneRelief;for(const c of simulatedDuneRelief.cells.values())for(let b=0;b<=div;b+=3)for(let a=0;a<=div;a+=3){const x=c.x+a*fine,z=c.z+b*fine,y=meshH(x,z),hits=cast(x,y+30,z,terrain);reliefRays++;if(!hits.length)reliefMissing++;else reliefError=Math.max(reliefError,Math.abs(hits[0].point.y-y));if(!a||!b||a===div||b===div)seamError=Math.max(seamError,Math.abs(y-baseMeshH(x,z)));const near=simulatedRoadIndex.nearest(x,z,36);if(near&&near.d<24&&Math.abs(y-baseMeshH(x,z))>.001)reliefChangesAtRoad++;}}
   proof={relief:qa.relief,roundedCuts:qa.roundedCuts,reliefRays,reliefMissing,reliefError,seamError,reliefChangesAtRoad,stats:qa.stats,anchorDistanceM:qa.anchorDistanceM,changedCells:qa.changedCells,maxCover:qa.maxCover,plantCount:qa.plants.length,minClearance,maxRootError,rootFloating,wetChanged,maskChanged,maskOutside,groundRays,groundMissing,groundError,cutRays,cutMissing,cutError,minCutRoad,roadChecks,roadMissing,roadError,detail:settings.graphicsDetail,length:LEN,ascent:real.simulation.ascentMeters};window.__duneAudit=proof;
  }
  let visible=0,visibleNear=0;for(const a of qa.plants){const target=new V3(a.x,a.y+a.height*.8,a.z),proj=target.clone().project(camera);if(proj.z< -1||proj.z>1||Math.abs(proj.x)>.95||Math.abs(proj.y)>.95)continue;const dir=target.clone().sub(camera.position),d=dir.length();if(d>110)continue;r.set(camera.position,dir.normalize());r.near=.1;r.far=d-.025;if(!r.intersectObject(terrain,true).length){visible++;if(d<40)visibleNear++;}}
  renderer.render(scene,camera);return {anchorM:s-offset,station:s,p:[p.p.x,p.p.y,p.p.z],proof,visible,visibleNear,png:renderer.domElement.toDataURL('image/png')};
 }finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--detail',type=int,default=75);p.add_argument('--route',action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline dune QA: account deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
    rows=[]
    for off in [-70,-35,0,35]:
     res=page.evaluate('v=>window.__duneBrowser(v)',off);assert res,{'route':rid,'errors':err};png=res.pop('png');(a.out/(rid+'-'+str(off)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));rows.append(res);print(json.dumps({'route':rid,'offset':off,'proof':res,'errors':err}),flush=True)
    x=rows[0]['proof'];assert x['stats']['sourcePlants']>=90 and x['plantCount']>250 and x['rootFloating']==x['wetChanged']==x['maskOutside']==x['groundMissing']==x['roadMissing']==0 and x['minClearance']>=3 and x['groundError']<.02 and x['roadError']<.1 and x['stats']['cutPlants']>50 and x['cutMissing']==0 and x['cutError']<.015 and x['minCutRoad']>=5.05,x
    assert x['roundedCuts']>0 and x['relief'] and x['relief']['peak']>.05 and x['relief']['minRoad']>=40 and x['reliefRays']>100 and x['reliefMissing']==0 and x['reliefError']<.02 and x['seamError']<.0001 and x['reliefChangesAtRoad']==0,x
    assert max(r['visibleNear'] for r in rows)>8,rows;assert not err;ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
