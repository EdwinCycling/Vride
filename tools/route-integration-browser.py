"""Offline Chrome cross-region finite-route and authored world-circuit smoke.
The local server instruments a served copy of ride.html only, no account, physical
trainer, external sites, history or production writes. Images are local QA captures.
"""
import argparse, base64, functools, http.server, json, pathlib, threading, sys, re
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
class QuietServer(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):
   super().handle_error(request,address)
PROBE=r'''
if(testTrainerEnabled) {
 window.__regionSmoke=async()=>{
  const rows=SIM_ROUTE?await getLibraryRoutes():[];const row=rows.find(r=>r.id===SIM_ROUTE_ID);const contract=SIM_ROUTE?await import('./assets/simulated-continuations.mjs?v=1'):null;const expectedConnections=contract?contract.withSimulatedContinuations(rows).find(r=>r.id===SIM_ROUTE_ID)?.rideOptions.connectionIds:[];
  if(SIM_ROUTE){const a=at(0,mkPose()),b=at(LEN,mkPose()),g=[sampleRoadContact(0,0,{}),sampleRoadContact(LEN/2,0,{}),sampleRoadContact(LEN,0,{})];return {sim:SIM_ROUTE,world:WORLD_ROUTE,region:real.simulation.region,id:SIM_ROUTE_ID,loop:LOOP_ROUTE,connectionIds:row.rideOptions.connectionIds,expectedConnections,canSetRoundGoal:row.rideOptions.canSetRoundGoal,length:LEN,endpointGap:a.p.distanceTo(b.p),contacts:g.map(p=>!!p),graph:!!worldRouteRuntime};}
  const itinerary=selectedWorldItinerary(),r=worldRouteRuntime,L=itinerary.distanceMeters,samples=[];let min=Infinity,max=0,lastMax=0,visualDelta=0;for(let s=0;s<L;s+=20){const a=r.sampleAt(Math.max(0,s-10)),b=r.sampleAt(Math.min(L,s+10)),p=r.sampleAt(s),grade=100*(b.elevationMeters-a.elevationMeters)/(Math.min(L,s+10)-Math.max(0,s-10));min=Math.min(min,grade);max=Math.max(max,grade);if(s>L-2000)lastMax=Math.max(lastMax,grade);visualDelta=Math.max(visualDelta,Math.abs(p.y-p.elevationMeters));}
  for(const s of [0,350,3120,7150,8760,L-2000,L-20,L]){const p=r.sampleAt(s),contact=sampleRoadContact(s,0,{});samples.push({s,segment:p.segmentId,y:p.y,elevation:p.elevationMeters,contact:!!contact,contactY:contact?.y??null});}
  const a=r.sampleAt(0),b=r.sampleAt(L),bridgeProof=JSON.parse(document.documentElement.dataset.tuscanViaducts||'[]').filter(v=>itinerary.legs.some(l=>l.edgeId===v.segmentId)).map(v=>({from:v.from,to:v.to,headroom:v.headroom,span:v.maxUnsupportedSpan,piers:v.pierCenters.length})),contactAudit=[];if(worldContactAudit)for(const id of [...new Set(itinerary.legs.map(l=>l.edgeId))])contactAudit.push(await worldContactAudit(id,8));return {bridgeProof,contactAudit,graphicsDetail:settings.graphicsDetail,sim:SIM_ROUTE,world:WORLD_ROUTE,id:itinerary.id,length:L,ascent:itinerary.ascentMeters,edges:itinerary.legs.map(e=>e.edgeId),closureGap:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),minGrade:min,maxGrade:max,last2000MaxGrade:lastMax,visualElevationDelta:visualDelta,samples};
 };
 window.__regionOpenEnd=()=>{if(!SIM_ROUTE||LOOP_ROUTE)throw Error('not a finite regional route');landing.classList.add('hidden');startActivityNow('offline-integration-qa');st.s=LEN-2;st.dist=LEN-2;window.icsaActivity.lastElevationMeters=simulatedStations.elevationAt(st.s);return LEN;};
 window.__regionOpenState=()=>({station:st.s,total:st.dist,finished:!!window.icsaActivity?.openCourseFinished,paused:!!window.icsaActivity?.paused,laps:window.icsaActivity?.lapGoal??null,dialog:$('endRideDialog').open,records:window.icsaActivity?.climbResults?.length});
 window.__pienzaSeek=s=>{if(!WORLD_ROUTE||SIM_ROUTE)throw Error('not an authored world circuit');const d=worldRouteRuntime.getState().progressMeters;if(s<d)throw Error('forward QA only');worldRouteRuntime.advance(s-d,{cadenceRpm:80,elapsedMs:1000});st.s=worldRouteRuntime.getState().progressMeters;const pose=worldRouteRuntime.sampleAt(st.s);updateWorldRoadStreaming(pose.x,pose.z,true);updateWorldTerrainDetail(pose.x,pose.z);return st.s;};
 window.__pienzaCapture=(side=false)=>{const p=at(st.s,mkPose()),ahead=at(st.s+18,mkPose()),old=camera.position.clone(),q=camera.quaternion.clone();if(side){camera.position.set(p.p.x+p.r.x*65,p.p.y+21,p.p.z+p.r.z*65);camera.lookAt(p.p.x,p.p.y-10,p.p.z);}else{camera.position.set(p.p.x,p.p.y+1.62,p.p.z);camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);}camera.updateMatrixWorld(true);renderer.render(scene,camera);const png=renderer.domElement.toDataURL('image/png');camera.position.copy(old);camera.quaternion.copy(q);return png;};
}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=QuietServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');match=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert match;instrumented=html[:match.end(1)]+PROBE+html[match.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline_only(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline route-engine harness: account integration deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for route_id in a.route or ['sim-coast-hoeken-noordwijk','sim-marmotte-glandon','pienza']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);
    if not route_id.startswith('sim-'):ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:35}));')
    page=ctx.new_page();errors=[];failed=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    query=f'course=custom&simRoute={route_id}' if route_id.startswith('sim-') else f'course=world&route={route_id}&start={"tuesday-border-start" if route_id=="tuesday-group-ride-border" else "pienza-finish"}&direction=forward&audit=physical-contact'
    page.goto(f'{base}/ride.html?{query}&testTrainer=1&testSpeedKmh=36',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=300000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__regionSmoke})');assert boot['probe']=='function' and not boot.get('failure'),{'route':route_id,'boot':boot,'errors':errors,'localFailures':failed}
    result=page.evaluate('window.__regionSmoke()')
    if route_id.startswith('sim-'):
     assert result['sim'] and not result['world'] and not result['graph'] and not result['loop'] and not result['canSetRoundGoal'] and result['connectionIds']==result['expectedConnections'] and all(result['contacts']),result
     page.evaluate('window.__regionOpenEnd()');page.wait_for_function('window.__regionOpenState().finished',timeout=30000);ending=page.evaluate('window.__regionOpenState()');assert ending['finished'] and ending['paused'] and ending['dialog'] and ending['laps'] is None and abs(ending['total']-result['length'])<1e-5 and ending['records']==0,ending;result['finish']=ending
    else:
     assert not result['sim'] and result['world'] and result['id']==route_id and result['closureGap']<.01 and (not route_id.startswith('pienza') or result['last2000MaxGrade']<1) and all(p['contact'] for p in result['samples']),result
     print(json.dumps({'route':route_id,'physicalAudit':result}),flush=True)
     stations=[0,7150,8760,result['length']-1500,result['length']-20] if route_id.startswith('pienza') else [0,15810,16380,result['length']-1500,result['length']-20]
     for station in stations:
      page.evaluate('s=>window.__pienzaSeek(s)',station);page.wait_for_timeout(1000);png=page.evaluate('window.__pienzaCapture()');(a.out/(route_id+'-'+str(round(station))+'.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
      if station in (7150,8760,15810,16380):
       png=page.evaluate('window.__pienzaCapture(true)');(a.out/(route_id+'-'+str(round(station))+'-side.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
    assert not errors,errors
    print(json.dumps({'route':route_id,'browser':browser.version,'result':result,'pageErrors':errors}),flush=True);page.close();ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
