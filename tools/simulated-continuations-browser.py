"""Offline user-flow check: no account, real trainer or production writes.
The picker, device step, and route loading use ordinary DOM interactions.
Read-only instrumentation checks the actual chosen route, stations and contact.
"""
import argparse, functools, http.server, json, pathlib, threading, sys, re, math
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
PAIRS={
 'sim-combo-sella-gardena-sella-pordoi':'sim-sella-gardena-sella-forward',
 'sim-combo-sella-gardena-sella-pordoi-return':'sim-sella-pordoi-sella-reverse',
 'sim-coast-hoeken-noordwijk':'sim-coast-hoeken-scheveningen',
 'sim-coast-noordwijk-hoeken':'sim-coast-noordwijk-scheveningen',
}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
class QuietServer(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):
   super().handle_error(request,address)
PROBE=r'''
if(testTrainerEnabled){
 window.__comboRows=async(baseId,targetId)=>{const rows=await getLibraryRoutes(),b=rows.find(r=>r.id===baseId),t=rows.find(r=>r.id===targetId);return {base:b,target:t,expectedMetrics:[`${indoorNumber(t.distanceMeters/1000,2)} km`,`+${indoorNumber(t.ascentMeters)} m`,indoorTime(t.estimatedSeconds)],total:rows.filter(r=>r.originKey==='simulated-route').reduce((n,r)=>n+r.rideOptions.connectionIds.length,0)};};
 window.__comboSelected=()=>({id:selectedSimulation?.id,search:selectedRideSearch(),round:readLapSelection(),name:$('indoorSummaryName').textContent,mode:$('indoorSummaryMode').textContent,metrics:$('indoorSummaryMetrics').textContent});
 window.__comboAudit=async baseId=>{if(!SIM_ROUTE)return null;const rows=await getLibraryRoutes(),row=rows.find(r=>r.id===SIM_ROUTE_ID),source=await import('./assets/simulated-routes.mjs?v=9').then(m=>m.loadSimulatedRoute(baseId));const end=source.road.at(-1);let best={distance:Infinity};for(let j=1;j<real.road.length;j++){const a=real.road[j-1],b=real.road[j],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((end[0]-a[0])*dx+(end[2]-a[2])*dz)/(dx*dx+dz*dz||1))),distance=Math.hypot(a[0]+t*dx-end[0],a[2]+t*dz-end[2]);if(distance<best.distance)best={distance,row:j-1+t};}
 const start=window.vrideSimulatedStationQaAt(0),startExpected=source.road[0],startGap=Math.hypot(start.xyz[0]-startExpected[0],start.xyz[2]-startExpected[2]),startHeightGap=Math.abs(start.xyz[1]-startExpected[1]);const seam=simulatedStations.stationAtRow(best.row),samples=[-64,-25,-8,0,8,25,64].map(offset=>window.vrideSimulatedStationQaAt(seam+offset));return {id:SIM_ROUTE_ID,region:real.simulation.region,world:WORLD_ROUTE,graph:!!worldRouteRuntime,loop:SIM_LOOP,length:LEN,climbs:real.climbs.map(c=>({id:c.id,start:c.startMeters,end:c.summitMeters})),expectedClimbs:row.climbs.map(c=>({id:c.id,start:c.start,end:c.end})),startGap,startHeightGap,lapGoal:window.icsaActivity?.lapGoal??null,seam,seamGap:best.distance,samples,graphics:settings.graphicsDetail};};
}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append',choices=PAIRS);p.add_argument('--capture',action='store_true');p.add_argument('--graphics',type=int,default=25);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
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
   for target in a.route or PAIRS:
    source=PAIRS[target];ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline_only);ctx.add_init_script(f'localStorage.setItem("vride-settings-v1",JSON.stringify({{graphicsDetail:{a.graphics}}}));');page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'{base}/ride.html?testTrainer=1&testSpeedKmh=36&open=routes',wait_until='domcontentloaded',timeout=300000)
    page.wait_for_function('typeof window.__comboRows==="function" && document.querySelector("#routeLibraryDialog")?.open',timeout=300000)
    info=page.evaluate('([a,b])=>window.__comboRows(a,b)',[source,target]);assert info['total']==18 and target in info['base']['rideOptions']['connectionIds'],info
    print(json.dumps({'target':target,'stage':'picker-ready'},ensure_ascii=True),flush=True)
    card=page.locator(f'[data-rl-route="{source}"]').first
    if not card.is_visible():
     page.locator('#routeLibraryDialog input[name="q"]').fill(info['base']['name'].replace(' · virtueel',''))
    card.click(timeout=30000);combo=page.locator('[data-rl-combine]');combo.evaluate("select=>{const option=new Option('invalid','sim-marmotte-glandon');select.add(option);select.value=option.value;}");page.locator('[data-rl-action=\"start\"]').click();assert page.locator('#routeLibraryDialog').is_visible() and 'niet meer beschikbaar' in page.locator('.rl-ride-plan .rl-plan-note').inner_text();combo.select_option(target)
    page.locator('.rl-hero h3').wait_for();assert page.locator('.rl-hero h3').inner_text()==info['target']['name'];assert 'Vooraf samengestelde route' in page.locator('.rl-ride-combo').inner_text();assert 'geen live afslag' in page.locator('.rl-ride-plan .rl-plan-note').inner_text();assert not page.locator('.rl-lap-plan').is_visible();assert page.locator('.rl-segment').count()==len(info['target']['climbs'])
    if a.capture:page.screenshot(path=str(a.out/(target+'-picker.png')),timeout=120000)
    page.locator('[data-rl-action="start"]').click();page.locator('#indoorRideSetupDialog').wait_for(state='visible',timeout=30000);selected=page.evaluate('window.__comboSelected()');assert selected['id']==target and parse_qs(urlparse(selected['search']).query)['simRoute']==[target] and selected['name']==info['target']['name'] and 'start tot finish' in selected['mode'] and all(value in selected['metrics'] for value in info['expectedMetrics']),selected
    if a.capture:page.screenshot(path=str(a.out/(target+'-devices.png')),timeout=120000)
    print(json.dumps({'target':target,'stage':'devices-ready','selection':selected},ensure_ascii=True),flush=True)
    page.locator('#startRide').click();page.wait_for_url(f'**simRoute={target}**',timeout=300000);page.wait_for_function('typeof window.__comboAudit==="function" && (!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure)',timeout=300000)
    assert not page.evaluate('window.__ICSA_BOOT?.failure || null'),target
    audit=page.evaluate('source=>window.__comboAudit(source)',source);assert audit['id']==target and not audit['world'] and not audit['graph'] and not audit['loop'] and audit['graphics']==a.graphics and abs(audit['length']-info['target']['distanceMeters'])<1e-5 and audit['climbs']==audit['expectedClimbs'],audit
    assert audit['seamGap']<3 and audit['startGap']<3 and audit['startHeightGap']<3 and audit['lapGoal'] is None,audit
    for sample in audit['samples']:
     assert sample['contactXYZ'] is not None and abs(sample['contactXYZ'][1]-sample['xyz'][1])<.001 and abs(sample['rawGrade'])<25 and abs(sample['station']-sample['inverseStation'])<1e-6,sample
    assert not errors,errors
    proof={'target':target,'stage':'engine-verified','selection':selected,'audit':audit,'pageErrors':errors};(a.out/(target+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps(proof,ensure_ascii=True),flush=True);page.close();ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
