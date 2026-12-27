"""Offline Pine Hollow finish taper proof. One normal-render Chromium world.

The first itinerary is loaded via the normal ride URL. For reverse motion the
QA probe reselects via the same compile/runtime constructor on the already
prepared physical world. No physical trainer, account, network or ride save.
Use --out PATH (directory for local JSON and screenshots).
"""
import argparse, base64, functools, http.server, json, pathlib, threading, sys, re, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--out',type=pathlib.Path,required=True);OUT=parser.parse_args().out;OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
PROBE=r'''
if(testTrainerEnabled&&WORLD_ROUTE){
 window.__pineInfo=()=>{const t=selectedWorldItinerary(),r=worldRouteRuntime;let s=0;for(const leg of t.legs){const seg=worldRouteGraph.segments.find(x=>x.id===leg.edgeId),L=seg.lengthMeters;if(seg.id==='pine-hollow-mtb'){return {route:t.id,start:s,finish:s+L,seam:leg.reverse?s:s+L,reverse:leg.reverse,length:L,detail:settings.graphicsDetail,hills:HILLS};}s+=L;}throw Error('Missing Pine edge');};
 window.__pineRange=async()=>{const info=window.__pineInfo(),r=worldRouteRuntime,h=m=>r.sampleAt(m).elevationMeters,from=info.seam-(info.reverse?20:200),to=info.seam+(info.reverse?200:20),rows=[];let sent=null;
 for(let s=from;s<=to+1e-6;s+=2.5){const p=r.sampleAt(s),g=sampleRideGrade(h,s),target=trainerGradeTarget(g,HILLS),now=250*rows.length;sent=nextTrainerGrade({target,sent:sent??target,acknowledgedAt:now-250,now,active:true});const ftms=simParams(sent,SURFACES[0],0).getInt16(3,true)/100;const lanes=p.surfaceKind==='trail'?[-.2,0,.2]:[-1.25,0,1.25],contacts=lanes.map(l=>{const q=sampleRoadContact(s,l,{});return q?{y:q.y,ground:meshH(q.x,q.z),gap:q.y-meshH(q.x,q.z)}:null;});rows.push({s,segment:p.segmentId,offset:s-info.seam,profile:p.elevationMeters,grade:g,target,cmd:sent,ftms,contacts});}
 return {info,rows,support:await window.__pineSupportRange('pine-hollow-mtb',14800,15000,4)};};
 window.__pineSeek=target=>{if(!window.icsaActivity){landing.classList.add('hidden');if(!startActivityNow('offline-pine-finish-qa'))throw Error('test trainer start failed');}window.icsaActivity.paused=true;const r=worldRouteRuntime,d=target-r.getState().progressMeters;if(d<0)throw Error('forward staged positions only');r.advance(d,{cadenceRpm:80,elapsedMs:1000});st.s=r.getState().progressMeters;st.dist=st.s;const p=r.sampleAt(st.s);updateWorldRoadStreaming(p.x,p.z,true);updateWorldTerrainDetail(p.x,p.z);grade=sampleRideGrade(worldElevationAtRideProgress,st.s);st.v=0;return st.s;};
 window.__pineSwitchReverse=()=>{window.icsaActivity.paused=true;const c=compileWorldCircuit(worldRouteGraph,WORLD_CIRCUITS.find(x=>x.id==='scenic-pine-valley-return'));if(!c||Math.abs(c.distanceMeters-worldSelectedCircuit.distanceMeters)>1e-6)throw Error('Reverse circuit distance mismatch');worldSelectedCircuit=c;worldRouteChoice={...worldRouteChoice,startId:c.start,direction:'forward',routeId:c.id};worldRouteRuntime=worldRouteRuntimeModule.createWorldRouteRuntime({graph:worldRouteRuntimeGraph,startNodeId:c.start,direction:'forward',itinerary:c.legs,finite:false});st.s=0;st.dist=0;activeLapStop=null;return window.__pineInfo();};
 window.__pineMotion=end=>{const target=trainerGradeTarget(grade,HILLS);window.__pineMovement={start:st.s,end,rows:[],frames:[],sent:target,previousAt:performance.now()-250};window.__pineMovementResult=null;window.icsaActivity.paused=false;};
}
'''
CAPTURE=r'''
if(testTrainerEnabled&&window.__pineMovement){
 const m=window.__pineMovement,s=st.s,p=worldRouteRuntime.sampleAt(s),target=trainerGradeTarget(grade,HILLS),cmd=nextTrainerGrade({target,sent:m.sent,acknowledgedAt:m.previousAt,now:performance.now(),active:true});m.sent=cmd;m.previousAt=performance.now();
 const meshes=[];scene.traverse(o=>{if(o.isMesh&&o.visible&&(o.name==='World road batch'||o.name==='World road junction'))meshes.push(o);});const ray=new THREE.Raycaster(),lanes=p.surfaceKind==='trail'?[-.2,0,.2]:[-1.25,0,1.25],hits=[];
 for(const lane of lanes){const q=sampleRoadContact(s,lane,{});if(!q){hits.push(null);continue;}ray.set(new V3(q.x,q.y+4,q.z),new V3(0,-1,0));ray.near=0;ray.far=8;const hs=ray.intersectObjects(meshes,false);hits.push(hs.length?Math.min(...hs.map(k=>Math.abs(k.point.y-q.y))):null);}
 m.rows.push({s,segment:p.segmentId,offset:s-window.__pineInfo().seam,speed:st.v,rollingGrade:rollingGradePercent,smoothedGrade:grade,target,cmd,ftms:simParams(cmd,SURFACES[0],0).getInt16(3,true)/100,hits,composer:!!activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost()});
 console.log('[pine-motion]'+JSON.stringify(m.rows.at(-1)));
 if(!m.frames.length||s>=m.end)m.frames.push(renderer.domElement.toDataURL('image/png'));
 if(s>=m.end){window.icsaActivity.paused=true;window.__pineMovementResult=m;window.__pineMovement=null;}
}
'''
html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+CAPTURE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+PROBE+html[m.end(1):]
hook='    worldContactAudit.ids=worldRouteGraph.segments.filter(s=>!s.logicalOnly&&s.kind!==\'sand\').map(s=>s.id);';assert html.count(hook)==1;html=html.replace(hook,hook+'''\n    window.__pineSupportRange=(id,start,end,spacing)=>{const seg=worldRouteGraph.segments.find(s=>s.id===id);return auditWorldRoadContact({segment:{...seg,lengthMeters:end-start},spacing,supports:[...supports,...worldContactBanks],bridges:[],ground:meshH,surface:(ref,lane,out)=>worldRideSurface.sample({...ref,ratio:(start+ref.ratio*(end-start))/seg.lengthMeters},lane,out)});};''');
server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  def offline(route):
   url=route.request.url
   if not url.startswith(base+'/') or route.request.method not in ('GET','HEAD'):return route.abort()
   path=urlparse(url).path
   if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
   if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline route QA.')
   if path.startswith('/api/'):return route.abort()
   return route.continue_()
  rid='scenic-pine-valley'
  ctx=browser.new_context(viewport={'width':960,'height':640},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:60,startWhenPedaling:false,startWhenPedalingConfigured:true,weather:"golden"}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)))
  def on_console(msg):
   if msg.text.startswith('[pine-motion]'):print(msg.text,flush=True)
   elif msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text):err.append(msg.text)
  page.on('console',on_console)
  t0=time.monotonic();page.goto(f'{base}/ride.html?course=world&route={rid}&direction=forward&race=0&testTrainer=1&testSpeedKmh=36&hills=80&audit=physical-contact',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt||!!window.__ICSA_BOOT?.failure',timeout=180000);assert not page.evaluate('window.__ICSA_BOOT?.failure'),err;print(rid,'boot',time.monotonic()-t0,'errors',err,flush=True)
  for rid in ['scenic-pine-valley','scenic-pine-valley-return']:
   if rid.endswith('return'):print('QA reselect same prepared graph',page.evaluate('window.__pineSwitchReverse()'),flush=True)
   proof=page.evaluate('window.__pineRange()');info=proof['info'];proof['motion']=[];proof['errors']=err;(OUT/f'{rid}-short.json').write_text(json.dumps(proof,indent=2));print(json.dumps({'route':rid,'info':info,'support':proof['support'],'rangeRows':len(proof['rows'])}),flush=True)
   seam=info['seam'];station=seam-.75;page.evaluate('s=>window.__pineSeek(s)',station);page.evaluate('e=>window.__pineMotion(e)',station+1.5)
   try:page.wait_for_function('!!window.__pineMovementResult',timeout=60000)
   except Exception as e:raise RuntimeError('Motion bound reached; range proof saved before movement') from e
   q=page.evaluate('window.__pineMovementResult');frames=q.pop('frames');proof['motion'].append(q);proof['errors']=err;(OUT/f'{rid}-short.json').write_text(json.dumps(proof,indent=2));print(json.dumps({'route':rid,'motion':q['rows'],'errors':err}),flush=True)
   for i,frame in enumerate(frames):(OUT/f'{rid}-short-{i}.png').write_bytes(base64.b64decode(frame.split(',',1)[1]));
   assert not err,err
   assert len(proof['rows'])==89 and all(c is not None for r in proof['rows'] for c in r['contacts']),proof['support']
   assert proof['support']['checks']==153 and not any(proof['support'][k] for k in ['missing','belowGround','uncovered']),proof['support']
   assert all(abs(r['cmd']-r['ftms'])<1e-8 for r in proof['rows'])
   assert 3<=len(q['rows'])<=5 and len({r['segment'] for r in q['rows']})==2,q['rows']
   assert all(r['composer'] and not r['contextLost'] and all(v is not None and v<.02 for v in r['hits']) for r in q['rows']),q['rows']
  ctx.close()
  browser.close()
finally:server.shutdown()
