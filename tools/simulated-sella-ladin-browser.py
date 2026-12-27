"""One actual composer context; source wall UV/material A/B only, no route changes."""
import argparse,base64,functools,http.server,json,pathlib,re,threading,sys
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
window.__qaLadinSeek=({s,on})=>{const layer=scene.getObjectByName('Sellaronda source-aligned village and alpine forest context');layer.traverse(o=>{if(o.userData.qaLadin){const a=o.userData.qaLadin;o.material=on?a.newMaterial:a.oldMaterial;o.geometry.setAttribute('uv',on?a.newUV:a.oldUV);}if(o.userData.qaLadinDetails)o.visible=on;});overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaLadinCapture={n:3,on};window.__qaLadinResult=null;};
"""
CAPTURE=r"""
if(window.__qaLadinCapture){st.v=0;if(--window.__qaLadinCapture.n===0){const qa=window.__qaLadinCapture,layer=scene.getObjectByName('Sellaronda source-aligned village and alpine forest context'),ray=new THREE.Raycaster(),roadRays=[];let changed=0,detailVisible=0,broken=0;layer.traverse(o=>{if(o.userData.qaLadin){const a=o.userData.qaLadin;changed++;if(o.material!==(qa.on?a.newMaterial:a.oldMaterial)||o.geometry.attributes.uv!==(qa.on?a.newUV:a.oldUV))broken++;}if(o.userData.qaLadinDetails&&o.visible)detailVisible++;});for(let s=st.s-5;s<=st.s+5;s+=5)for(const lane of [-2.4,0,2.4]){const q=sampleRoadContact(s,lane,{});ray.set(new V3(q.x,q.y+10,q.z),new V3(0,-1,0));ray.far=20;const h=ray.intersectObject(road,true)[0],t=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(10-h.distance):null,buried:!!t&&t.distance<9.9});}window.__qaLadinResult={station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),changed,detailVisible,broken,stats:window.vrideSimulatedSellaValleyQa().stats,roadRays,composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),png:renderer.domElement.toDataURL()};window.__qaLadinCapture=null;}}
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--detail',type=int,default=75);p.add_argument('--zone',action='append',choices=['Corvara','Gardena']);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+SEEK+html[m.end(1):]
 mod=(ROOT/'assets/simulated-sella-valley.mjs').read_text(encoding='utf-8');needle="if(kind==='wall'&&atlas)geometry.setAttribute('uv',new THREE.BufferAttribute(atlas.uv,2));const m=new THREE.Mesh(keepG(geometry),mat);";assert mod.count(needle)==1;mod=mod.replace(needle,"const oldUV=geometry.attributes.uv;if(kind==='wall'&&atlas)geometry.setAttribute('uv',new THREE.BufferAttribute(atlas.uv,2));const m=new THREE.Mesh(keepG(geometry),mat);if(kind==='wall'&&atlas&&style.representative)m.userData.qaLadin={oldUV,newUV:geometry.attributes.uv,oldMaterial:options[n%options.length],newMaterial:mat};",1);needle='m.name=`${b.id} ${b.zone} facade details`;';assert mod.count(needle)==1;mod=mod.replace(needle,needle+'if(style.representative)m.userData.qaLadinDetails=true;',1)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path=='/assets/simulated-sella-valley.mjs':return r.fulfill(status=200,content_type='text/javascript; charset=utf-8',body=mod)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline Sella QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute=sim-sellaronda-forward&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print('boot complete',flush=True)
   res={}
   for zone in a.zone or ['Corvara','Gardena']:
    station={'Corvara':51503.00000000001,'Gardena':8776.5}[zone];res[zone]={}
    for name,on in [('baseline',False),('candidate',True)]:
     page.evaluate('p=>window.__qaLadinSeek(p)',{'s':station,'on':on});page.wait_for_function('!!window.__qaLadinResult',timeout=180000);r=page.evaluate('window.__qaLadinResult');(a.out/(zone+'-'+name+'.png')).write_bytes(base64.b64decode(r.pop('png').split(',',1)[1]));res[zone][name]=r;print(zone,name,json.dumps(r),flush=True);assert not err and not r['contextLost'] and r['composer'] and r['broken']==0 and r['changed']==19 and r['detailVisible']==(19 if on else 0) and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in r['roadRays']);(a.out/'proof.json').write_text(json.dumps({'results':res,'errors':err},indent=2),encoding='utf-8')
    old,new=res[zone]['baseline'],res[zone]['candidate'];assert old['station']==new['station'];assert max(abs(x-y) for x,y in zip(old['camera'],new['camera']))<1e-6
   ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
