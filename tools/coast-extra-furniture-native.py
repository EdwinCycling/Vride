"""Native compact furniture visual comparison from actual Kust route.
Adapted from the existing simulated-coast-promenade-browser.py probe; no source
changes, no mock road/objects, true hardware GPU only. Use separate worktree roots."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re,tempfile,subprocess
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
if(SIM_COAST&&testTrainerEnabled)window.__coastExtraObjectProbe=(target,detail,mode)=>{
 const qa=window.vrideCoastFurnitureQa?.(),group=scene.getObjectByName('Public BGT anchored representative coast furniture');if(!qa||!group)return null;
 const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),rendererName=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
 if(gl.isContextLost()||/swiftshader|llvmpipe|basic render driver|software/i.test(rendererName))throw Error('No actual hardware renderer '+rendererName);
 const source=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const item=target.type==='bench'?qa.items.filter(p=>p.type==='bench').sort((a,b)=>source(a.sourceRD,target.rd)-source(b.sourceRD,target.rd))[0]:qa.items.find(p=>p.id===target.id);
 if(target.type==='bench'&&(!item||source(item.sourceRD,target.rd)>40))throw Error('Actual promenade bench source missing');
 if(target.type!=='bench'&&mode==='candidate'&&!item)throw Error('Actual BGT target rejected '+target.id);
 if(target.type!=='bench'&&mode==='baseline'&&item)throw Error('Baseline already contains candidate source '+target.id);
 const rd=target.type==='bench'?item.sourceRD:target.rd;let best=Infinity,anchor=0;
 for(let i=0;i<real.road.length;i++){const p=real.road[i],d=Math.hypot(real.terrainOriginEPSG28992[0]+p[0]-rd[0],real.terrainOriginEPSG28992[1]-p[2]-rd[1]);if(d<best){best=d;anchor=real.stations.stationAtRow(i);}}
 if(item&&source(item.sourceRD,rd)>.00001)throw Error('Source anchor mismatch');
 const offset=detail==='approach'?-Math.max(14,best*1.75):-Math.max(11,best*1.55);
 const s=Math.max(2,Math.min(LEN-2,anchor+offset)),oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{
  const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);
  camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),down=new V3(0,-1,0),cast=(x,y,z,mesh)=>{ray.set(new V3(x,y+15,z),down);ray.near=0;ray.far=100;return ray.intersectObject(mesh,true);};
  const rows=[];
  for(let t=Math.max(1,s-12);t<=Math.min(LEN-1,s+30);t+=3)for(const lane of [-1,0,1]){
    const a=sampleRoadContact(t,lane,{});if(!a){rows.push({station:t,lane,missing:true});continue;}
    const roadHit=cast(a.x,a.y,a.z,road)[0]?.point.y??null,landHit=cast(a.x,a.y,a.z,terrain)[0]?.point.y??null;
    rows.push({station:t,lane,x:a.x,y:a.y,z:a.z,roadHit,landHit,terrain:meshH(a.x,a.z)});
  }
  const matches=[];let ground=null,projected=null;
  if(item){
   const matrix=new THREE.Matrix4(),world=new THREE.Matrix4(),position=new V3();
   group.traverse(mesh=>{
    if(!mesh.isInstancedMesh||mesh.name!=='BGT anchored '+item.type)return;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);world.multiplyMatrices(mesh.matrixWorld,matrix);position.setFromMatrixPosition(world);
      if(Math.hypot(position.x-item.x,position.y-item.y,position.z-item.z)>.002)continue;
      let visible=true;for(let o=mesh;o;o=o.parent)if(!o.visible)visible=false;
      const g=mesh.geometry;g.computeBoundingBox();
      matches.push({matrix:world.elements.slice(),visible,triangles:(g.index?.count??g.attributes.position.count)/3,bounds:{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()}});
    }
   });
   const v=new V3(item.x,item.y+item.height*.55,item.z).project(camera);projected={x:v.x,y:v.y,z:v.z,inside:Math.abs(v.x)<.99&&Math.abs(v.y)<.99&&v.z>=-1&&v.z<=1};
   const c=Math.cos(item.yaw),sin=Math.sin(item.yaw);
   ground=[[0,0],[-item.width/2,-item.depth/2],[-item.width/2,item.depth/2],[item.width/2,-item.depth/2],[item.width/2,item.depth/2]].map(([x,z])=>{
    const X=item.x+x*c+z*sin,Z=item.z-x*sin+z*c,Y=meshH(X,Z),hits=cast(X,Y,Z,terrain);
    return {x:X,z:Z,y:Y,terrainHit:hits[0]?.point.y??null,...window.__coastNativeGroundGate(X,Z)};
   });
  }
  if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);
  return {target,detail,mode,rd,anchor,station:s,offset,nearest:best,version:window.VRIDE_VERSION,renderer:rendererName,lost:gl.isContextLost(),camera:{x:camera.position.x,y:camera.position.y,z:camera.position.z},length:LEN,ascent:real.simulation.ascentMeters,composer:activeGraphicsProfile.composerEnabled,stats:qa.stats,items:qa.items.map(x=>({id:x.id,type:x.type,x:x.x,y:x.y,z:x.z,yaw:x.yaw,sourceRD:x.sourceRD})),item:item??null,matches,projected,ground,rows,frame:renderer.domElement.toDataURL('image/png')};
 }finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
"""
TARGETS=[
 {'name':'kijkduin-column','type':'posterColumn','rd':[74318.30,453060.36],'id':'G0518.fcb8ea5528deb4fae0402a0a313c2f1b'},
 {'name':'scheveningen-mailbox','type':'mailbox','rd':[78102.62,456824.89],'id':'G0518.107e75757e2b46c88e61c5284c7d5466'},
 {'name':'promenade-bench','type':'bench','rd':[78471.7,458174.5]}
]
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--mode',choices=['baseline','candidate'],required=True);p.add_argument('--direction',choices=['F','R','both'],default='both');p.add_argument('--validate-only',action='store_true');p.add_argument('--native',action='store_true');a=p.parse_args()
 root=a.root.resolve();html=(root/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m
 for hook in ['function sampleRoadContact','window.vrideCoastFurnitureQa','const cityExcludes=','updateSimulatedScenery']:
  if hook not in html:raise RuntimeError('Missing current source hook '+hook)
 hook='if(testTrainerEnabled)window.vrideCoastFurnitureQa=()=>({stats:coastFurniture.stats,items:coastFurniturePlan.items});'
 if html.count(hook)!=1:raise RuntimeError('Furniture native owner hook drifted')
 html=html.replace(hook,'if(testTrainerEnabled){window.vrideCoastFurnitureQa=()=>({stats:coastFurniture.stats,items:coastFurniturePlan.items});window.__coastNativeGroundGate=(x,z)=>({clearance:outsideCut(x,z,.30),habitat:coastHabitat.at(x,z),excluded:cityExcludes(x,z)||!!harbourPlan?.excludes(x,z)});}')
 m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m
 instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 if a.validate_only:
  with tempfile.TemporaryDirectory() as d:
   check=pathlib.Path(d)/'coast-native-instrumented.mjs';check.write_text(m.group(1)+PROBE,encoding='utf-8')
   subprocess.run(['node','--check',str(check)],check=True)
  print('Native source hooks and transformed JS syntax passed; GPU not launched');return
 if not a.native:raise RuntimeError('Explicit --native requires a scheduled GPU slot; never use software fallback')
 a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline coast QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for direction,route in [('F','sim-coast-hoeken-noordwijk'),('R','sim-coast-noordwijk-hoeken')]:
    if a.direction not in (direction,'both'):continue
    print('Loading',a.mode,direction,flush=True)
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));')
    page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=180000)
    page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
    page.wait_for_function('typeof window.__coastExtraObjectProbe==="function" && !!window.vrideCoastFurnitureQa?.()',timeout=180000)
    result={'direction':direction,'route':route,'mode':a.mode,'frames':[],'completed':False}
    for target in TARGETS:
     for shot in ['approach','close']:
      r=page.evaluate('v=>window.__coastExtraObjectProbe(...v)',[target,shot,a.mode]);assert r,err
      uri=r.pop('frame');(a.out/f'{direction}-{target["name"]}-{shot}.png').write_bytes(base64.b64decode(uri.split(',',1)[1]))
      if a.mode=='candidate' or target['type']=='bench':
       assert r['item'] and len(r['matches'])==1 and r['matches'][0]['visible'],r
       assert r['projected']['inside'],(target,shot,r['projected'])
       for g in r['ground']:
        assert g['terrainHit'] is not None and abs(g['terrainHit']-g['y'])<.1,g
        assert g['clearance'],g
        if target['type']!='bench':assert g['habitat']==9 and not g['excluded'],g
      assert not r['lost'] and r['composer'],r
      assert r['rows'] and all(not x.get('missing') and x['roadHit'] is not None and abs(x['roadHit']-x['y'])<.1 and x['terrain']-x['y']<.15 for x in r['rows']),r
      # Keep full physical data for exact before/after, avoid enormous stdout.
      result['frames'].append(r);(a.out/f'{direction}-proof.json').write_text(json.dumps(result,indent=2))
      print(json.dumps({'mode':a.mode,'direction':direction,'target':target['name'],'detail':shot,'station':r['station'],'owner':r['item']['id'] if r['item'] else None,'matches':r['matches'],'projected':r['projected'],'renderer':r['renderer'],'roadSamples':len(r['rows'])}),flush=True)
    assert not err,err;result['completed']=True;(a.out/f'{direction}-proof.json').write_text(json.dumps(result,indent=2));ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
