"""Normal production candidate code vs exact .26 baseline; camera/read-only QA probe only.
No route/scenery/material responses modified, no synthetic placement. Use GPU only with --native.
"""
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
PROBE=r'''
if(SIM_COAST&&testTrainerEnabled)window.__kijkduinLocalNativeProbe=(offset,detail=null)=>{
 const qa=window.vrideKijkduinLocalContextQa?.(),furniture=window.vrideCoastFurnitureQa?.(),gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),rendererName=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
 if(gl.isContextLost()||/swiftshader|software/i.test(rendererName))throw Error('Native hardware renderer unavailable');
 const ox=real.terrainOriginEPSG28992[0],oz=real.terrainOriginEPSG28992[1],x=74318.30-ox,z=oz-453060.36;let best=Infinity,anchor=0;
 for(let i=0;i<real.road.length;i++){const p=real.road[i],d=Math.hypot(p[0]-x,p[2]-z);if(d<best){best=d;anchor=real.stations.stationAtRow(i);}}
 const s=anchor+offset,oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();
 try{const p=at(s,mkPose()),ahead=at(s+18,mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);if(detail!==null)nearTreeLOD.setDetail(detail,{treeShadowsEnabled:activeGraphicsProfile.treeShadowsEnabled,composerEnabled:activeGraphicsProfile.composerEnabled});nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);const ray=new THREE.Raycaster(),down=new V3(0,-1,0),cast=(x,y,z,mesh)=>{ray.set(new V3(x,y+15,z),down);ray.near=0;ray.far=100;return ray.intersectObject(mesh,true)[0]?.point.y??null;};
 const rows=[];for(let t=s-15;t<=s+45;t+=3)for(const lane of [-1,0,1]){const a=sampleRoadContact(t,lane,{});if(!a){rows.push({station:t,lane,missing:true});continue;}rows.push({station:t,lane,x:a.x,y:a.y,z:a.z,road:cast(a.x,a.y,a.z,road),land:cast(a.x,a.y,a.z,terrain),terrain:meshH(a.x,a.z)});}
 let supports=[],treeRoots=[],projected=0,treeProjected=0,triangles=0,batches=0;
 if(qa){const group=scene.getObjectByName('Kijkduin BGT/AHN6 local context');if(!group?.visible)throw Error('Local city group not visible');group.traverse(m=>{if(m.isMesh){batches++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
  for(const b of qa.buildings){for(let i=0;i<b.supports.length;i+=Math.max(1,Math.floor(b.supports.length/12))){const [x,z,h,top]=b.supports[i];supports.push({id:b.id,x,z,h,top,actual:cast(x,h,z,terrain)});}const x=(b.box.x0+b.box.x1)/2,z=(b.box.z0+b.box.z1)/2,v=new V3(x,meshH(x,z)+3,z).project(camera);if(Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02&&v.z>=-1&&v.z<=1)projected++;}
  for(const b of qa.treeOwners){const v=new V3(b.x,b.y+b.height*.5,b.z).project(camera);if(Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02&&v.z>=-1&&v.z<=1)treeProjected++;treeRoots.push({...b,actual:cast(b.x,b.y,b.z,terrain)});}
 }
 const treeLOD=nearTreeLOD.probe(camera.position.x,camera.position.z,175).filter(p=>p.sourceHigh),proxyRows=window.vrideKijkduinLocalContextQa?.()?.proxyRows??[];const start=performance.now();if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const frameSubmitMs=performance.now()-start;
 return {offset,station:s,anchor,camera:camera.position.toArray(),version:window.VRIDE_VERSION,renderer:rendererName,lost:gl.isContextLost(),composer:activeGraphicsProfile.composerEnabled,length:LEN,ascent:real.simulation.ascentMeters,rows,supports,treeRoots,projected,treeProjected,triangles,batches,frameSubmitMs,treeLOD,nearTreeStats:nearTreeLOD.stats(),proxyRows,qa:qa?{material:qa.material,city:qa.city,treePlan:qa.treePlan,sourceAtColumn:qa.sourceAtColumn}:null,furniture:furniture.items.map(({id,type,x,y,z,yaw,sourceRD})=>({id,type,x,y,z,yaw,sourceRD})),frame:renderer.domElement.toDataURL('image/png')};
 }finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
if(SIM_COAST&&testTrainerEnabled)window.__sourceHighMovingFrame=(offset)=>{
 const qa=window.vrideKijkduinLocalContextQa?.(),ox=real.terrainOriginEPSG28992[0],oz=real.terrainOriginEPSG28992[1],x=74318.30-ox,z=oz-453060.36;let best=Infinity,anchor=0;for(let i=0;i<real.road.length;i++){const p=real.road[i],d=Math.hypot(p[0]-x,p[2]-z);if(d<best){best=d;anchor=real.stations.stationAtRow(i);}}
 const s=anchor+offset,oldS=st.s,old=camera.position.clone(),q=camera.quaternion.clone();try{const p=at(s,mkPose()),ahead=at(s+18,mkPose());st.s=s;updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);camera.updateMatrixWorld(true);nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});scene.updateMatrixWorld(true);const start=performance.now();if(activeGraphicsProfile.composerEnabled&&composer)composer.render();else renderer.render(scene,camera);const submit=performance.now()-start,a=window.vrideKijkduinLocalContextQa(),owner=a.treeOwners.find(t=>t.sourceId==='G0518.5e0cd1eee14a47dd94b1362add76ca45'),proxy=a.proxyRows.find(t=>t.id===owner?.sourceId),near=nearTreeLOD.probe(camera.position.x,camera.position.z,90).find(t=>t.sourceHigh&&Math.hypot(t.x-owner.x,t.z-owner.z)<.001);return{station:s,offset,distance:owner?Math.hypot(owner.x-p.p.x,owner.z-p.p.z):null,fade:proxy?.fade??0,near,owner,proxy,nearStats:nearTreeLOD.stats(),submit,frame:renderer.domElement.toDataURL('image/png')};}finally{st.s=oldS;camera.position.copy(old);camera.quaternion.copy(q);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--baseline',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R','both'],default='both');p.add_argument('--native',action='store_true');p.add_argument('--resume-baseline',action='store_true');p.add_argument('--validate-only',action='store_true');a=p.parse_args();roots={'baseline':a.baseline.resolve(),'candidate':a.root.resolve()};html={};server={};base={}
 for mode,r in roots.items():
  text=(r/'ride.html').read_text(encoding='utf-8');warm='return nearTreeLOD.preparePrograms(renderer, camera, settings.graphicsDetail, target).catch(() => false);';assert text.count(warm)==1; text=text.replace(warm,"const sourceHighWarmStart=performance.now();return nearTreeLOD.preparePrograms(renderer, camera, settings.graphicsDetail, target).catch(() => false).then(result=>{window.__sourceHighWarmDiag={durationMs:performance.now()-sourceHighWarmStart,ready:result};return result;});");m=re.search(r'<script type="module">([\s\S]*?)</script>',text);assert m and 'window.vrideKijkduinLocalContextQa' in text;html[mode]=text[:m.end(1)]+PROBE+text[m.end(1):]
  if a.validate_only:
   with tempfile.TemporaryDirectory() as d:
    c=pathlib.Path(d)/'check.mjs';c.write_text(m.group(1)+PROBE,encoding='utf-8');subprocess.run(['node','--check',str(c)],check=True)
 if a.validate_only:print('Normal baseline/candidate probe syntax PASS; no GPU');return
 if not a.native:raise RuntimeError('Explicit --native requires GPU owner permission')
 a.out.mkdir(parents=True,exist_ok=True)
 for mode,r in roots.items():
  server[mode]=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(r)));threading.Thread(target=server[mode].serve_forever,daemon=True).start();base[mode]=f'http://127.0.0.1:{server[mode].server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--disable-software-rasterizer'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base[mode]+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html[mode])
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline local coast QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for direction,route in [('F','sim-coast-hoeken-noordwijk'),('R','sim-coast-noordwijk-hoeken')]:
    if a.direction not in (direction,'both'):continue
    proof=a.out/f'{direction}-proof.json';report=json.loads(proof.read_text()) if a.resume_baseline and proof.exists() else {}
    for mode in ('baseline','candidate'):
     if mode=='baseline' and len(report.get('baseline',[]))==3:print('Reusing exact normal baseline',direction,flush=True);continue
     print('Loading normal',direction,mode,flush=True);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,rideTimeMode:"noon"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
     page.goto(f'{base[mode]}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000);page.wait_for_function('typeof window.__kijkduinLocalNativeProbe==="function" && !!window.vrideCoastFurnitureQa?.()',timeout=180000);report[mode]=[];report[mode+'Boot']=page.evaluate('()=>({startedAt:window.__ICSA_BOOT.startedAt,firstFrameAt:window.__ICSA_BOOT.firstFrameAt,firstRenderDurationMs:window.__ICSA_BOOT.firstRenderDurationMs,ordinaryTreeProgramWarmup:window.__sourceHighWarmDiag??null})');print('Ordinary boot/warmup',direction,mode,report[mode+'Boot'],flush=True)
     for off in (-75,-30,-7):
      r=page.evaluate('v=>window.__kijkduinLocalNativeProbe(v)',off);assert r,err
      if mode=='candidate' and ((direction=='F' and off==-7) or (direction=='R' and off==-75)):
       for _ in range(12):
        if any(x['fade']>=.98 for x in r['proxyRows']):break
        page.wait_for_timeout(300);r=page.evaluate('v=>window.__kijkduinLocalNativeProbe(v)',off)
       assert any(x['fade']>=.98 for x in r['proxyRows']),r['proxyRows']
      uri=r.pop('frame');(a.out/f'{direction}-{mode}-{off}.png').write_bytes(base64.b64decode(uri.split(',',1)[1]));assert r['composer'] and not r['lost'];assert all(not x.get('missing') and x['road'] is not None and abs(x['road']-x['y'])<.1 and (x['land'] is None or x['land']-x['y']<.15) for x in r['rows']);assert r['qa'] and r['qa']['city']['mountedBuildings']==20 and r['qa']['sourceAtColumn']==5
      if mode=='candidate':assert len(r['treeRoots'])==len(r['proxyRows'])==9 and all(x['matrix']==x['original'] for x in r['proxyRows']) and all(x['actual'] is not None and abs(x['actual']-x['y'])<.1 for x in r['treeRoots']);assert r['nearTreeStats']['active']<=20 and r['nearTreeStats']['triangles']<=180000
      else:assert not r['treeRoots'] and not r['proxyRows']
      report[mode].append(r);(a.out/f'{direction}-proof.json').write_text(json.dumps(report,indent=2));print(json.dumps({'direction':direction,'mode':mode,'offset':off,'treeOwners':len(r['treeRoots']),'nearStats':r['nearTreeStats'],'roadRows':len(r['rows'])}),flush=True)
     if mode=='candidate':
      # Warmed high source, then sequential real rider poses 3m apart across both thresholds.
      report['moving']=[]
      for off in (range(-39,-6,3) if direction=='F' else range(-120,-72,3)):
       m=page.evaluate('v=>window.__sourceHighMovingFrame(v)',off);uri=m.pop('frame');(a.out/f'{direction}-moving-{off}.png').write_bytes(base64.b64decode(uri.split(',',1)[1]));assert m['proxy']['matrix']==m['proxy']['original'];assert m['nearStats']['active']<=20 and m['nearStats']['triangles']<=180000;report['moving'].append(m)
      fades=[x['fade'] for x in report['moving']];assert fades[0]<.02 and fades[-1]>=.98 and all(a<=b+.02 for a,b in zip(fades,fades[1:]));assert max(b-a for a,b in zip(fades,fades[1:]))<.45;assert any(.05<x<.95 for x in fades);print('Moving proof fades',fades,flush=True);(a.out/f'{direction}-proof.json').write_text(json.dumps(report,indent=2))
     report[mode+'Boot']['ordinaryTreeProgramWarmup']=page.evaluate('()=>window.__sourceHighWarmDiag??null');print('Final ordinary warmup diagnostic',direction,mode,report[mode+'Boot'],flush=True);assert not err,err;ctx.close()
    for b,c in zip(report['baseline'],report['candidate']):
     assert b['camera']==c['camera'] and b['station']==c['station'] and b['length']==c['length'] and b['ascent']==c['ascent'];assert b['furniture']==c['furniture'] and b['qa']['city']==c['qa']['city'] and b['qa']['material']==c['qa']['material'];assert len(b['rows'])==len(c['rows'])
     for x,y in zip(b['rows'],c['rows']):
      for key in x:assert x[key]==y[key] or isinstance(x[key],(int,float)) and isinstance(y[key],(int,float)) and abs(x[key]-y[key])<.00005,(key,x,y)
    report['complete']=True;(a.out/f'{direction}-proof.json').write_text(json.dumps(report,indent=2))
   browser.close()
 finally:
  for s in server.values():s.shutdown()
if __name__=='__main__':main()
