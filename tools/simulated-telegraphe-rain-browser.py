"""Offline actual SIM Télégraphe rain-zone, no trainer/account/real forecast writes."""
import argparse,base64,functools,http.server,json,pathlib,threading,sys,re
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
if(SIM_ROUTE&&testTrainerEnabled)window.__rainScenarioQa=(action='probe',offset=0,capture=false)=>{
 const zone=simulatedTelegrapheZone;if(!zone)return {eligible:false,hidden:$('telegrapheRainControl').hidden};const originalS=st.s,originalP=camera.position.clone(),originalQ=camera.quaternion.clone();const s=Math.max(0,Math.min(LEN,zone.anchorM+offset));
 try{
  st.s=s;if(action==='off'||action==='on'){$('telegrapheRainSetting').checked=action==='on';$('telegrapheRainSetting').dispatchEvent(new Event('change'));}
  if(action==='manual-golden-button')document.querySelector('#wx [data-w=golden]').click();
  if(action==='manual-golden'||action==='manual-rain'||action==='manual-overcast'){const mode=action.substring(7);$('weatherMode').value=mode;$('weatherMode').dispatchEvent(new Event('change'));}
  const p=at(s,mkPose()),ahead=at(Math.min(LEN,s+18),mkPose());camera.position.set(p.p.x,p.p.y+1.62,p.p.z);if(ahead.p.distanceTo(p.p)>.2)camera.lookAt(ahead.p.x,ahead.p.y+1.55,ahead.p.z);else camera.lookAt(p.p.x+p.t.x*18,p.p.y+1.55,p.p.z+p.t.z*18);camera.updateMatrixWorld(true);updateSimulatedScenery(p.p.x,p.p.z,uTime.value,s,p.t.x,p.t.z);stepWeather(action.startsWith('manual')?20:0);rainU.uVel.value.copy(p.t).multiplyScalar(5);scene.updateMatrixWorld(true);
  warmupRefreshAt=-Infinity;renderWarmupCockpit();const warmupText=$('warmupSettings').textContent;const gal=real.climbs.find(c=>c.id.endsWith(':galibier'));
  const result={eligible:true,anchorM:zone.anchorM,anchorDistanceM:zone.anchorDistanceM,station:s,offset:s-zone.anchorM,scenario:simulatedTelegrapheRainAmount,target:zone.amountAt(s),rain:rainU.uRain.value,visible:rainMesh.visible,baseRain:wx.rain,enabled:simulatedTelegrapheEnabled,checked:$('telegrapheRainSetting').checked,hidden:$('telegrapheRainControl').hidden,pref:settings.telegrapheRainScenario,mode:settings.weather,grade:standaloneGradeAt(s),wind:settings.windBeaufort,HILLS,length:LEN,ascent:real.simulation.ascentMeters,snow:terrainSnowlineAt(p.p.y),warmupText,galibier:gal?{station:gal.summitMeters-45,amount:zone.amountAt(gal.summitMeters-45),snow:terrainSnowlineAt(simulatedStations.elevationAt(gal.summitMeters-45))}:null};
  if(capture){renderer.render(scene,camera);result.png=renderer.domElement.toDataURL('image/png');}return result;
 }finally{st.s=originalS;camera.position.copy(originalP);camera.quaternion.copy(originalQ);}
};
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');p.add_argument('--reload-check',action='store_true');p.add_argument('--preference',choices=['auto','off','rain'],default='auto');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 html=(ROOT/'ride.html').read_text(encoding='utf-8');m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;instrumented=html[:m.end(1)]+PROBE+html[m.end(1):]
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline scenario QA: account deliberately absent.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or ['sim-marmotte-croix','sim-reverse-marmotte-croix','sim-marmotte-glandon','sim-reverse-marmotte-glandon','sim-telegraphe-north-forward','sim-telegraphe-north-reverse']:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);pref={'graphicsDetail':75,'weather':'golden','windBeaufort':1};
    if a.preference=='off':pref['telegrapheRainScenario']=False
    if a.preference=='rain':pref['weather']='rain'
    ctx.add_init_script('if(!localStorage.getItem("vride-settings-v1"))localStorage.setItem("vride-settings-v1",'+json.dumps(json.dumps(pref))+');');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000)
    def run(action='probe',offset=0,capture=False):
     res=page.evaluate('v=>window.__rainScenarioQa(...v)',[action,offset,capture]);assert not err,err
     if capture and 'png' in res:(a.out/(rid+'-'+action+'-'+str(offset)+'.png')).write_bytes(base64.b64decode(res.pop('png').split(',',1)[1]));
     return res
    peak=run('probe',0,True);assert peak['eligible'] and not peak['hidden'],peak
    if a.preference=='auto':assert peak['enabled'] and peak['checked'] and peak['scenario']==1 and peak['rain']>.98 and peak['visible'] and 'Télégraphe' in peak['warmupText'],peak
    else:assert not peak['enabled'] and not peak['checked'] and peak['scenario']==0 and (peak['rain']>.98 if a.preference=='rain' else peak['rain']==0),peak
    if a.preference!='auto':run('manual-golden');peak=run('on',0,True)
    points=[run('probe',d,d in (-2000,2000)) for d in [-2000,-1000,-500,-200,0,200,500,1000,2000]];assert all(abs(x['scenario']-x['target'])<1e-8 and abs(x['rain']-x['scenario'])<1e-8 for x in points),points
    assert any(x['scenario']==0 for x in points) and any(0<x['scenario']<.99 for x in points)
    off=run('off',0,True);assert not off['enabled'] and not off['checked'] and off['scenario']==0 and off['rain']==0 and not off['visible'] and 'Télégraphe' not in off['warmupText'],off
    reon=run('on');assert reon['scenario']==1 and reon['visible'],reon
    manual=run('manual-golden-button');assert manual['pref']==False and not manual['enabled'] and manual['scenario']==0 and manual['rain']==0,manual
    rain=run('manual-rain');assert rain['scenario']==0 and rain['rain']>.98,rain
    clear=run('manual-golden');assert clear['scenario']==0 and clear['rain']==0,clear
    assert all(v['grade']==peak['grade'] and v['wind']==peak['wind'] and v['HILLS']==peak['HILLS'] and v['length']==peak['length'] and v['ascent']==peak['ascent'] for v in [off,reon,manual,rain,clear]),[peak,off,manual]
    if peak['galibier']:assert peak['galibier']['amount']==0 and peak['galibier']['snow']>.7,peak
    persisted=None
    if a.reload_check:
     assert page.evaluate('JSON.parse(localStorage.getItem("vride-settings-v1")).telegrapheRainScenario') is False
     page.reload(wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt || !!window.__ICSA_BOOT?.failure',timeout=180000);persisted=run('probe');assert persisted['pref'] is False and not persisted['checked'] and persisted['scenario']==0 and persisted['rain']==0,persisted
    print(json.dumps({'route':rid,'persisted':persisted,'peak':peak,'fades':[(x['offset'],x['rain']) for x in points],'off':off['rain'],'reON':reon['rain'],'manualDry':manual['rain'],'manualRain':rain['rain'],'manualClear':clear['rain'],'errors':err}),flush=True);ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
