"""Offline normal renderer white-square diagnostic. No production ride file edited or account writes."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
BEFORE=r'''
if(window.__glareProbe){const g=window.__glareProbe;g.restore=[];const set=(o,k,v)=>{if(!o||o[k]===v)return;const old=o[k];g.restore.push(()=>{o[k]=old;if(o.isMaterial&&['normalMap','roughnessMap','envMap'].includes(k))o.needsUpdate=true;});o[k]=v;if(o.isMaterial&&['normalMap','roughnessMap','envMap'].includes(k))o.needsUpdate=true;};
 if(g.mode==='no-bloom')set(bloom,'enabled',false);
 if(g.mode==='base-tonemap'){set(bloom,'enabled',false);set(rays,'enabled',false);set(lens,'enabled',false);}
 if(g.mode==='no-env')for(const m of Array.isArray(road.material)?road.material:[road.material])set(m,'envMapIntensity',0);
 if(g.mode==='rough-road')for(const m of Array.isArray(road.material)?road.material:[road.material]){set(m,'roughnessMap',null);set(m,'roughness',.95);}
 if(g.mode==='flat-road'){g.flat??=new THREE.MeshBasicMaterial({color:0x343434,side:THREE.DoubleSide});set(road,'material',Array.isArray(road.material)?road.material.map(()=>g.flat):g.flat);}
 if(g.mode==='no-direct-sun')set(sun,'intensity',0);
 if(g.mode==='inner-seal'){if(!window.__qaEdgeSeal){const a=road.geometry.attributes.position,arr=[];for(let i=0;i<a.count-2;i+=2)for(const edge of [0,1]){const k=i+edge,l=k+2,ax=a.getX(k),ay=a.getY(k),az=a.getZ(k),bx=a.getX(l),by=a.getY(l),bz=a.getZ(l),at=[ax,ay+.008,az],ab=[ax,ay-.15,az],bt=[bx,by+.008,bz],bb=[bx,by-.15,bz];arr.push(...at,...ab,...bt,...ab,...bb,...bt);}const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));gg.computeVertexNormals();const obj=new THREE.Mesh(gg,new THREE.MeshStandardMaterial({color:0x383731,roughness:1,side:THREE.DoubleSide}));obj.name='QA inner seal';scene.add(obj);window.__qaEdgeSeal=obj;}window.__qaEdgeSeal.visible=true;g.restore.push(()=>window.__qaEdgeSeal.visible=false);}
 if(g.mode==='hide-sky'){set(sky,'visible',false);set(dome,'visible',false);scene.traverse(o=>{if(o.name==='Weather-lit horizon and cloudbanks')set(o,'visible',false);});}
 if(g.mode==='outer-seal'){if(!window.__qaOuterSeal){const arr=[];for(let i=0;i<P.length-1;i++)for(const side of [-1,1]){const pt=j=>[Math.fround(P[j].x+R[j].x*side*4.05),P[j].y,Math.fround(P[j].z+R[j].z*side*4.05)],a=pt(i),b=pt(i+1),at=[a[0],a[1]-.062,a[2]],ab=[a[0],a[1]-.083,a[2]],bt=[b[0],b[1]-.062,b[2]],bb=[b[0],b[1]-.083,b[2]];arr.push(...at,...ab,...bt,...ab,...bb,...bt);}const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));gg.computeVertexNormals();const obj=new THREE.Mesh(gg,new THREE.MeshStandardMaterial({color:0x383731,roughness:1,side:THREE.DoubleSide}));obj.name='QA outer seal';scene.add(obj);window.__qaOuterSeal=obj;}window.__qaOuterSeal.visible=true;g.restore.push(()=>window.__qaOuterSeal.visible=false);}
 if(g.mode==='safe-normal'){if(!window.__qaSafeNorms){window.__qaSafeNorms=[];scene.traverse(o=>{if(o.name!=='Virtual rendered cut wall')return;const g=o.geometry;g.computeBoundingSphere();if(g.boundingSphere.center.distanceTo(camera.position)-g.boundingSphere.radius>350)return;const orig=g.attributes.normal.array.slice(),temp=g.clone();temp.computeVertexNormals();const corrected=qaSafeNormals(g.attributes.position.array,temp.attributes.normal.array);temp.dispose();window.__qaSafeNorms.push({g,orig,corrected});});}for(const it of window.__qaSafeNorms){it.g.attributes.normal.array.set(it.corrected);it.g.attributes.normal.needsUpdate=true;g.restore.push(()=>{it.g.attributes.normal.array.set(it.orig);it.g.attributes.normal.needsUpdate=true;});}}
 if(g.mode==='hide-legacy')for(const o of shoulderMeshes)set(o,'visible',false);
 if(g.mode==='flat-legacy'){g.flat??=new THREE.MeshBasicMaterial({color:0x343434,side:THREE.DoubleSide});for(const o of shoulderMeshes)set(o,'material',g.flat);}
 if(g.mode==='subpixel'){set(bloom,'enabled',false);set(rays,'enabled',false);set(lens,'enabled',false);}
 if(g.mode==='hide-object')set(scene.getObjectById(g.objectId),'visible',false);
}
'''
AFTER=r'''
if(window.__glareProbe){const g=window.__glareProbe;if(--g.frames===0){const png=renderer.domElement.toDataURL(),objects=[];scene.traverseVisible(o=>{if(o.isMesh||o.isPoints||o.isSprite)objects.push(o);});const ray=new THREE.Raycaster(),hits=[];
 if(g.ndc){for(const [dx,dy] of [[0,0],[-.008,0],[.008,0],[0,-.008],[0,.008]]){ray.setFromCamera(new THREE.Vector2(g.ndc[0]+dx,g.ndc[1]+dy),camera);ray.far=9000;ray.params.Points.threshold=.4;const list=ray.intersectObjects(objects,false).slice(0,8).map(hit=>{const o=hit.object,m=Array.isArray(o.material)?o.material[hit.face?.materialIndex??0]:o.material,n=hit.face?.normal?.clone().transformDirection(o.matrixWorld),uv=hit.uv?.toArray(),parents=[];let p=o;while(p&&p!==scene&&parents.length<5){parents.push({id:p.id,name:p.name,type:p.type});p=p.parent;}let roughPixel=null;if(hit.uv&&m?.roughnessMap?.image?.getContext){try{const t=m.roughnessMap,u=hit.uv.clone();t.transformUv(u);const image=t.image,x=Math.max(0,Math.min(image.width-1,Math.floor(u.x*image.width))),y=Math.max(0,Math.min(image.height-1,Math.floor(u.y*image.height)));roughPixel=Array.from(image.getContext('2d').getImageData(x,y,1,1).data);}catch{}}return {id:o.id,name:o.name,type:o.type,parents,distance:hit.distance,point:hit.point.toArray(),faceIndex:hit.faceIndex,instanceId:hit.instanceId,normal:n?.toArray(),uv,material:{type:m?.type,name:m?.name,color:m?.color?.getHexString(),emissive:m?.emissive?.getHexString(),emissiveIntensity:m?.emissiveIntensity,roughness:m?.roughness,metalness:m?.metalness,envMapIntensity:m?.envMapIntensity,roughPixel,transparent:m?.transparent,toneMapped:m?.toneMapped,depthWrite:m?.depthWrite}};});hits.push({offset:[dx,dy],list});}}
 const subpixel=[];if(g.mode==='subpixel'&&g.pixels){
 const label=o=>{if(o===road)return 'pavement';if(shoulderMeshes.includes(o))return 'legacy-shoulder';let p=o;while(p&&p!==scene){if(p===terrain)return 'terrain';if(p.name==='Virtual cut slopes and shoulders')return 'sim-cut';p=p.parent;}return o.name||o.material?.type||o.type;};
 for(const [x,y] of g.pixels){const r=[];for(const dx of [.125,.375,.625,.875])for(const dy of [.125,.375,.625,.875]){ray.setFromCamera(new THREE.Vector2((x+dx)*2/renderer.domElement.width-1,1-(y+dy)*2/renderer.domElement.height),camera);ray.far=9000;const hs=ray.intersectObjects(objects,false).filter(h=>h.object.isMesh).slice(0,4).map(h=>{const q=simulatedRoadIndex.nearest(h.point.x,h.point.z,100);return {label:label(h.object),id:h.object.id,d:h.distance,xyz:h.point.toArray(),face:h.faceIndex,normalLen:h.normal?.length(),n:h.normal?.toArray(),faceN:h.face?.normal?.toArray(),near:q?{...q,dy:h.point.y-q.y}:null};});r.push({dx,dy,hs});}subpixel.push({x,y,r});}}
 window.__glareResult={subpixel,mode:g.mode,station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect,sunDir:sunDir.toArray(),sunIntensity:sun.intensity,weather:settings.weather,weatherPrecipitation,composer:activeGraphicsProfile.composerEnabled,hits,png};window.__glareProbe=null;}for(const f of g.restore.reverse())f();}
'''
SEEK=r'''
window.__glareSeek=({s,xy,mode,ndc,objectId,pixels})=>{if(xy){let i=0,d=Infinity;for(let j=0;j<P.length;j++){const v=Math.hypot(P[j].x-xy[0],P[j].z-xy[1]);if(v<d){d=v;i=j;}}s=simulatedStations.stationAtRow(i);}st.s=s;st.v=0;window.__glareResult=null;window.__glareProbe={frames:4,mode,ndc,objectId,pixels};};
'''
TARGETS={'sim-glandon-north-forward':[-4447.5,-7721.2001953125],'sim-glandon-north-reverse':[-5190.2001953125,-7099.7998046875]}
def core(im):
 a=np.asarray(im.convert('RGB'));h,w,_=a.shape;m=np.all(a>=250,axis=2);m[:int(h*.25)]=False;m[int(h*.68):]=False;m[:,:int(w*.22)]=False;m[:,int(w*.78):]=False;seen=np.zeros(m.shape,bool);out=[]
 for y,x in zip(*np.where(m)):
  if seen[y,x]:continue
  q=[(y,x)];seen[y,x]=True;xs=[];ys=[]
  while q:
   yy,xx=q.pop();xs.append(xx);ys.append(yy)
   for b,c in ((yy-1,xx),(yy+1,xx),(yy,xx-1),(yy,xx+1)):
    if 0<=b<h and 0<=c<w and m[b,c] and not seen[b,c]:seen[b,c]=True;q.append((b,c))
  if len(xs)>20:out.append({'count':len(xs),'bbox':[int(min(xs)),int(min(ys)),int(max(xs)),int(max(ys))],'pixel':[float(np.mean(xs)),float(np.mean(ys))]})
 return sorted(out,key=lambda a:a['count'],reverse=True)
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');p.add_argument('--subpixel',action='store_true');p.add_argument('--modes',nargs='+',default=['normal','no-bloom','base-tonemap','no-env','rough-road','flat-road','no-direct-sun']);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True);root=a.root
 html=(root/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert needle in html;html=html.replace(needle,BEFORE+'\n'+needle+'\n'+AFTER,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);html=html[:m.end(1)]+SEEK+html[m.end(1):];html=html.replace('<script type="module">','<script type="module">\nimport {smoothSimulatedCutNormals as qaSafeNormals} from "./assets/simulated-cut-wall-normals.mjs?v=1";',1)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline glare QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or list(TARGETS):
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:75}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
    ndc=None;station=None;pixel=None;mask=None;dynamicModes=list(a.modes);pixels=None
    for mode in dynamicModes:
     page.evaluate('p=>window.__glareSeek(p)',{'s':station,'xy':TARGETS[rid] if station is None else None,'mode':mode.split(':')[0],'ndc':ndc,'objectId':int(mode.split(':')[1]) if ':' in mode else None,'pixels':pixels});page.wait_for_function('!!window.__glareResult',timeout=90000);res=page.evaluate('window.__glareResult');station=res['station'];name=rid+'-'+mode.replace(':','-');file=a.out/(name+'.png');file.write_bytes(base64.b64decode(res.pop('png').split(',',1)[1]));im=Image.open(file).convert('RGB');clusters=core(im)
     if ndc is None:
      if not clusters:print(rid,'no bright cluster at source point',flush=True)
      else:
       pixel=clusters[0]['pixel'];ndc=[pixel[0]*2/im.width-1,1-pixel[1]*2/im.height];dynamicModes.insert(1,'normal-inspect')
     roi=None
     if pixel:
      x,y=map(round,pixel);r=np.asarray(im)[max(0,y-18):y+19,max(0,x-18):x+19];roi={'mean':r.mean(axis=(0,1)).tolist(),'saturated':int(np.all(r>=250,axis=2).sum()),'center':np.asarray(im)[y,x].tolist()}
     proof={'id':rid,'mode':mode,'proof':res,'clusters':clusters[:4],'coreRoi':roi,'errors':err};(a.out/(name+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps({'id':rid,'mode':mode,'station':station,'clusters':clusters[:1],'roi':roi,'nearest':res['hits'][0]['list'][:2] if res['hits'] else [],'errors':err}),flush=True);assert not err,err
     if a.subpixel and mode=='base-tonemap' and pixel:
      ar=np.asarray(im);x,y=map(round,pixel);ys,xs=np.where(np.all(ar[y-20:y+21,x-20:x+21]>=250,axis=2));pixels=[[int(xx+x-20),int(yy+y-20)] for yy,xx in zip(ys,xs)];dynamicModes.insert(dynamicModes.index(mode)+1,'subpixel');print('exact bright pixels',rid,pixels,flush=True)
     if mode=='subpixel':
      from collections import Counter
      print('subpixel classes',rid,Counter(rr['hs'][0]['label'] if rr['hs'] else 'none' for q in res['subpixel'] for rr in q['r']),flush=True)
     if mode=='normal-inspect' and not a.subpixel and res['hits'] and res['hits'][0]['list']:
      hit=res['hits'][0]['list'][0];
      if hit['name']!='Virtual route pavement' and hit['distance']<350:dynamicModes.append('hide-object:'+str(hit['id']))
    ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
