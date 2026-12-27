"""Actual coast fillet motion and same-control-path contact, offline Chrome."""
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
if(SIM_COAST&&testTrainerEnabled)window.__coastFilletProof=(center,offset)=>{
 if(!coastFilletPlan)return {failure:document.documentElement.dataset.coastFilletFailure??'no active plan'};
 const oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();let proof=window.__coastFilletAudit;if(!proof){const r=new THREE.Raycaster(),down=new V3(0,-1,0);let roadChecks=0,roadMissing=0,roadError=0,poseLaneDistance=0,profileError=0,gradeError=0,stationError=0;const local=[];for(let s=real.coastRevision.from-12;s<=real.coastRevision.to+12;s+=1)local.push(s);const cs=[...coastFilletPlan.corners.values()];for(let i=0;i<cs.length;i+=Math.max(1,Math.floor(cs.length/12)))local.push((cs[i].s0+cs[i].s1)/2);
 for(const s of local){const p=at(s,mkPose()),qa=window.vrideSimulatedStationQaAt(s);profileError=Math.max(profileError,Math.abs(p.p.y-simulatedStations.elevationAt(s)));gradeError=Math.max(gradeError,Math.abs(qa.rawGrade-simulatedStations.gradeAt(s)));stationError=Math.max(stationError,Math.abs(qa.inverseStation-s));for(const lane of [-2.4,0,2.4]){roadChecks++;const a=sampleRoadContact(s,lane,{});if(!a){roadMissing++;continue;}if(lane===0)poseLaneDistance=Math.max(poseLaneDistance,Math.hypot(a.x-p.p.x,a.z-p.p.z));r.set(new V3(a.x,a.y+10,a.z),down);r.near=0;r.far=100;const hits=r.intersectObject(road,true);if(!hits.length)roadMissing++;else roadError=Math.max(roadError,Math.abs(hits[0].point.y-a.y));}}
 let landChecks=0,landMissing=0,rimErr=0,maxRim=0,maxRise=0,maxSlope=0;
 const cutGroup=scene.getObjectByName('Virtual cut slopes and shoulders');
 for(let s=real.coastRevision.from+1;s<real.coastRevision.to-1;s+=3){const i=Math.round(simulatedRenderStations.rowAtStation(s)),p=P[i],right=R[i],station=simulatedRenderStations.stationAtRow(i),width=real.coastRevision.shoulderAtStation(station);for(const side of [-1,1]){const rim=side<0?simulatedWidths.left[i]:simulatedWidths.right[i],x=p.x+right.x*side*rim,z=p.z+right.z*side*rim,gy=meshH(x,z);maxRim=Math.max(maxRim,rim);maxRise=Math.max(maxRise,gy-p.y);if(rim-width>.1)maxSlope=Math.max(maxSlope, Math.max(0,gy-p.y)/(rim-width));for(const off of [width+.01,Math.max(width+.01,(width+rim)/2),rim,rim+.08]){landChecks++;const xx=p.x+right.x*side*off,zz=p.z+right.z*side*off;r.set(new V3(xx,p.y+20,zz),down);r.near=0;r.far=100;const hits=r.intersectObjects([terrain,cutGroup],true);if(!hits.length)landMissing++;else if(off===rim)rimErr=Math.max(rimErr,Math.abs(hits[0].point.y-gy));}}}
 let legacyChecks=0,legacyHits=0;const overlays=scene.children.filter(m=>m.name==='Legacy standalone shoulder overlay');
 for(let s=real.coastRevision.from+2;s<real.coastRevision.to-2;s+=2){const p=at(s,mkPose());for(const side of [-1,1])for(const offset of [3.8,5.0]){const x=p.p.x+p.r.x*side*offset,z=p.p.z+p.r.z*side*offset;r.set(new V3(x,p.p.y+10,z),down);r.near=0;r.far=30;legacyChecks++;legacyHits+=r.intersectObjects(overlays,true).length?1:0;}}
 proof={roadChecks,roadMissing,roadError,poseLaneDistance,profileError,gradeError,stationError,landChecks,landMissing,rimErr,maxRim,maxRise,maxSlope,legacyChecks,legacyHits,legacyMeshes:overlays.length,legacyOmitted:+document.documentElement.dataset.coastRevisionLegacyShoulderOmitted,range:[real.coastRevision.from,real.coastRevision.to],widths:[real.coastRevision.widthAtStation(real.coastRevision.from),real.coastRevision.shoulderAtStation(real.coastRevision.from)],materials:road.material.length,braking:Math.min(...local.map(s=>previewRideCorner(rideCornerPoint,s,11).maxSpeed)),cityBuildings:window.vrideSimulatedCityQa?.()?.stats?.mountedBuildings??0,routeAudit:JSON.parse(document.documentElement.dataset.simulatedRouteAudit||'{}'),fillets:JSON.parse(document.documentElement.dataset.coastFillets||'{}')};window.__coastFilletAudit=proof;}
 try{const s=center+offset,p=at(s,mkPose()),ahead=at(s+18,mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);renderer.render(scene,camera);return {station:s,offset,position:p.p.toArray(),forward:p.t.toArray(),length:LEN,ascent:real.simulation.ascentMeters,proof,frame:renderer.domElement.toDataURL('image/png')};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',default='sim-coast-hoeken-noordwijk');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 result=[]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline coast QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:75,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
   center=19095.30 if 'noordwijk-hoeken' in a.route else 22766.44
   for off in [-35,-15,0,15,35]:
    res=page.evaluate('v=>window.__coastFilletProof(...v)',[center,off]);assert res and 'frame' in res,{'result':res,'errors':err};png=res.pop('frame');(a.out/('corner-'+str(off)+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));result.append(res);print(json.dumps({'frame':{k:v for k,v in res.items() if k!='proof'},'proof':res['proof'] if not off else {'roadChecks':res['proof']['roadChecks'],'roadMissing':res['proof']['roadMissing']},'errors':err}),flush=True)
   assert not err,err;ctx.close();browser.close()
  x=result[0]['proof'];assert x['fillets']['accepted']>=350 and x['materials']==3 and x['widths']==[1.25,1.35] and x['braking']<6 and x['fillets']['maxShift']<1 and x['cityBuildings']==52 and x['roadChecks']>=220 and x['roadMissing']==0 and x['landChecks']>80 and x['landMissing']==0 and x['legacyChecks']>80 and x['legacyHits']==0 and x['legacyMeshes']==2 and x['legacyOmitted']>35 and x['maxRim']<=3.201 and x['rimErr']<.35 and x['roadError']<.1 and x['poseLaneDistance']<.01 and x['profileError']<1e-7 and x['gradeError']<1e-9 and x['stationError']<1e-7,x
  (a.out/'proof.json').write_text(json.dumps(result,indent=2))
 finally:server.shutdown()
if __name__=='__main__':main()
