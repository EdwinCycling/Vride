"""Offline actual animation-frame and cut/road ray test for the French cut rim candidate."""
import argparse, sys, pathlib, re, json,base64,threading,functools,http.server
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--out',type=pathlib.Path,required=True);parser.add_argument('--baseline',action='store_true');parser.add_argument('--single',action='store_true',help='Only one station per direction, except connector R runs both slit and 75.52m.');parser.add_argument('routes',nargs='*');args=parser.parse_args();out=args.out;out.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
html=(ROOT/'ride.html').read_text(encoding='utf-8');old='terrainMaterial:terrainMat,terrainAppearance,coastal:SIM_COAST,onCutFace:';new='terrainMaterial:terrainMat,terrainAppearance,coastal:SIM_COAST,rimGrid:SIM_ROUTE&&real.terrainOriginEPSG2154?{x0:X0,z0:Z0,step:TC}:null,onCutFace:'
assert old in html or new in html
html=html.replace(new,old) if args.baseline else html.replace(old,new)
needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' if 'rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' in html else 'else composer.render();';assert html.count(needle)==1;
probe=r'''if(window.__graphicCapture&&--window.__graphicCapture.frames===0){const cap=window.__graphicCapture;window.__graphicCapture=null;const png=()=>renderer.domElement.toDataURL();const shots={normal:png()};const meta={camera:camera.position.toArray(),sky:sky.position.toArray(),dome:dome.position.toArray(),cloud:skyCloudPlane.position.toArray(),composer:activeGraphicsProfile.composerEnabled,exposure:renderer.toneMappingExposure,sun:sun.intensity,hemi:hemi.intensity,fog:scene.fog.density,station:st.s};const r=new THREE.Raycaster(),hits=[],walls=scene.getObjectByName('Virtual cut slopes and shoulders').children.filter(m=>m.name==='Virtual rendered cut wall');
const screenRays=[];for(const [x,y] of [[359,336],[358,337],[355,339],[350,343],[349,344],[345,347],[344,349],[350,339],[350,348],[357,343],[365,332]]){r.setFromCamera(new THREE.Vector2((x+.5)/1240*2-1,1-(y+.5)/820*2),camera);r.near=.1;r.far=camera.far;const th=r.intersectObject(terrain,true)[0],wh=r.intersectObjects(walls,false)[0];screenRays.push({pixel:[x,y],terrain:th?{d:th.distance,p:th.point.toArray()}:null,wall:wh?{d:wh.distance,p:wh.point.toArray()}:null});}
const rims=[];let total=0,noTerrain=0,noWall=0,maxGap=0,neg=0,maxPenetration=0;const row=Math.round(simulatedStations.rowAtStation(st.s));for(let i=Math.max(0,row-9);i<Math.min(P.length-1,row+18);i++)for(const side of [-1,1]){const widths=side<0?simulatedWidths.left:simulatedWidths.right,outer=n=>({x:Math.fround(P[n].x+R[n].x*side*widths[n]),z:Math.fround(P[n].z+R[n].z*side*widths[n])}),a=outer(i),b=outer(i+1);for(let t=.05;t<1;t+=.1){const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,dx=b.x-a.x,dz=b.z-a.z,mag=Math.hypot(dx,dz)||1,ux=-dz/mag*side,uz=dx/mag*side,ref=meshH(x,z),cast=(xx,zz,obj)=>{r.set(new V3(xx,ref+40,zz),new V3(0,-1,0));r.near=0;r.far=80;return (Array.isArray(obj)?r.intersectObjects(obj,false):r.intersectObject(obj,true))[0]?.point.y;};const wallY=cast(x-.015*ux,z-.015*uz,walls),terrainY=cast(x+.015*ux,z+.015*uz,terrain);total++;if(!Number.isFinite(terrainY))noTerrain++;if(!Number.isFinite(wallY))noWall++;if(Number.isFinite(wallY)&&Number.isFinite(terrainY)){const diff=terrainY-wallY;if(diff>maxGap){maxGap=diff;rims.push({side,row:i,t,x,z,terrainY,wallY,diff,station:simulatedStations.stationAtRow(i+t)});}if(diff<0){neg++;maxPenetration=Math.max(maxPenetration,-diff);}}}}
const roadAudit={count:0,missing:0,knownEndpointFringe:0,maxError:0,buried:0,errorExamples:[]};for(let ss=Math.max(0,st.s-35);ss<Math.min(LEN-.1,st.s+40);ss+=3)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(ss,lane,{});if(!q){roadAudit.missing++;roadAudit.errorExamples.push({station:ss,lane,reason:'contact-null'});continue;}r.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));r.near=0;r.far=20;const rh=r.intersectObject(road,true)[0],th=r.intersectObject(terrain,true)[0],wh=r.intersectObjects(walls,false)[0];if(!rh){roadAudit.missing++;if(SIM_ROUTE_ID==='sim-summit-connector-reverse'&&ss===0&&lane===2.4)roadAudit.knownEndpointFringe++;roadAudit.errorExamples.push({station:ss,lane,reason:'ray-miss'});}else roadAudit.maxError=Math.max(roadAudit.maxError,Math.abs(rh.point.y-q.y));if((th?.point.y??-Infinity)>q.y+.10||(wh?.point.y??-Infinity)>q.y+.10){roadAudit.buried++;roadAudit.errorExamples.push({station:ss,lane,th:th?.point.y,wh:wh?.point.y,y:q.y});}}
meta.wallTriangles=walls.reduce((sum,m)=>sum+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);meta.roadAudit=roadAudit;meta.length=LEN;meta.ascent=real.simulation.ascentMeters;meta.screenRays=screenRays;meta.rimAudit={total,noTerrain,noWall,maxGap,maxPenetration,neg,largest:rims.slice(-5)};for(const [u,v] of [[.5,.20],[.68,.37],[.7,.42],[.79,.4],[.23,.52],[.26,.56]]){r.setFromCamera(new THREE.Vector2(u*2-1,1-v*2),camera);r.near=.1;r.far=camera.far;const hit=r.intersectObject(terrain,true)[0];hits.push({u,v,terrain:hit?{p:hit.point.toArray(),distance:hit.distance,snow:terrainSnowlineAt(hit.point.y)}:null});}window.__graphicResult={shots,meta,hits};};'''
assert needle in html;html=html.replace(needle,needle+'\n'+probe)
match=re.search(r'<script type="module">([\s\S]*?)</script>',html);html=html[:match.end(1)]+'''\nwindow.__seekGraphic=s=>{st.s=s===-1?LEN-75.51957363009976:s===-2?LEN-1:s; st.v=0; window.__graphicResult=null;window.__graphicCapture={frames:4};};'''+html[match.end(1):]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 def offline(route):
  url=route.request.url
  if not url.startswith(base+'/'):return route.abort()
  path=urlparse(url).path
  if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
  if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline graphics QA.')
  if path.startswith('/api/'):return route.abort()
  return route.continue_()
 for rid in args.routes or ['sim-summit-connector-reverse']:
  ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:75}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
  if 'marmotte' in rid:
   anchor=98158.95535667619 if 'reverse' in rid else 79795.52464332565;stations=[anchor-15,anchor]
  else:stations=[0,75.51957363009976] if 'reverse' in rid else [-2,-1]
  if args.single and 'marmotte' in rid:stations=stations[-1:]
  for s in stations:
   page.evaluate('s=>window.__seekGraphic(s)',s);page.wait_for_function('!!window.__graphicResult',timeout=90000);res=page.evaluate('window.__graphicResult');shots=res.pop('shots');proof={'rid':rid,'requested':s,'result':res,'errors':err};print(json.dumps(proof),flush=True);(out/(rid+'-'+str(s)+'-proof.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8')
   assert not err,err
   x=res['meta']['roadAudit'];assert x['count']>0 and x['missing']==x['knownEndpointFringe'] and x['maxError']<.10 and x['buried']==0,x
   if not args.baseline and rid=='sim-summit-connector-reverse' and s==0:
    assert all(v.get('wall') and v['wall']['d']<25 for v in res['meta']['screenRays'][:7]),res
   for name,png in shots.items():(out/(rid+'-'+str(s)+'-'+name+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
  ctx.close()
 browser.close()
server.shutdown()
