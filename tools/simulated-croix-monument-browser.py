"""Offline actual SIM Marmotte summit scenes, no account, trainer or external calls."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,subprocess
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
if(SIM_ROUTE&&testTrainerEnabled&&real.terrainOriginEPSG2154)window.__croixBrowser=(kind='cross')=>{
 const o=real.terrainOriginEPSG2154,x=951305.8338303133-o[0],z=o[1]-6463806.765138797,groundY=meshH(x,z),near=simulatedRoadIndex.nearest(x,z,75),anchorM=near?.segmentProgressMeters,anchorD=near?.d;
 const qa=window.vrideSimulatedCroixMonumentQa?.(),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone(),r=new THREE.Raycaster(),down=new V3(0,-1,0);
 const frame=s=>{const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());camera.position.set(p.p.x,p.p.y+1.62,p.p.z);if(ahead.p.distanceTo(p.p)>.2)camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);else camera.lookAt(p.p.x+p.t.x*18,p.p.y+1.55,p.p.z+p.t.z*18);camera.updateMatrixWorld(true);return p;};
 const cast=(xx,y,zz,object)=>{r.set(new V3(xx,y,zz),down);r.near=0;r.far=100;return r.intersectObject(object,true);};
 try{
  let s,view=null;
  if(kind==='cross'||kind==='sign'){
   if(!Number.isFinite(anchorM)||anchorD>60||kind==='sign'&&!qa?.sign)return null;const target=kind==='sign'?new V3(qa.sign.x,Math.max(...qa.sign.supports.map(q=>q[1]))+2.05,qa.sign.z):new V3(x,groundY+3.5,z),candidates=[],targetStation=kind==='sign'?qa.sign.stationM:anchorM;
   for(let t=Math.max(0,targetStation-230);t<=Math.min(LEN-1,targetStation+(kind==='sign'?-1:80));t+=2){frame(t);const v=target.clone().project(camera),d=camera.position.distanceTo(target);if(v.z>=-1&&v.z<=1&&Math.abs(v.x)<.93&&Math.abs(v.y)<.91&&d>12&&d<125)candidates.push({station:t,d,projectX:v.x,projectY:v.y,score:Math.abs(v.x)*15+Math.abs(d-(kind==='sign'?22:25))});}
   for(const c of candidates.sort((a,b)=>a.score-b.score).slice(0,16)){frame(c.station);const d=target.clone().sub(camera.position);r.set(camera.position,d.clone().normalize());r.near=.1;r.far=d.length()-.05;const walls=scene.getObjectByName('Virtual cut slopes and shoulders')?.children.filter(m=>m.name==='Virtual rendered cut wall')??[];if(!r.intersectObject(terrain,true).length&&!r.intersectObjects(walls,false).length){view=c;break;}}
   if(!view)return {noView:true,anchorM,anchorD,candidates:candidates.length};s=view.station;
  }else if(kind==='valley'){
   const climb=real.climbs.find(c=>c.id.endsWith(':telegraphe'));if(!climb)return null;s=Math.max(0,climb.startMeters+250);
  }else{
   const climb=real.climbs.find(c=>c.id.endsWith(':'+kind));if(!climb)return null;s=Math.min(LEN-2,climb.summitMeters-45);
  }
  const p=frame(s);st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);scene.updateMatrixWorld(true);
  let proof={kind,station:s,p:[p.p.x,p.p.y,p.p.z],snow:terrainSnowlineAt(p.p.y),weatherMode:settings.weather,routeRainOptIn:telegrapheRainOptedIn,franceRouteWeatherEnabled,rain:rainU.uRain.value,hasRealCross:!!qa,length:LEN,ascent:real.simulation.ascentMeters};
  if(kind==='cross'||kind==='sign'){
   let misses=[],roadRays=0,roadMissing=0,roadError=0,foundationRays=0,foundationMissing=0,foundationError=0,minFootRoad=Infinity,markerHits=0;
   for(let t=Math.max(0,anchorM-85);t<=Math.min(LEN-.5,anchorM+85);t+=5)for(const lane of [-2.4,0,2.4]){roadRays++;const a=sampleRoadContact(t,lane,{});if(!a){roadMissing++;misses.push({station:t,lane,reason:'contact-null'});continue;}const hits=cast(a.x,a.y+10,a.z,road);if(!hits.length){roadMissing++;misses.push({station:t,lane,reason:'ray-miss',x:a.x,y:a.y,z:a.z});}else roadError=Math.max(roadError,Math.abs(hits[0].point.y-a.y));}
   if(qa){for(const a of qa.ring){foundationRays++;const hits=cast(a.x,a.y+25,a.z,terrain);if(!hits.length)foundationMissing++;else foundationError=Math.max(foundationError,Math.abs(hits[0].point.y-a.y));minFootRoad=Math.min(minFootRoad,simulatedRoadIndex.nearest(a.x,a.z,60)?.d??Infinity);}
    const marker=scene.getObjectByName('Croix du col de la Croix de Fer');if(marker){const center=new V3(x,qa.baseY+3.3,z),d=center.clone().sub(camera.position);r.set(camera.position,d.clone().normalize());r.near=0;r.far=d.length()+1;markerHits=r.intersectObject(marker,true).length;}}
   let signRays=0,signMissing=0,signGroundError=0,minSignRoad=Infinity,signVisible=false;
   if(qa?.sign){for(const [x,y,z] of qa.sign.supports){signRays++;const hits=cast(x,y+20,z,terrain);if(!hits.length)signMissing++;else signGroundError=Math.max(signGroundError,Math.abs(hits[0].point.y-y));minSignRoad=Math.min(minSignRoad,simulatedRoadIndex.nearest(x,z,24)?.d??Infinity);}if(kind==='sign'){const m=scene.getObjectByName('Authored Croix de Fer pass identification board');if(m){const target=m.children[0].position.clone(),dir=target.clone().sub(camera.position);r.set(camera.position,dir.normalize());r.near=.1;r.far=target.distanceTo(camera.position)+1;signVisible=r.intersectObject(m,true).length>0;}}}
   const endpointProbes=[];if(SIM_ROUTE_ID==='sim-summit-connector-reverse')for(const station of [0,.1,1,5]){const a=sampleRoadContact(station,2.4,{}),hits=a?cast(a.x,a.y+10,a.z,road):[];endpointProbes.push({station,lane:2.4,contact:!!a,rayHit:!!hits.length,error:hits.length?Math.abs(hits[0].point.y-a.y):null});}
   proof={...proof,anchorM,anchorD,view,qa,roadRays,roadMissing,misses,endpointProbes,roadError,foundationRays,foundationMissing,foundationError,minFootRoad,markerHits,signRays,signMissing,signGroundError,minSignRoad,signVisible};
  }
  renderer.render(scene,camera);return {proof,png:renderer.domElement.toDataURL('image/png')};
 }finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');p.add_argument('--baseline',action='store_true');p.add_argument('--source-commit');p.add_argument('--context',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=subprocess.check_output(['git','show',a.source_commit+':ride.html'],cwd=ROOT).decode('utf-8') if a.source_commit else (ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline summit QA: account deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-marmotte-croix','sim-reverse-marmotte-croix']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:75}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
    kinds=(['cross']+([] if a.baseline else ['sign']) if 'croix' in rid or 'connector' in rid else [])+(['glandon','telegraphe','galibier','valley'] if a.context else [])
    for kind in kinds:
     res=page.evaluate('v=>window.__croixBrowser(v)',kind);assert not err,err
     if not res:continue
     assert 'png' in res,{'route':rid,'kind':kind,'result':res};png=res.pop('png');(a.out/(rid+'-'+kind+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));print(json.dumps({'route':rid,'kind':kind,'result':res,'errors':err}),flush=True)
     if kind in ('cross','sign') and not a.baseline:
      x=res['proof'];known_endpoint=(rid=='sim-summit-connector-reverse' and x['roadMissing']==1 and x['misses'][0]['station']==0 and x['misses'][0]['lane']==2.4 and x['misses'][0]['reason']=='ray-miss' and all(v['rayHit'] for v in x['endpointProbes'] if v['station']>0)) # reproduced on baseline 5e2a650
      assert x['qa'] and x['qa']['stats']['grounded'] and (x['roadMissing']==0 or known_endpoint) and x['roadError']<.10 and x['foundationMissing']==0 and x['foundationError']<.02 and x['minFootRoad']>=6.5,x
      if kind=='sign':assert x['signRays']==2 and x['signMissing']==0 and x['signGroundError']<.02 and x['minSignRoad']>=5.5 and x['signVisible'],x
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
