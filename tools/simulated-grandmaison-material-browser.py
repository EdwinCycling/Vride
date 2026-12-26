"""Offline reservoir material A/B, same geometry and normal compositor, 12 adjacent moving camera frames.
All route station movement is scripted only in a local test context; no actual trainer/ride/history writes.
"""
import argparse,base64,functools,http.server,importlib.util,json,pathlib,re,statistics,threading
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('lake_geometry_qa',ROOT/'tools/simulated-grandmaison-water-browser.py');qa=importlib.util.module_from_spec(spec);spec.loader.exec_module(qa)
PROBE=qa.PROBE.replace("if(kind==='water')for",'if(true)for').replace('visibleCentroids:0','visibleCentroids:0,points:[]').replace('i+=23){','i++){const stride=Math.ceil(grandMaisonWaterPlan.triangles.length/96),originalPoint=i%stride===0;if(!originalPoint&&i%stride!==Math.floor(stride/2))continue;').replace('if(terr===null)waterAudit.visibleCentroids++;','if(terr===null){waterAudit.visibleCentroids++;waterAudit.points.push({x,z,px:project.x,py:project.y,shore:t.reduce((s,p)=>s+p.shore,0)/3,originalPoint,sceneVisible:!lakeOccluded(pos,foreground),patchCorners:lakePatchCorners(project,foreground)});}').replace('const waterAudit={','const foreground=lakeForeground();const waterAudit={').replace('stats:grandMaisonWaterPlan.stats,roadAudit,waterAudit,png','stats:grandMaisonWaterPlan.stats,material:grandMaisonWater.water.material.userData.reservoirPalette??false,geometrySignature:lakeGeometrySignature(),roadAudit,waterAudit,png')
MOVING=r'''
if(window.__lakeMotion&&--window.__lakeMotion.warm<=0){
 const m=window.__lakeMotion,foreground=lakeForeground(),q=sampleRoadContact(st.s,0,{}),points=m.points.map(p=>{const wp=new V3(p.x,grandMaisonWaterPlan.waterY,p.z),project=wp.clone().project(camera),delta=wp.clone().sub(camera.position),len=delta.length(),ray=new THREE.Raycaster(camera.position,delta.normalize(),.0001,len+.10),waterHit=ray.intersectObject(grandMaisonWater.water,false)[0]?.distance??Infinity;const waterVisible=Math.abs(waterHit-len)<.10&&!lakeOccluded(wp,foreground)&&Math.abs(project.x)<.98&&Math.abs(project.y)<.98;return {x:project.x,y:project.y,z:project.z,waterVisible,patchCorners:waterVisible?lakePatchCorners(project,foreground):[false,false,false,false]};});m.frames.push({station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),points,roadContact:q?.y??null,png:renderer.domElement.toDataURL()});
 if(m.frames.length>=12){window.__lakeMotionResult=m.frames;window.__lakeMotion=null;}else{st.s=m.start+m.frames.length*1.25;st.v=0;}
}
'''
SEEK=r'''
const reservoirMaterial=grandMaisonWater?.water?.material;
function lakeForeground(){const objects=[];scene.traverseVisible(obj=>{if(!(obj.isMesh||obj.isSprite)||obj===dome||obj.name==='Weather-lit horizon and cloudbanks'||obj.material?.visible===false)return;let p=obj;while(p){if(p===grandMaisonWater.group)return;p=p.parent;}if(obj.material?.transparent&&obj.material.opacity<.08)return;objects.push(obj);});return objects;}
function lakeOccluded(point,objects){const delta=point.clone().sub(camera.position),len=delta.length(),ray=new THREE.Raycaster(camera.position,delta.normalize(),.04,Math.max(.05,len-.025));return ray.intersectObjects(objects,false).length>0;}
// Median is sampled on a 7x7 pixel neighborhood, not an infinitesimal
// world point. The four +/-4px corners conservatively enclose the entire
// measured patch; every ray must hit lake before real visible foreground.
function lakePatchCorners(project,objects){const w=renderer.domElement.width,h=renderer.domElement.height,x=Math.round((project.x+1)*.5*(w-1)),y=Math.round((1-project.y)*.5*(h-1));return [[-4,-4],[-4,4],[4,-4],[4,4]].map(([dx,dy])=>{if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)return false;const ray=new THREE.Raycaster();ray.near=.04;ray.far=9000;ray.setFromCamera(new THREE.Vector2((x+dx)*2/(w-1)-1,1-(y+dy)*2/(h-1)),camera);const hit=ray.intersectObject(grandMaisonWater.water,false)[0];if(!hit)return false;ray.far=Math.max(.05,hit.distance-.025);return ray.intersectObjects(objects,false).length===0;});}
function lakeGeometrySignature(){const g=grandMaisonWater.water.geometry,p=g.getAttribute('position'),bits=new Uint32Array(p.array.buffer,p.array.byteOffset,p.array.length),ocean=g.getAttribute('aOcean');let hash=2166136261,min=Infinity,max=-Infinity,nonzero=0;for(let i=0;i<bits.length;i++)hash=Math.imul(hash^bits[i],16777619)>>>0;for(let i=0;i<p.count;i++){min=Math.min(min,p.getY(i));max=Math.max(max,p.getY(i));if(ocean.getX(i)!==0)nonzero++;}return {uuid:g.uuid,count:p.count,hash,minY:min,maxY:max,nonzeroOcean:nonzero};}
const tunedCompile=reservoirMaterial?.onBeforeCompile,tunedCache=reservoirMaterial?.customProgramCacheKey;
window.__lakeSeek=({s,kind})=>{st.s=s;st.v=0;grandMaisonWater.group.visible=true;window.__lakeResult=null;
 if(kind==='shared'){reservoirMaterial.userData.reservoirPalette=false;reservoirMaterial.onBeforeCompile=shader=>patchCoastalWater(shader,{time:uTime,sky:{value:hazeCol},sunDir:{value:sunDir},sunAmount:uSunAmt,detail:uSeaDetail});reservoirMaterial.customProgramCacheKey=()=>"grandmaison-shared-comparison-v1";}
 else{reservoirMaterial.onBeforeCompile=tunedCompile;reservoirMaterial.customProgramCacheKey=()=>tunedCache()+"-material-ab";}
 reservoirMaterial.needsUpdate=true;window.__lakeCapture={frames:6,kind};};
window.__lakeMove=({s,points})=>{st.s=s;st.v=0;window.__lakeMotionResult=null;window.__lakeMotion={start:s,warm:4,points,frames:[]};};
'''
def sample(im,px,py):
 x=int(round((px+1)*.5*(im.width-1)));y=int(round((1-py)*.5*(im.height-1)));return [round(statistics.median(im.getpixel((u,v))[ch] for u in range(max(0,x-3),min(im.width,x+4)) for v in range(max(0,y-3),min(im.height,y+4))),2) for ch in range(3)]
def write_png(path,data):path.write_bytes(base64.b64decode(data.split(',',1)[1]));return Image.open(path).convert('RGB')
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');p.add_argument('--detail',type=int,default=75);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=(ROOT/'ride.html').read_text(encoding='utf-8');assert 'const grandMaisonWater=grandMaisonWaterPlan?' in html and 'simulated-grandmaison-water.mjs?v=2' in html, 'Requires actual production mount'
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+PROBE+'\n'+MOVING);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=qa.Server(('127.0.0.1',0),functools.partial(qa.Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline reservoir material QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-marmotte-glandon','sim-reverse-marmotte-glandon']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
    pictures={};proofs={}
    for kind in ['shared','tuned']:
     page.evaluate('p=>window.__lakeSeek(p)',{'s':qa.STATIONS[rid],'kind':kind});page.wait_for_function('!!window.__lakeResult',timeout=90000);res=page.evaluate('window.__lakeResult');pictures[kind]=write_png(a.out/(rid+'-'+kind+'.png'),res.pop('png'));proofs[kind]=res
     road=res['roadAudit'];w=res['waterAudit'];assert not road['missing'] and not road['buried'] and not road['wet'] and road['error']<.10,road;assert w['miss']==0 and w['groundMiss']==0 and w['minGap']>.015 and w['maxGap']<.06 and w['visibleCentroids']>0,w;assert res['material']==(kind=='tuned'),res['material'];assert not err,err
    shared,tuned=proofs['shared'],proofs['tuned'];assert shared['stats']==tuned['stats'] and shared['camera']==tuned['camera'] and shared['geometrySignature']==tuned['geometrySignature'] and tuned['geometrySignature']['nonzeroOcean']==0 and tuned['geometrySignature']['minY']==tuned['geometrySignature']['maxY'];assert shared['roadAudit']==tuned['roadAudit']
    pts=[p for p in tuned['waterAudit']['points'] if abs(p['px'])<.95 and abs(p['py'])<.95 and p['shore']>15 and p['sceneVisible']];assert pts
    # Restrict reference RGB comparison to actual water centroid projections and
    # avoid boundary pixels. The moving probe tracks one fixed world point.
    samples=[{'point':p,'shared':sample(pictures['shared'],p['px'],p['py']),'tuned':sample(pictures['tuned'],p['px'],p['py'])} for p in pts];
    ok=[v for v in samples if sum(v['shared'])-sum(v['tuned'])>15];assert ok,'no visible material darkening'
    # Select geometry-only candidates before motion. Use spread-out projections,
    # never later discard a visible point based on its RGB outcome.
    candidates=sorted(pts,key=lambda p:(p['originalPoint'],p['shore']*(1-abs(p['px']))*(1-abs(p['py']))),reverse=True);points=[]
    for p0 in candidates:
     if all((p0['px']-q['px'])**2+(p0['py']-q['py'])**2>.045**2 for q in points):points.append(p0)
     if len(points)>=8:break
    assert len(points)>=2,points
    page.evaluate('p=>window.__lakeMove(p)',{'s':qa.STATIONS[rid],'points':points});page.wait_for_function('!!window.__lakeMotionResult',timeout=150000);frames=page.evaluate('window.__lakeMotionResult');assert len(frames)==12
    for n,f in enumerate(frames):
     im=write_png(a.out/(rid+'-moving-'+str(n).zfill(2)+'.png'),f.pop('png'));assert abs(f['station']-(qa.STATIONS[rid]+n*1.25))<.001;assert f['roadContact'] is not None
     for q in f['points']:q['rgb']=sample(im,q['x'],q['y']) if abs(q['x'])<1 and abs(q['y'])<1 else None
    tracks=[]
    for i,p0 in enumerate(points):
     observations=[f['points'][i] for f in frames];eligible=lambda q:q['waterVisible'] and all(q['patchCorners']) and q['rgb'] is not None;continuous=all(eligible(q) for q in observations)
     delta=[max(abs(a-b) for a,b in zip(observations[n]['rgb'],observations[n-1]['rgb'])) for n in range(1,len(observations)) if eligible(observations[n]) and eligible(observations[n-1])];tracks.append({'index':i,'continuous':continuous,'maxAdjacentRgbDelta':max(delta) if delta else None,'centerVisibility':[q['waterVisible'] for q in observations],'patchVisibility':[eligible(q) for q in observations],'point':p0})
    continuous=[t for t in tracks if t['continuous']];strictSamples=[v for v in samples if all(v['point']['patchCorners'])];assert strictSamples;summary={'id':rid,'sameGeometry':True,'strictPatchSamples':len(strictSamples),'strictMedianShared':[statistics.median(v['shared'][i] for v in strictSamples) for i in range(3)],'strictMedianTuned':[statistics.median(v['tuned'][i] for v in strictSamples) for i in range(3)],'samples':len(samples),'darkenedSamples':len(ok),'sampleMedianShared':[statistics.median(v['shared'][i] for v in samples) for i in range(3)],'sampleMedianTuned':[statistics.median(v['tuned'][i] for v in samples) for i in range(3)],'motionTracks':tracks,'continuousTracks':len(continuous),'motionMaxAdjacentRgbDelta':max((t['maxAdjacentRgbDelta'] for t in continuous),default=None),'motionFrames':frames,'proofs':proofs,'errors':err};(a.out/(rid+'-material-proof.json')).write_text(json.dumps(summary,indent=2),encoding='utf-8');print(json.dumps({k:v for k,v in summary.items() if k not in ('proofs','motionFrames')}),flush=True);assert len(continuous)>=2 and max(t['maxAdjacentRgbDelta'] for t in continuous)<18,tracks;assert not err,err;ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
