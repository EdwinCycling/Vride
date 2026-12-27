"""Native Sella source-relative near-cut datum A/B, exact route and clipped terrain contact."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
SEEK=r'''
window.__qaCutScene=()=>{const read=k=>JSON.parse(document.documentElement.dataset[k]??'null'),old=window.vrideSimulatedSellaValleyQa?.(),woods=window.vrideSimulatedSellaWoodlandQa?.(),village=window.vrideSellaVillageExpansionQa?.(),pasture=window.vrideSellaPastureQa?.(),g=window.vrideSimulatedGenericHabitatQa?.(),q=scene.getObjectByName('Virtual cut slopes and shoulders'),wall=q.children.filter(m=>m.name==='Virtual rendered cut wall'||m.name==='Virtual derived downhill shoulder fill'),grass=q.children.filter(m=>m.name==='Virtual rooted grass'),ray=new THREE.Raycaster(),M=new THREE.Matrix4(),v=new V3(),rootRays=[],terrainRays=[],rimRays=[],genericRays=[],p=simulatedSellaNearCutDatum;function terrainCheck(x,z,y){ray.set(new V3(x,y+20,z),new V3(0,-1,0));ray.near=0;ray.far=40;const hs=ray.intersectObject(terrain,true),hits=hs.filter(h=>Math.abs(h.point.y-y)<.02);return {x,z,y,error:hits.length?Math.abs(hits[0].point.y-y):null,dup:new Set(hs.map(h=>h.point.y.toFixed(5))).size>1};}const contains=(t,x,z)=>{let a=false,b=false;for(let i=0;i<3;i++){const u=t[i],v=t[(i+1)%3],c=(v.x-u.x)*(z-u.z)-(v.z-u.z)*(x-u.x);a||=c>1e-8;b||=c< -1e-8;}return !(a&&b);};if(p){for(const c of p.cells.values()){for(let v=1;v<p.div;v+=5)for(let u=1;u<p.div;u+=5){const x=c.x+(u+.13)*p.fine,z=c.z+(v+.17)*p.fine,y=meshH(x,z);if(Math.abs(y-baseMeshH(x,z))<.08||c.cutters.some(t=>contains(t,x,z)))continue;terrainRays.push(terrainCheck(x,z,y));}}let rcount=0;for(const m of wall){const pos=m.geometry.attributes.position;for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i),h=p.heightAt(x,z);if(h===null||Math.abs(h-baseMeshH(x,z))<.30||Math.abs(y-h-.025)>.002)continue;if(rcount++%12===0)rimRays.push({x,z,error:Math.abs(y-h-.025),delta:h-baseMeshH(x,z)});}}const gen=(g?.roots??[]).filter(r=>p.heightAt(r.x,r.z)!=null&&Math.abs(p.heightAt(r.x,r.z)-baseMeshH(r.x,r.z))>.05);for(let i=0;i<gen.length;i+=Math.max(1,Math.floor(gen.length/30))){const r=gen[i],v=terrainCheck(r.x,r.z,meshH(r.x,r.z));v.rootY=r.y;genericRays.push(v);}}for(const m of grass){for(const i of [0,Math.floor(m.count/2)]){m.getMatrixAt(i,M);v.setFromMatrixPosition(M).applyMatrix4(m.matrixWorld);ray.set(new V3(v.x,v.y+2,v.z),new V3(0,-1,0));ray.near=0;ray.far=4;const h=ray.intersectObjects(wall,false).find(a=>Math.abs(a.point.y-v.y-.035)<.01);rootRays.push({error:h?Math.abs(h.point.y-v.y-.035):null});}}return {length:LEN,ascent:real.simulation.ascentMeters,composer:activeGraphicsProfile.composerEnabled,fillets:read('sellaFillets'),structure:read('sellaFilletStructure'),retention:read('sellaRetainedGround'),ridge:read('sellaRidgeStats'),side:read('sellaRoadsideStats'),flank:read('sellaEastFlankStats'),nearCut:read('sellaNearCutDatumStats'),roof:window.__roofStats??null,oldSource:old?{stats:old.stats,buildings:old.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]),plants:old.plants.map(p=>[p.id,p.x,p.y,p.z,p.h]),forest:old.forestPilot.map(p=>[p.x,p.y,p.z,p.h,p.rotation])}:null,woodland:woods?woods.roots.map(p=>[p.x,p.z,p.h,p.type,p.rotation,p.y]):null,village:village?village.buildings.map(b=>[b.id,b.center,b.bounds,b.maxFoundationM]):null,pasture:pasture?.roots??null,cutMaterial:window.vrideSellaCutSurfaceQa?.()??null,wallTriangles:wall.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0),grassRootCount:grass.reduce((n,m)=>n+m.count,0),rootRays,terrainRays,rimRays,genericRays};};
window.__qaCutStart=({s,count,material})=>{if(Number.isFinite(material))window.vrideSellaCutSurfaceQa?.(material);overrideSimulatedWeatherByUser();applyWeatherMode('golden',true,false);st.s=s;st.v=0;window.__qaCutResult=null;window.__qaCutCapture={s,count,warm:3,frames:[]};};
'''
CAPTURE=r'''
if(window.__qaCutCapture){const q=window.__qaCutCapture;st.v=0;if(q.warm>0)q.warm--;else{const ray=new THREE.Raycaster(),roadRays=[];for(let s=st.s-5;s<=st.s+5;s+=2.5)for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(s,lane,{});if(!p)throw Error('missing road');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],g=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(5-h.distance):null,buried:!!g&&g.distance<4.9});}q.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),grade:gradeAtCourseStation(st.s),elevation:sourceElevationAt(st.s),composer:activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),roadRays,cut:window.vrideSellaCutSurfaceQa?.()??null,png:renderer.domElement.toDataURL('image/png')});if(q.frames.length>=q.count){window.__qaCutResult=q.frames;window.__qaCutCapture=null;}else{st.s=q.s+q.frames.length*2.5;st.v=0;}}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--direction',choices=['F','R'],default='F');p.add_argument('--poses',type=float,nargs='+',default=[5730]);p.add_argument('--detail',type=int,default=85);p.add_argument('--mode',choices=['baseline','candidate','both'],default='both');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True);route='sim-sellaronda-forward' if a.direction=='F' else 'sim-sellaronda-reverse'
 def prepare(mode):
  html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='const sellaNearCutDatumModule=sellaRoadsideModule&&';assert html.count(needle)==1
  if mode=='baseline':html=html.replace(needle,'const sellaNearCutDatumModule=false&&sellaRoadsideModule&&',1)
  needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;return html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';html='';proof={}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(r):
    url=r.request.url
    if not url.startswith(base+'/'):return r.abort()
    path=urlparse(url).path
    if path=='/ride.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return r.fulfill(status=200,content_type='text/javascript',body='// Offline source cut QA.')
    if path.startswith('/api/'):return r.abort()
    return r.continue_()
   for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
    html=prepare(mode);ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);boot=time.monotonic();page.goto(f'{base}/ride.html?course=custom&simRoute={route}&testTrainer=1',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);print(mode,'boot',round(time.monotonic()-boot,2),flush=True);scene=page.evaluate('window.__qaCutScene()');proof[mode]={'scene':scene,'poses':{},'errors':err};(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof},indent=2),encoding='utf-8');print(mode,'cut stats',scene['cutMaterial'],'wall triangles',scene['wallTriangles'],'grass rays',len(scene['rootRays']),flush=True);assert scene['composer'] and scene['oldSource'] and scene['woodland']
    if mode=='candidate':
     assert scene['nearCut'] and scene['nearCut']['cells']>5 and scene['nearCut']['changedStructureMasks']==0 and scene['nearCut']['lowSupportSamples']>500 and scene['nearCut']['lowSupportMaxError']==0 and len(scene['terrainRays'])>20 and len(scene['rimRays'])>10 and len(scene['rootRays'])>10,scene
     for r in scene['terrainRays']+scene['rimRays']+scene['rootRays']+scene['genericRays']:
      assert r['error'] is not None and r['error']<.01 and not r.get('dup',False) and ('rootY' not in r or abs(r['rootY']-r['y'])<.01),r
     print('candidate terrain/rim/generic contacts',len(scene['terrainRays']),len(scene['rimRays']),len(scene['genericRays']),scene['nearCut'],flush=True)
    else:assert scene['nearCut'] is None
    for pose in a.poses:
     page.evaluate('p=>window.__qaCutStart(p)',{'s':pose,'count':2 if mode=='candidate' else 1,'material':1});page.wait_for_function('!!window.__qaCutResult',timeout=240000);frames=page.evaluate('window.__qaCutResult');proof[mode]['poses'][str(pose)]=frames
     for i,f in enumerate(frames):
      (a.out/(a.direction+'-'+str(int(pose))+'-'+mode+'-'+str(i)+'.png')).write_bytes(base64.b64decode(f.pop('png').split(',',1)[1]));assert not f['contextLost'] and f['composer'] and f['station']==pose+i*2.5 and all(x['error'] is not None and x['error']<.1 and not x['buried'] for x in f['roadRays']),f
     print(mode,pose,json.dumps(frames),flush=True);(a.out/(a.direction+'-proof.json')).write_text(json.dumps({'route':route,'modes':proof},indent=2),encoding='utf-8');assert not err,err
    ctx.close()
   if 'baseline' in proof and 'candidate' in proof:
    old,new=proof['baseline']['scene'],proof['candidate']['scene'];assert all(old[k]==new[k] for k in ['length','ascent','fillets','structure','retention','ridge','side','flank','roof','oldSource','woodland','village','pasture']);assert new['wallTriangles']>0 and old['wallTriangles']>0
    for pose in a.poses:
     x=proof['baseline']['poses'][str(pose)][0];y=proof['candidate']['poses'][str(pose)][0];assert x['grade']==y['grade'] and x['elevation']==y['elevation'] and all(abs(a-b)<.03 for a,b in zip(x['camera'],y['camera']))
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
