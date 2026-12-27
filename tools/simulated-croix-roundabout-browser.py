"""Native QA for one physical Croix roundabout used by two logical passages."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,os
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
if(croixRoundaboutOwner&&testTrainerEnabled)window.__croixRoundaboutActual=()=>{
 const owner=croixRoundaboutOwner,rev=SIM_ROUTE_ID.includes('-reverse-'),ring=owner.ring,forward1=owner.entry.station+11/ring.arc.at(-1)*(owner.repeat.station-owner.entry.station),forward2=owner.repeat.station+11/ring.arc[ring.exit]*(owner.exit.station-owner.repeat.station),pair=rev?[LEN-forward1,LEN-forward2]:[forward1,forward2],ray=new THREE.Raycaster(),down=new V3(0,-1,0),frames=[],poses=[],oldS=st.s;
 let checks=0,misses=0,multiple=0,error=0,center=0,occlusion=0,landMissing=0,minGap=Infinity,maxGap=0,edgeMisses=0;
 const sourceMetrics=[];
 const collect=(s)=>{const pose=at(s,mkPose()),grade=gradeAtCourseStation(s),rawGrade=rawGradeAtCourseStation(s),sourceY=sourceElevationAt(s);sourceMetrics.push({s,grade,rawGrade,sourceY,stationInverse:simulatedRenderStations.stationAtRow(renderRowAtStation(s)),sourceGrade:simulatedStations.gradeAt(s),sourceElevation:simulatedStations.elevationAt(s)});for(const lane of [-2.4,-1.2,0,1.2,2.4]){const a=sampleRoadContact(s,lane,{});checks++;if(!a){misses++;continue;}if(!lane)center=Math.max(center,Math.hypot(pose.p.x-a.x,pose.p.z-a.z));ray.set(new V3(a.x,a.y+10,a.z),down);ray.near=0;ray.far=40;const hs=ray.intersectObject(road,false),h=hs[0],g=ray.intersectObject(terrain,true)[0];if(!h)misses++;else{error=Math.max(error,Math.abs(h.point.y-a.y));if(hs.some(v=>Math.abs(v.point.y-h.point.y)>.01))multiple++;}if(!g)landMissing++;else{const gap=a.y-g.point.y;minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);if(gap<.025)occlusion++;}}
 const a=sampleRoadContact(s,0,{});for(const offset of [-.65,.65]){const x=a.x+a.tx*offset,z=a.z+a.tz*offset,y=nativeStandaloneTyreHeight(standaloneRideSurface,a.ratio,s,x,z,a.y);ray.set(new V3(x,y+5,z),down);const hit=ray.intersectObject(road,false)[0];if(!hit||!Number.isFinite(y)||Math.abs(hit.point.y-y)>.01)edgeMisses++;}}
 const rows=new Set([owner.physicalPatch.startSpan,owner.physicalPatch.endSpan,owner.entryRow,owner.repeatRow,owner.exitRow-1]);for(let k=0;k<12;k++)rows.add(Math.floor(owner.physicalPatch.startSpan+k*(owner.physicalPatch.endSpan-owner.physicalPatch.startSpan)/11));for(const i of rows)collect((owner.renderStations[i]+owner.renderStations[i+1])*.5);for(const s of pair)for(const d of [-.6,0,.6])collect(s+d);
 for(let pass=0;pass<pair.length;pass++)for(let frame=0;frame<3;frame++){const station=pair[pass]+frame*.6,p=at(station,mkPose()),ahead=at(station+13,mkPose());st.s=station;at(station,pose);updateSimulatedScenery(p.p.x,p.p.z,uTime.value,station,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);
 stepWeather(0);const rider=sampleRoadContact(station,0,{}),lights=rideTimeFx.step({mode:normalizeRideTime(settings.rideTimeMode),elapsed:0,route:real.name,pose:rider,roadAhead:sampleRoadContact(station+25,0,{}),weather:visualWx,skyUniforms:dome.material.uniforms,renderAt:performance.now()});rideCloudLayers.update(uTime.value,camera,visualWx,lights.night,settings.worldWindFrom,settings.windBeaufort);sun.target.position.copy(p.p).addScaledVector(p.t,70);sun.position.copy(sun.target.position).addScaledVector(sunDir,350);const sn=camera.position.clone().addScaledVector(sunDir,1000).project(camera);rays.uniforms.uSunUv.value.set(sn.x*.5+.5,sn.y*.5+.5);rays.uniforms.uAmt.value=.25*visualWx.rays*activeGraphicsProfile.raysScale*smooth(.1,.6,camera.getWorldDirection(new V3()).dot(sunDir));nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,performance.now());frames.push({pass,frame,png:renderer.domElement.toDataURL('image/png')});poses.push({station,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),contact:[rider.x,rider.y,rider.z],grade:gradeAtCourseStation(station),elevation:sourceElevationAt(station)});}
 st.s=oldS;return {frames,poses,pair,owner:JSON.parse(document.documentElement.dataset.croixRoundaboutOwner),length:LEN,ascent:real.simulation.ascentMeters,sourceMetrics,checks,misses,error,multiple,center,occlusion,landMissing,minGap,maxGap,edgeMisses,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),rails:document.documentElement.dataset.simulatedBridgeRails,roof:window.__roofStats??null};
};
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',choices=['F','R'],action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):];results=[]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.environ.get('VRIDE_QA_CHROME',r'C:\Program Files\Google\Chrome\Application\chrome.exe'),headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   for direction in a.route or ['F','R']:
    route=('sim-marmotte-' if direction=='F' else 'sim-reverse-marmotte-')+'croix'
    def offline(req):
     url=req.request.url
     if not url.startswith(base+'/'):return req.abort()
     path=urlparse(url).path
     if path=='/ride.html':return req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
     if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return req.fulfill(status=200,content_type='text/javascript',body='// Offline Croix roundabout QA.')
     if path.startswith('/api/'):return req.abort()
     return req.continue_()
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:85,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and any(v in msg.text for v in ['Shader Error','WebGLProgram','INVALID_OPERATION']) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1&qaCroixRoundabout=on',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);d=page.evaluate('()=>window.__croixRoundaboutActual()');assert d,err
    for f in d.pop('frames'):(a.out/f'{direction}-{f["pass"]}-{f["frame"]}.png').write_bytes(base64.b64decode(f['png'].split(',',1)[1]))
    d['errors']=err;d['direction']=direction;results.append(d);print(json.dumps({k:v for k,v in d.items() if k!='sourceMetrics'}),flush=True);(a.out/'proof.json').write_text(json.dumps(results,indent=2));ctx.close()
   browser.close()
  for d in results:
   assert d['composer'] and not d['contextLost'] and not d['errors'] and d['misses']==0 and d['error']<.01 and d['center']<.01 and d['multiple']==0 and d['landMissing']==d['occlusion']==d['edgeMisses']==0,d
   assert all(abs(q['s']-q['stationInverse'])<1e-6 and q['rawGrade']==q['sourceGrade'] and q['sourceY']==q['sourceElevation'] for q in d['sourceMetrics'])
 finally:server.shutdown()
if __name__=='__main__':main()
