"""Actual offline SIM Sellaronda village saddle QA; no real account/trainer or external requests.
Run final first, then use its stations.json with --baseline --source-commit <pre-change>
to reproduce same-station images against the old ride. Only the served copy is instrumented.
"""
import argparse, base64, functools, http.server, json, pathlib, threading, sys, re, subprocess
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r'''
if(SIM_ROUTE&&testTrainerEnabled&&real.terrainOriginEPSG25832)window.__sellaValleyBrowser=(zone,fixedStation=null,baseline=false)=>{
 const qa=window.vrideSimulatedSellaValleyQa?.(),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone(),r=new THREE.Raycaster(),down=new V3(0,-1,0);
 const wrap=s=>SIM_LOOP?((s%LEN)+LEN)%LEN:Math.max(.5,Math.min(LEN-.5,s));
 const frame=s=>{s=wrap(s);const p=at(s,mkPose()),ahead=at(wrap(s+18),mkPose());camera.position.set(p.p.x,p.p.y+1.62,p.p.z);if(ahead.p.distanceTo(p.p)>.2)camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);else camera.lookAt(p.p.x+p.t.x*18,p.p.y+1.55,p.p.z+p.t.z*18);camera.updateMatrixWorld(true);return p;};
 const cast=(xx,y,zz,object)=>{r.set(new V3(xx,y,zz),down);r.near=0;r.far=100;return r.intersectObject(object,true);};
 const walls=scene.getObjectByName('Virtual cut slopes and shoulders')?.children.filter(m=>m.name==='Virtual rendered cut wall')??[];
 const sceneLayer=scene.getObjectByName('Sellaronda source-aligned village and alpine forest context'),buildings=qa?.buildings?.filter(b=>b.zone===zone)??[],plants=qa?.plants?.filter(b=>b.zone===zone)??[];
 const targets=buildings.map(b=>{const x=(b.roof[0]+b.roof[3]+b.roof[6])/3,y=(b.roof[1]+b.roof[4]+b.roof[7])/3,z=(b.roof[2]+b.roof[5]+b.roof[8])/3;return {b,target:new V3(x,y,z),mesh:scene.getObjectByName(`${b.id} ${b.zone} roof`)};});
 const candidates=[];
 const projected=(target,dmin=15,dmax=240)=>{const v=target.clone().project(camera),d=camera.position.distanceTo(target);return v.z>=-1&&v.z<=1&&Math.abs(v.x)<.98&&Math.abs(v.y)<.98&&d>=dmin&&d<=dmax?{x:v.x,y:v.y,d}:null;};
 function visibleBuilding(t){if(!t.mesh)return null;const p=projected(t.target,22,260);if(!p)return null;const dir=t.target.clone().sub(camera.position);r.set(camera.position,dir.clone().normalize());r.near=.1;r.far=dir.length()-.05;if(r.intersectObject(terrain,true).length||r.intersectObjects(walls,false).length)return null;r.far=dir.length()+.3;if(!r.intersectObject(t.mesh,true).length)return null;return {id:t.b.id,projectX:p.x,projectY:p.y,d:p.d};}
 try{
  if(!baseline&&(!qa||!sceneLayer||!buildings.length))return {noSource:true,zone,stats:qa?.stats??null};
  let s=fixedStation,view=null;
  if(s===null){const stations=new Set();for(const t of targets)for(let k=-160;k<=100;k+=8)stations.add(Math.round(wrap(t.b.anchorM+k)*2)/2);
   for(const station of stations){frame(station);const prelim=targets.map(t=>({t,p:projected(t.target,22,260)})).filter(k=>k.p);if(!prelim.length)continue;const score=prelim.reduce((sum,k)=>sum+100-Math.abs(k.p.x)*22-Math.abs(k.p.d-70)*.2,0);candidates.push({station,score});}
   for(const c of candidates.sort((a,b)=>b.score-a.score).slice(0,30)){frame(c.station);const visible=targets.map(visibleBuilding).filter(Boolean);if(visible.length){const score=visible.reduce((sum,p)=>sum+100-Math.abs(p.projectX)*22-Math.abs(p.d-70)*.2,0);if(!view||score>view.score)view={station:c.station,visible,score};}}
   if(!view)return {noView:true,zone,candidates:candidates.length};s=view.station;
  }
  s=wrap(s);const p=frame(s);st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
  let proof={zone,station:s,p:[p.p.x,p.p.y,p.p.z],length:LEN,ascent:real.simulation.ascentMeters,detail:settings.graphicsDetail,view,stats:qa?.stats??null};
  if(!baseline){let roadRays=0,roadMissing=0,roadError=0,foundationRays=0,foundationMissing=0,foundationGroundError=0,skirtMax=0,plantRays=0,plantMissing=0,plantError=0,minFootRoad=Infinity,minPlantRoad=Infinity,missingMeshes=0,visiblePlants=0,roofRays=0,roofMissing=0;const miss=[];
   for(let delta=-100;delta<=100;delta+=5)for(const lane of [-2.4,0,2.4]){const station=wrap(s+delta),a=sampleRoadContact(station,lane,{});roadRays++;if(!a){roadMissing++;miss.push({station,lane,reason:'contact-null'});continue;}const hits=cast(a.x,a.y+10,a.z,road);if(!hits.length){roadMissing++;miss.push({station,lane,reason:'ray-miss'});}else roadError=Math.max(roadError,Math.abs(hits[0].point.y-a.y));}
   for(const b of buildings){const roof=scene.getObjectByName(`${b.id} ${b.zone} roof`),base=scene.getObjectByName(`${b.id} ${b.zone} foundation`);if(!roof||!base){missingMeshes++;continue;}
    const t=targets.find(t=>t.b===b);if(t){roofRays++;const hits=cast(t.target.x,t.target.y+20,t.target.z,roof);if(!hits.some(h=>Math.abs(h.point.y-t.target.y)<.02))roofMissing++;}
    for(let i=0;i<b.foundationEdges.length;i+=Math.max(1,Math.floor(b.foundationEdges.length/18))){const a=b.foundationEdges[i][0],h=meshH(a[0],a[2]),hits=cast(a[0],h+25,a[2],terrain);foundationRays++;if(!hits.length)foundationMissing++;else foundationGroundError=Math.max(foundationGroundError,Math.abs(hits[0].point.y-h));skirtMax=Math.max(skirtMax,a[1]-h);minFootRoad=Math.min(minFootRoad,simulatedRoadIndex.nearest(a[0],a[2],350)?.d??Infinity);}
   }
   for(let i=0;i<plants.length;i+=Math.max(1,Math.floor(plants.length/50))){const a=plants[i],hits=cast(a.x,a.y+30,a.z,terrain);plantRays++;if(!hits.length)plantMissing++;else plantError=Math.max(plantError,Math.abs(hits[0].point.y-a.y));minPlantRoad=Math.min(minPlantRoad,simulatedRoadIndex.nearest(a.x,a.z,350)?.d??Infinity);}
   for(const a of plants){const target=new V3(a.x,a.y+a.h*.7,a.z),p=projected(target,20,180);if(!p)continue;const d=target.clone().sub(camera.position);r.set(camera.position,d.clone().normalize());r.near=.1;r.far=d.length()-.05;if(!r.intersectObject(terrain,true).length&&!r.intersectObjects(walls,false).length)visiblePlants++;}
   proof={...proof,visibleBuildings:targets.map(visibleBuilding).filter(Boolean),visiblePlants,roadRays,roadMissing,miss,roadError,foundationRays,foundationMissing,foundationGroundError,skirtMax,minFootRoad,plantRays,plantMissing,plantError,minPlantRoad,roofRays,roofMissing,missingMeshes,nearTreeStats:nearTreeLOD.stats()};
  }
  const start=performance.now();renderer.render(scene,camera);proof.renderSubmitMs=+(performance.now()-start).toFixed(2);proof.renderer={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};return {proof,png:renderer.domElement.toDataURL('image/png')};
 }finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--detail',type=int,default=75);p.add_argument('--route',action='append');p.add_argument('--zone',action='append',choices=['Gardena','Colfosco','Corvara']);p.add_argument('--baseline',action='store_true');p.add_argument('--source-commit');p.add_argument('--stations',type=pathlib.Path);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 if a.baseline and not a.stations:p.error('--baseline needs --stations from final run for fixed matching cameras')
 fixed=json.loads(a.stations.read_text()) if a.stations else {};record={}
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=subprocess.check_output(['git','show',a.source_commit+':ride.html'],cwd=ROOT).decode('utf-8') if a.source_commit else (ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline_only(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline Sella source village QA: account deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-sellaronda-forward','sim-sellaronda-reverse']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
    for zone in a.zone or ['Gardena','Colfosco','Corvara']:
     key=rid+'-'+zone
     if a.baseline and key not in fixed:raise ValueError('Missing fixed final station '+key)
     res=page.evaluate('v=>window.__sellaValleyBrowser(...v)',[zone,fixed.get(key),a.baseline]);assert res and 'png' in res,{'route':rid,'zone':zone,'result':res,'errors':err};png=res.pop('png');(a.out/(key+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));proof=res['proof'];record[key]=proof['station'];(a.out/(key+'.json')).write_text(json.dumps(proof,indent=2));print(json.dumps({'route':rid,'zone':zone,'proof':proof,'errors':err}),flush=True)
     if not a.baseline:
      assert proof['visibleBuildings'] and proof['roadMissing']==proof['foundationMissing']==proof['plantMissing']==proof['roofMissing']==proof['missingMeshes']==0,proof
      assert proof['roadError']<.10 and proof['foundationGroundError']<.02 and proof['plantError']<.02 and proof['skirtMax']<=3.5+1e-6 and proof['minFootRoad']>=35 and proof['minPlantRoad']>=35,proof
     assert not err,err
    ctx.close()
   browser.close()
 finally:
  server.shutdown();(a.out/'stations.json').write_text(json.dumps(record,indent=2))
if __name__=='__main__':main()
