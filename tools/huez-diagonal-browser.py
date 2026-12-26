"""Offline exact normal Huez screen ray P0 diagnosis; fixture-only HTML instrumentation."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,subprocess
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
if(window.__huezDiagonalCapture&&--window.__huezDiagonalCapture.frames===0){
 window.__huezDiagonalCapture=null;
 const visible=[];scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;visible.push(o);});
 const ray=new THREE.Raycaster(),width=renderer.domElement.width,height=renderer.domElement.height,pixels=[[26,20],[47,40],[69,60],[90,80],[111,100],[132,120],[180,165],[225,209],[260,245],[300,268],[90,50],[90,100]],results=[];
 for(const [x,y] of pixels){ray.setFromCamera(new THREE.Vector2((x+.5)/1240*2-1,1-(y+.5)/820*2),camera);ray.far=camera.far;const hits=ray.intersectObjects(visible,false).slice(0,5).map(h=>{const o=h.object,p=o.geometry.attributes.position,f=h.face,tri=f?[f.a,f.b,f.c].map(i=>new V3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).toArray()):null,m=Array.isArray(o.material)?o.material[f?.materialIndex??0]:o.material,q=simulatedRoadIndex?.nearest(h.point.x,h.point.z,60),gy=meshH(h.point.x,h.point.z),row=q?Math.round(simulatedStations.rowAtStation(q.segmentProgressMeters)):null;return {name:o.name,parent:o.parent?.name,geometry:o.geometry.type,material:m?.type,color:m?.color?.getHexString(),side:m?.side,opacity:m?.opacity,faceIndex:h.faceIndex,instanceId:h.instanceId,distance:h.distance,point:h.point.toArray(),triangle:tri,ground:gy,gap:h.point.y-gy,nearRoad:q?{station:q.segmentProgressMeters,d:q.d,y:q.y,side:q.side,row,center:row!==null?P[row].toArray():null,centerGround:row!==null?meshH(P[row].x,P[row].z):null}:null};});results.push({pixel:[x,y],direction:ray.ray.direction.toArray(),hits});}
 const supportMeshes=visible.filter(m=>m.name==='Virtual derived downhill shoulder fill'||m.name==='Virtual road embankment'),upper=simulatedRoadIndex.nearest(-14355.5,12641.15,30)?.segmentProgressMeters;
 const supportAudit={count:0,missing:0,buried:0,supportIntrusion:0,error:0,upperStation:upper??null};for(const center of [st.s,upper].filter(Number.isFinite))for(let s=Math.max(0,center-20);s<=Math.min(LEN-1,center+20);s+=5)for(const lane of [-3.35,-2.4,0,2.4,3.35]){supportAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){supportAudit.missing++;continue;}ray.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));ray.near=.0001;ray.far=20;const h=ray.intersectObject(road,true)[0],t=ray.intersectObject(terrain,true)[0],support=ray.intersectObjects(supportMeshes,false)[0];if(!h)supportAudit.missing++;else supportAudit.error=Math.max(supportAudit.error,Math.abs(10-h.distance));if(t&&t.distance<9.9)supportAudit.buried++;if(support&&support.distance<9.9)supportAudit.supportIntrusion++;}
 const fillAudit={meshes:0,localRootCount:0,maxRootError:0};for(const o of supportMeshes.filter(m=>m.name==='Virtual derived downhill shoulder fill')){fillAudit.meshes++;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){if(Math.hypot(p.getX(i)+14355.5,p.getZ(i)-12641.15)>35)continue;const error=Math.abs(p.getY(i)-meshH(p.getX(i),p.getZ(i))-.025);if(error<.06){fillAudit.localRootCount++;fillAudit.maxRootError=Math.max(fillAudit.maxRootError,error);}}}const roadAudit=supportAudit;
 window.__huezDiagonalResult={station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect,resolution:[width,height],weather:settings.weather,composer:activeGraphicsProfile.composerEnabled,bloom:bloom?.enabled??null,contextLost:renderer.getContext().isContextLost(),roadAudit,fillAudit,pixels:results,png:renderer.domElement.toDataURL()};
}
if(window.__huezDiagMotion){const m=window.__huezDiagMotion;if(m.warm>0)m.warm--;else{const png=renderer.domElement.toDataURL(),ray=new THREE.Raycaster(),supportMeshes=[];scene.traverse(o=>{if(o.isMesh&&(o.name==='Virtual derived downhill shoulder fill'||o.name==='Virtual road embankment'))supportMeshes.push(o);});let missing=0,buried=0,supportIntrusion=0,error=0;for(const lane of [-2.4,0,2.4]){const q=sampleRoadContact(st.s,lane,{});if(!q){missing++;continue;}ray.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));ray.near=.0001;ray.far=20;const h=ray.intersectObject(road,true)[0],t=ray.intersectObject(terrain,true)[0],support=ray.intersectObjects(supportMeshes,false)[0];if(!h)missing++;else error=Math.max(error,Math.abs(10-h.distance));if(t&&t.distance<9.9)buried++;if(support&&support.distance<9.9)supportIntrusion++;}m.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),missing,buried,supportIntrusion,error,contextLost:renderer.getContext().isContextLost(),png});if(m.frames.length>=m.count){window.__huezDiagMotionResult=m.frames;window.__huezDiagMotion=null;}else{st.s=m.start+m.frames.length*1.25;st.v=0;}}}
'''
SEEK='''\nwindow.__huezDiagonalSeek=s=>{st.s=s;st.v=0;window.__huezDiagonalResult=null;window.__huezDiagonalCapture={frames:3};};\nwindow.__huezDiagonalMove=({s,count})=>{st.s=s;st.v=0;window.__huezDiagMotionResult=null;window.__huezDiagMotion={start:s,warm:3,frames:[],count};};'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',default='sim-huez-classic-rifnel-forward');p.add_argument('--station',type=float,default=7000);p.add_argument('--detail',type=int,default=75);p.add_argument('--baseline-commit');p.add_argument('--motion',type=int,default=5);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=subprocess.check_output(['git','show',a.baseline_commit+':ride.html'],cwd=ROOT).decode('utf-8') if a.baseline_commit else (ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+PROBE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if a.baseline_commit and path in ('/assets/simulated-road-structures.mjs','/assets/stelvio-road-support.js'):return route.fulfill(status=200,content_type='text/javascript',body=subprocess.check_output(['git','show',a.baseline_commit+':'+path.lstrip('/')],cwd=ROOT).decode('utf-8'))
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline exact ray QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000);page.evaluate('s=>window.__huezDiagonalSeek(s)',a.station);page.wait_for_function('!!window.__huezDiagonalResult',timeout=180000);res=page.evaluate('window.__huezDiagonalResult');(a.out/'huez-diagonal.png').write_bytes(base64.b64decode(res.pop('png').split(',',1)[1]));res['errors']=err;(a.out/'huez-diagonal.json').write_text(json.dumps(res,indent=2),encoding='utf-8');print(json.dumps(res),flush=True);assert not err and not res['contextLost'] and res['roadAudit']['missing']==res['roadAudit']['buried']==res['roadAudit']['supportIntrusion']==0,res
   if a.motion:
    page.evaluate('p=>window.__huezDiagonalMove(p)',{'s':a.station,'count':a.motion});page.wait_for_function('!!window.__huezDiagMotionResult',timeout=180000);motion=page.evaluate('window.__huezDiagMotionResult');assert len(motion)==a.motion
    for i,f in enumerate(motion):
     png=f.pop('png');(a.out/(f'motion-{i}.png')).write_bytes(base64.b64decode(png.split(',',1)[1]));assert not f['contextLost'] and f['missing']==f['buried']==f['supportIntrusion']==0 and abs(f['station']-(a.station+i*1.25))<.001,f
    (a.out/'motion.json').write_text(json.dumps(motion,indent=2),encoding='utf-8');assert not err,err
   ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
