"""Offline actual animation frame QA for cut-wall normals. No trainer/account writes.
Only served HTML is instrumented; candidate runtime follows its ordinary direct/composer path.
"""
import argparse,base64,functools,http.server,json,pathlib,subprocess,sys,threading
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
if(testTrainerEnabled&&SIM_ROUTE&&window.__qaNormalWall!==undefined){
 const qa=window.__qaNormalWall;
 if(++qa.frames>=4&&qa.frames<=6){
  qa.images.push(renderer.domElement.toDataURL());
  if(qa.frames===6){
   const wallGroup=scene.getObjectByName('Virtual cut slopes and shoulders'),walls=wallGroup.children.filter(o=>o.name==='Virtual rendered cut wall');
   let normalCount=0,zeroNormals=0,invalidNormals=0,maxUnitError=0,minFaceDot=1,faceDegens=0,wallTriangles=0;
   for(const m of walls){const n=m.geometry.attributes.normal,p=m.geometry.attributes.position;wallTriangles+=p.count/3;
    for(let i=0;i<n.count;i++){const len=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));normalCount++;if(!Number.isFinite(len))invalidNormals++;else{if(len<1e-6)zeroNormals++;maxUnitError=Math.max(maxUnitError,Math.abs(1-len));}}
    for(let i=0;i<p.count;i+=3){const a=new V3().fromBufferAttribute(p,i),b=new V3().fromBufferAttribute(p,i+1),c=new V3().fromBufferAttribute(p,i+2),f=b.sub(a).cross(c.sub(a)),mag=f.length();if(mag<1e-10){faceDegens++;continue;}f.multiplyScalar(1/mag);for(let j=i;j<i+3;j++){const v=new V3().fromBufferAttribute(n,j);minFaceDot=Math.min(minFaceDot,v.dot(f));}}
   }
   const r=new THREE.Raycaster(),down=new V3(0,-1,0),cast=(x,y,z,obj)=>{r.set(new V3(x,y,z),down);r.near=0;r.far=80;return (Array.isArray(obj)?r.intersectObjects(obj,false):r.intersectObject(obj,true))[0]?.point.y;};
   const roadProof={count:0,missing:0,buried:0,error:0};for(let ss=Math.max(0,st.s-80);ss<Math.min(LEN-.1,st.s+80);ss+=4)for(const lane of [-2.4,0,2.4]){roadProof.count++;const q=sampleRoadContact(ss,lane,{});if(!q){roadProof.missing++;continue;}const h=cast(q.x,q.y+15,q.z,road),t=cast(q.x,q.y+15,q.z,terrain),w=cast(q.x,q.y+15,q.z,walls);if(!Number.isFinite(h))roadProof.missing++;else roadProof.error=Math.max(roadProof.error,Math.abs(h-q.y));if((t??-Infinity)>q.y+.1||(w??-Infinity)>q.y+.1)roadProof.buried++;}
   const sourceProof={foundation:0,missingFoundation:0,maxFoundationError:0,plants:0,missingPlants:0,maxPlantError:0,roofs:0,missingRoofs:0,pilotRoots:0,missingPilotRoots:0,maxPilotRootError:0,pilotVisible:0,pilotProjectedBounds:[1,1,-1,-1]};const source=window.vrideSimulatedSellaValleyQa?.();
   if(source){for(const b of source.buildings){if(b.zone!=='Colfosco')continue;const roof=scene.getObjectByName(`${b.id} ${b.zone} roof`);if(roof){const x=(b.roof[0]+b.roof[3]+b.roof[6])/3,y=(b.roof[1]+b.roof[4]+b.roof[7])/3,z=(b.roof[2]+b.roof[5]+b.roof[8])/3,h=cast(x,y+20,z,roof);sourceProof.roofs++;if(!Number.isFinite(h)||Math.abs(h-y)>.02)sourceProof.missingRoofs++;}
    for(let i=0;i<b.foundationEdges.length;i+=Math.max(1,Math.floor(b.foundationEdges.length/18))){const a=b.foundationEdges[i][0],h=meshH(a[0],a[2]),hit=cast(a[0],h+25,a[2],terrain);sourceProof.foundation++;if(!Number.isFinite(hit))sourceProof.missingFoundation++;else sourceProof.maxFoundationError=Math.max(sourceProof.maxFoundationError,Math.abs(hit-h));}}
    const plants=source.plants.filter(p=>p.zone==='Colfosco');for(let i=0;i<plants.length;i+=Math.max(1,Math.floor(plants.length/50))){const a=plants[i],h=cast(a.x,a.y+25,a.z,terrain);sourceProof.plants++;if(!Number.isFinite(h))sourceProof.missingPlants++;else sourceProof.maxPlantError=Math.max(sourceProof.maxPlantError,Math.abs(h-a.y));}}
   if(source?.forestPilot){for(const a of source.forestPilot){const q=new V3(a.x,a.y+a.h*.6,a.z).project(camera);if(q.x>=-1&&q.x<=1&&q.y>=-1&&q.y<=1&&q.z>=-1&&q.z<=1){sourceProof.pilotVisible++;const b=sourceProof.pilotProjectedBounds;b[0]=Math.min(b[0],q.x);b[1]=Math.min(b[1],q.y);b[2]=Math.max(b[2],q.x);b[3]=Math.max(b[3],q.y);}}for(let i=0;i<source.forestPilot.length;i+=13){const a=source.forestPilot[i],h=cast(a.x,a.y+25,a.z,terrain);sourceProof.pilotRoots++;if(!Number.isFinite(h))sourceProof.missingPilotRoots++;else sourceProof.maxPilotRootError=Math.max(sourceProof.maxPilotRootError,Math.abs(h-a.y));}}
   const ctx=renderer.getContext();window.__qaWallResult={images:qa.images,station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),composer:!!(composer&&activeGraphicsProfile.composerEnabled),detail:settings.graphicsDetail,contextLost:ctx.isContextLost(),fog:scene.fog.color.toArray(),rain:rainU.uRain.value,exposure:renderer.toneMappingExposure,bloom:bloom?.enabled??null,rays:rays?.enabled??null,wallTriangles,normalCount,zeroNormals,invalidNormals,maxUnitError,minFaceDot,faceDegens,roadProof,sourceProof,sourceStats:source?.stats??null,length:LEN,ascent:real?.simulation.ascentMeters};window.__qaNormalWall=undefined;
  }
 }
}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--detail',type=int,action='append');p.add_argument('--route',action='append');p.add_argument('--station',type=float);p.add_argument('--weather',action='append',choices=['golden','rain','mist']);p.add_argument('--baseline-commit');p.add_argument('--expect-safe',action='store_true');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=subprocess.check_output(['git','show',a.baseline_commit+':ride.html'],cwd=ROOT).decode('utf-8') if a.baseline_commit else (ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' if 'rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);' in html else 'else composer.render();';assert html.count(needle)==1;html=html.replace(needle,needle+PROBE,1);html=html.replace('function tick() {','function tick() {\n if(testTrainerEnabled&&SIM_ROUTE&&window.__qaNormalWall!==undefined){st.s=window.__qaNormalWall.station;st.v=0;} ',1)
 # expose simple station/weather selector after top-level variables initialized
 m=html.rfind('</script>');# inject inside actual module, not last normal script
 import re
 m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+'''\nwindow.__qaStartWall=(station,weather)=>{st.s=station;st.v=0;overrideSimulatedWeatherByUser();applyWeatherMode(weather,true,false);window.__qaWallResult=null;window.__qaNormalWall={station,frames:0,images:[]};};'''+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline cut normal QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for detail in a.detail or [35,75]:
    for rid in a.route or ['sim-sellaronda-forward','sim-sellaronda-reverse']:
     ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
     station=a.station if a.station is not None else (1743.5 if rid=='sim-sellaronda-forward' else 49462 if rid=='sim-sellaronda-reverse' else 0)
     for weather in a.weather or ['golden']:
      page.evaluate('([s,w])=>window.__qaStartWall(s,w)',[station,weather]);page.wait_for_function('!!window.__qaWallResult',timeout=180000);res=page.evaluate('window.__qaWallResult');images=res.pop('images');name=f'{rid}-{detail}-{weather}';(a.out/(name+'.json')).write_text(json.dumps(res,indent=2));[ (a.out/(name+f'-{i}.png')).write_bytes(base64.b64decode(img.split(',',1)[1])) for i,img in enumerate(images) ];print(json.dumps({'name':name,'proof':res,'errors':err}),flush=True);assert not err and not res['contextLost'] and res['composer']==(detail>=55);assert res['roadProof']['missing']==res['roadProof']['buried']==0 and res['roadProof']['error']<.1,res
      if a.expect_safe:assert res['zeroNormals']==res['invalidNormals']==0 and res['maxUnitError']<.00001 and res['minFaceDot']>=.25-.00001,res
      if res['sourceStats']:assert res['sourceProof']['missingFoundation']==res['sourceProof']['missingPlants']==res['sourceProof']['missingRoofs']==0 and res['sourceProof']['maxFoundationError']<.02 and res['sourceProof']['maxPlantError']<.02,res
      if res['sourceStats'] and res['sourceStats'].get('forestPilotRoots'):assert res['sourceProof']['pilotRoots']>=20 and res['sourceProof']['missingPilotRoots']==0 and res['sourceProof']['maxPilotRootError']<.02,res
     ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
