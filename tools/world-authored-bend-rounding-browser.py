import argparse, base64, functools, http.server, json, pathlib, threading, sys, re, time, os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser();parser.add_argument('--root',default=str(pathlib.Path(__file__).resolve().parents[1]));parser.add_argument('--out',required=True);parser.add_argument('--cases',type=int,default=4,choices=[2,4]);parser.add_argument('--chrome',default=os.environ.get('CHROME_EXE'));args=parser.parse_args()
ROOT=pathlib.Path(args.root);OUT=pathlib.Path(args.out);OUT.mkdir(exist_ok=True,parents=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r'''
if(testTrainerEnabled){
 window.__roundingSwitch=(id,reverse)=>{const seg=worldRouteGraph.segments.find(s=>s.id===id);if(!seg)throw Error('Missing authored connector');window.icsaActivity.paused=true;const c=compileWorldCircuit(worldRouteGraph,{id:'qa-'+id,name:'Authored connector QA',start:reverse?seg.to:seg.from,edges:[(reverse?'-':'')+id]},{allowOpen:true});worldSelectedCircuit=c;worldRouteChoice={...worldRouteChoice,startId:c.start,direction:'forward',routeId:c.id};worldRouteRuntime=worldRouteRuntimeModule.createWorldRouteRuntime({graph:worldRouteRuntimeGraph,startNodeId:c.start,direction:'forward',itinerary:c.legs,finite:true});st.s=0;st.dist=0;activeLapStop=null;return {id,reverse,length:seg.lengthMeters,mapLength:seg.mapPoints.slice(1).reduce((a,p,i)=>a+Math.hypot(p[0]-seg.mapPoints[i][0],p[1]-seg.mapPoints[i][1]),0)};};
 window.__bestInfo=async()=>{const t=selectedWorldItinerary(),r=worldRouteRuntime;const all=await getLibraryRoutes(),card=all.find(x=>x.id===t.id);const a=r.sampleAt(0),b=r.sampleAt(t.distanceMeters);return {id:t.id,name:t.name,distance:t.distanceMeters,ascent:t.ascentMeters,edges:t.legs.map(l=>l.edgeId),closureGap:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),card:card?{id:card.id,name:card.name,startable:card.startable,description:card.description,type:card.type,distanceMeters:card.distanceMeters,ascentMeters:card.ascentMeters}:null,detail:settings.graphicsDetail};};
 window.__bestDetail=(detail)=>{applyGraphicsDetail(detail,{commitShadowMap:true});nearTreeLOD.update(camera.position.x,camera.position.z,{force:true});const inventory=window.__qaNativeAlpineInventory?.(),owned={crowns:0,trunks:0};scene.traverse(o=>{if(o.isInstancedMesh&&o.name.startsWith('Native Alpine Valley'))owned[o.name.endsWith('crowns')?'crowns':'trunks']+=o.count;});return {detail,owned,inventory:inventory?.stats,near:nearTreeLOD.stats()};};
 window.__bestStart=()=>{landing.classList.add('hidden');if(!window.icsaActivity&&!startActivityNow('offline-alpine-flora-bundle'))throw Error('test trainer start failed');window.icsaActivity.paused=true;applyWeatherMode('golden',true,false);return !!window.icsaActivity;};
 window.__bestSeek=(target)=>{let r=worldRouteRuntime;window.icsaActivity.paused=true;const d=target-r.getState().progressMeters;if(d<0)throw Error('forward only');r.advance(d,{cadenceRpm:80,elapsedMs:1000});st.s=r.getState().progressMeters;st.dist=st.s;const p=r.sampleAt(st.s);updateWorldRoadStreaming(p.x,p.z,true);updateWorldTerrainDetail(p.x,p.z);st.v=0;window.__bestProof=null;window.__bestCapture=true;return r.getState().progressMeters;};
 window.__bestMove=()=>{window.__bestProof=null;window.__bestMotion={start:st.s,frames:[],proof:[]};window.icsaActivity.paused=false;};
}
'''
CAPTURE=r'''
if(testTrainerEnabled&&(window.__bestCapture||window.__bestMotion)){
 const s=st.s,p=sampleRoadContact(s,0,{}),r=worldRouteRuntime.getState(),meshes=[];scene.traverse(o=>{if(o.isMesh&&o.visible&&(o.name==='World road batch'||o.name==='World road junction'))meshes.push(o);});const ray=new THREE.Raycaster(),hits=[];for(const lane of [-1.25,0,1.25]){const pt=sampleRoadContact(s,lane,{});if(!pt){hits.push(null);continue;}ray.set(new V3(pt.x,pt.y+5,pt.z),new V3(0,-1,0));ray.near=0;ray.far=10;const hit=ray.intersectObjects(meshes,false)[0];hits.push(hit?Math.abs(hit.point.y-pt.y):null);}
 const inventory=window.__qaNativeAlpineInventory?.();const owned={crowns:0,trunks:0};scene.traverse(o=>{if(o.isInstancedMesh&&o.name.startsWith('Native Alpine Valley'))owned[o.name.endsWith('crowns')?'crowns':'trunks']+=o.count;});const proof={inventory:inventory?.stats,rows:inventory?.rows?.length,heightMin:Math.min(...(inventory?.rows??[]).map(r=>r.height)),heightMax:Math.max(...(inventory?.rows??[]).map(r=>r.height)),owned,nearTree:nearTreeLOD.stats(),nearProbe:nearTreeLOD.probe(camera.position.x,camera.position.z,85),s,segment:r.segmentId,speed:st.v,detail:settings.graphicsDetail,composer:!!activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost(),camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),contact:!!p,hits,stats:{triangles:renderer.info.render.triangles,calls:renderer.info.render.calls}};
 if(window.__bestCapture){window.__bestCapture=false;window.__bestProof={proof,frame:renderer.domElement.toDataURL('image/png')};}
 if(window.__bestMotion){const q=window.__bestMotion;if(!q.proof.length||s-q.proof.at(-1).s>0.15){q.proof.push(proof);q.frames.push(renderer.domElement.toDataURL('image/png'));}if(q.proof.length>=4&&s-q.start>1){window.icsaActivity.paused=true;window.__bestMotionResult=q;window.__bestMotion=null;}}
}
'''
html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;PRE=''; TICK='';
html=html.replace(needle,PRE+needle+CAPTURE+TICK,1);hook="    worldContactAudit.ids=worldRouteGraph.segments.filter(s=>!s.logicalOnly&&s.kind!=='sand').map(s=>s.id);";assert html.count(hook)==1;html=html.replace(hook,hook+'''\n    window.__roundingSupportRange=(id,start,end,spacing)=>{const seg=worldRouteGraph.segments.find(s=>s.id===id);return auditWorldRoadContact({segment:{...seg,lengthMeters:end-start},spacing,supports:[...supports,...worldContactBanks],bridges:[],ground:meshH,surface:(ref,lane,out)=>worldRideSurface.sample({...ref,ratio:(start+ref.ratio*(end-start))/seg.lengthMeters},lane,out)});};''');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+PROBE+html[m.end(1):]
server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=args.chrome,headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  def offline(route):
   url=route.request.url
   if not url.startswith(base+'/') or route.request.method not in ('GET','HEAD'):return route.abort()
   path=urlparse(url).path
   if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
   if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline visual QA.')
   if path.startswith('/api/'):return route.abort()
   return route.continue_()
  for rid,start,stations in [('coast-long','bay-junction',[])]:
   ctx=browser.new_context(viewport={'width':1020,'height':675},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:100,startWhenPedaling:false,startWhenPedalingConfigured:true,weather:"golden"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
   t0=time.monotonic();page.goto(f'{base}/ride.html?course=world&route={rid}&start={start}&direction=forward&race=0&testTrainer=1&testSpeedKmh=25&audit=physical-contact',wait_until='domcontentloaded',timeout=420000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt||!!window.__ICSA_BOOT?.failure',timeout=420000);assert not page.evaluate('window.__ICSA_BOOT?.failure'),err
   info=page.evaluate('window.__bestInfo()');assert info['card'] and info['id']==rid and info['closureGap']<.1,info;print(json.dumps({'route':rid,'boot_s':time.monotonic()-t0,'info':info}),flush=True)
   assert page.evaluate('window.__bestStart()');proof=[]
   cases=[('east-bay-to-pine-trailhead',False,18,2.2159041904115253,48.102120967519504),('east-bay-to-pine-trailhead',True,22,2.2159041904115253,48.102120967519504),('leck-south-valley-link',False,640,617.3634701845203,663.5527232310317),('leck-south-valley-link',True,645,617.3634701845203,663.5527232310317)]
   checked={}
   for id,rev,station,lo,hi in cases[:args.cases]:
    info1=page.evaluate('a=>window.__roundingSwitch(...a)',[id,rev]);scale=info1['length']/info1['mapLength']
    if id not in checked:checked[id]=page.evaluate('a=>window.__roundingSupportRange(...a)',[id,lo*scale,hi*scale,2]);print('Actual ground support',json.dumps({'id':id,'support':checked[id]}),flush=True);(OUT/'support.json').write_text(json.dumps(checked,indent=2))
    target=(info1['mapLength']-station if rev else station)*scale;runtime=page.evaluate('s=>window.__bestSeek(s)',target);page.wait_for_function('!!window.__bestProof',timeout=120000);q=page.evaluate('window.__bestProof');name=id+'-'+('R' if rev else 'F');(OUT/f'{name}.png').write_bytes(base64.b64decode(q.pop('frame').split(',',1)[1]));proof.append({'case':name,'runtime':runtime,'proof':q['proof']});print(json.dumps({'case':name,'proof':q['proof'],'errors':err}),flush=True);(OUT/'partial.json').write_text(json.dumps({'info':info,'proof':proof,'support':checked,'errors':err},indent=2))
   assert not err,err
   assert all(not any(a[k] for k in ['missing','belowGround','uncovered']) for a in checked.values()),checked
   for row in proof:
    q=row['proof'];assert q['contact'] and q['composer'] and not q['contextLost'] and all(x is not None and x<.03 for x in q['hits']),q
   ctx.close()
  browser.close()
finally:server.shutdown()
