"""Offline Chrome F/R smoke for the real virtual-route Sellaronda seam and actual lap progression scene.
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
if(SIM_ROUTE&&testTrainerEnabled){
 window.__loopGeometry=()=>{
  const a=at(0,mkPose()),b=at(LEN,mkPose()),l=at(LEN-1,mkPose()),r=at(LEN+1,mkPose()),contacts=[];
  for(const lane of [-3.5,0,3.5]){const x=sampleRoadContact(0,lane,{}),y=sampleRoadContact(LEN,lane,{});contacts.push(Math.hypot(x.x-y.x,x.y-y.y,x.z-y.z));}
  return {loop:SIM_LOOP,length:LEN,seam:real.loopSeam,xyzGap:a.p.distanceTo(b.p),tangentGap:a.t.distanceTo(b.t),crossingDist:l.p.distanceTo(r.p),contactGaps:contacts,gradeGap:Math.abs(gradeAtCourseStation(0)-gradeAtCourseStation(LEN)),widthGap:Math.abs(simulatedWidths.left[0]-simulatedWidths.left.at(-1))+Math.abs(simulatedWidths.right[0]-simulatedWidths.right.at(-1)),rows:N,roadSteps:standaloneRoadSteps};
 };
 window.__loopClimbRecordProbe=()=>{
  const original={activity:window.icsaActivity,elapsed:window.icsaElapsed,s:st.s,laps:simulatedCompletedLaps};let seconds=0;const fake={climbResults:[]},c=real.climbs[0],tick=s=>{st.s=s;seconds+=2;updateSimulatedClimbDisplay(true);};
  try{window.icsaElapsed=()=>seconds;window.icsaActivity=fake;simulatedCompletedLaps=0;tick(c.startMeters-1);tick(c.summitMeters+1);if(fake.climbResults.length)throw Error('teleport record');
   window.icsaActivity=null;updateSimulatedClimbDisplay(true);window.icsaActivity=fake;
   for(const lap of [0,1]){simulatedCompletedLaps=lap;tick(c.startMeters-1);tick(c.startMeters+1);for(let d=c.startMeters+51;d<c.summitMeters;d+=50)tick(d);tick(c.summitMeters+1);tick(c.summitMeters+2);}return fake.climbResults.map(q=>({lap:q.lap,elapsed:q.elapsedSeconds,complete:q.complete,key:q.profileKey}));
  }finally{window.icsaActivity=null;updateSimulatedClimbDisplay(true);window.icsaActivity=original.activity;window.icsaElapsed=original.elapsed;st.s=original.s;simulatedCompletedLaps=original.laps;}
 };
 window.__loopPrepare=async mode=>{
  landing.classList.remove('hidden');const row=(await getLibraryRoutes()).find(r=>r.id===SIM_ROUTE_ID);await applyRouteLibrarySelection(row,'start',{roundGoal:null,afterGoal:'continue'});const unbounded={selection:readLapSelection(),summary:indoorSummaryMode.textContent};await applyRouteLibrarySelection(row,'start',{roundGoal:2,afterGoal:mode});
  const selection=readLapSelection(),summary=$('indoorSummaryMode').textContent;
  if($('indoorRideSetupDialog').open)$('indoorRideSetupDialog').close();landing.classList.add('hidden');startActivityNow('offline-loop-qa');
  return {unbounded,selection,summary,option:row.rideOptions.canSetRoundGoal,activityGoal:window.icsaActivity?.lapGoal,activityMode:window.icsaActivity?.lapEndMode};
 };
 window.__loopApproach=()=>{const activity=window.icsaActivity;st.s=LEN-2;st.dist=simulatedCompletedLaps*LEN+st.s;activity.lastElevationMeters=simulatedStations.elevationAt(st.s);return {lap:simulatedCompletedLaps,station:st.s,total:st.dist};};
 window.__loopRead=()=>({station:st.s,total:st.dist,laps:simulatedCompletedLaps,stopped:!!window.icsaActivity?.lapGoalFinished,paused:!!window.icsaActivity?.paused,records:window.icsaActivity?.climbResults?.length,ascent:window.icsaActivity?.ascentMeters,ascentBase:simulatedLapAscentBase,hud:$('worldCircuitProgress').textContent,dialog:$('endRideDialog').open});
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
   for route_id in a.route or ['sim-sellaronda-forward','sim-sellaronda-reverse']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);page=ctx.new_page();errors=[];failed=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('requestfailed',lambda r:failed.append({'url':r.url,'failure':r.failure}) if r.url.startswith(base+'/') else None)
    page.goto(f'{base}/ride.html?course=custom&simRoute={route_id}&testTrainer=1&testSpeedKmh=36',wait_until='domcontentloaded',timeout=120000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=120000)
    boot=page.evaluate('({stage:window.__ICSA_BOOT?.stage,failure:window.__ICSA_BOOT?.failure,probe:typeof window.__loopGeometry})');assert boot['probe']=='function' and not boot.get('failure'),{'route':route_id,'boot':boot,'errors':errors,'localFailures':failed}
    geo=page.evaluate('window.__loopGeometry()');assert geo['loop'] and geo['xyzGap']<1e-6 and geo['tangentGap']<1e-6 and max(geo['contactGaps'])<1e-6 and geo['gradeGap']<1e-6 and geo['widthGap']<1e-6 and geo['roadSteps']==geo['rows']-1 and geo['crossingDist']<2.1,geo
    records=page.evaluate('window.__loopClimbRecordProbe()');assert [r['lap'] for r in records]==[1,2] and all(r['complete'] and r['elapsed']>0 for r in records) and records[0]['key']==records[1]['key'],records
    mode='stop' if route_id.endswith('forward') else 'continue'
    prepare=page.evaluate('mode=>window.__loopPrepare(mode)',mode);assert prepare['option'] and prepare['selection']['matched'] and prepare['activityGoal']==2 and prepare['activityMode']==mode and '2 rondes' in prepare['summary'] and not prepare['unbounded']['selection']['goalEnabled'] and 'Vrij doorrijden' in prepare['unbounded']['summary'],prepare
    page.evaluate('window.__loopApproach()');page.wait_for_function('window.__loopRead().laps===1 && /Lap 2|Ronde 2/.test(window.__loopRead().hud)',timeout=30000);first=page.evaluate('window.__loopRead()');assert first['station']<100 and first['total']>=geo['length'] and first['records']==0 and not first['paused'],first
    page.evaluate('window.__loopApproach()');page.wait_for_function('window.__loopRead().stopped || window.__loopRead().laps===2',timeout=30000);second=page.evaluate('window.__loopRead()');assert second['records']==0,second
    if mode=='stop':assert second['stopped'] and second['paused'] and second['dialog'] and abs(second['total']-2*geo['length'])<1e-5,second
    else:assert not second['stopped'] and second['laps']==2 and second['station']<100 and second['total']>=2*geo['length'] and not second['paused'],second
    result={'geometry':geo,'preparation':prepare,'syntheticClimbProof':records,'firstLap':first,'secondLap':second}
    assert not errors,errors
    print(json.dumps({'route':route_id,'browser':browser.version,'result':result,'pageErrors':errors}),flush=True);page.close();ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
