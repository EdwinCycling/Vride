"""Offline same-camera SIM asphalt rain-ripple A/B, live test-trainer motion and actual shader probes. Only served HTML instrumented; no account or ride writes."""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,subprocess,math
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
class Server(http.server.ThreadingHTTPServer):
 request_queue_size=128
 def handle_error(self,request,address):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionAbortedError,ConnectionResetError)):super().handle_error(request,address)
HOOK=r'''
// Fixture observer: preserve native material cache key and all actual shader code.
const qaSimAsphaltCompiled=new Map();for(const m of riderRoadMaterials){const prior=m.onBeforeCompile,key=m.customProgramCacheKey();m.onBeforeCompile=function(s,r){prior.call(this,s,r);qaSimAsphaltCompiled.set(m,s);};m.customProgramCacheKey=()=>key;}
'''
SEEK=r'''
window.__qaSimAsphaltStart=({station,weather,count})=>{if(!SIM_ROUTE||WORLD_ROUTE||TRACK_ROUTE)throw Error('wrong simulated asphalt route');overrideSimulatedWeatherByUser();applyWeatherMode(weather,true,false);landing.classList.add('hidden');if(!window.icsaActivity)startActivityNow('offline-sim-asphalt-qa');if(!window.icsaActivity)throw Error('test trainer not started');window.icsaActivity.paused=true;st.s=station;st.dist=station;st.v=0;window.__qaSimAsphaltResult=null;window.__qaSimAsphaltError=null;window.__qaSimAsphaltCapture={station,weather,count,warm:8,static:null,frames:[]};};
'''
CAPTURE=r'''
if(testTrainerEnabled&&window.__qaSimAsphaltCapture){try{const q=window.__qaSimAsphaltCapture;function capture(){const ray=new THREE.Raycaster(),roadRays=[];for(const lane of [-2.4,0,2.4]){const p=sampleRoadContact(st.s,lane,{});if(!p)throw Error('missing contact');ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObject(road,true)[0],t=ray.intersectObject(terrain,true)[0];roadRays.push({error:h?Math.abs(5-h.distance):null,buried:!!t&&t.distance<4.9});}const m=nativeRoadMaterial,shader=qaSimAsphaltCompiled.get(m),state=visualWx;const wetMap=m.roughnessMap?.image,g=wetMap?.getContext?.('2d'),samples=[];if(g){for(const [x,y]of [[4,4],[128,128],[256,256],[384,384],[508,508]])samples.push(g.getImageData(x,y,1,1).data[1]/255);}const trackRoi=[];for(const lanes of [[-2.7,-.45],[.45,2.7]])for(let offset=7;offset<45;offset+=2){const quad=[[offset,lanes[0]],[offset,lanes[1]],[offset+2,lanes[1]],[offset+2,lanes[0]]].map(([d,l])=>{const p=sampleRoadContact(st.s+d,l,{});if(!p)return null;const t=new V3(p.x,p.y+.008,p.z).project(camera);return [(t.x+1)*renderer.domElement.width/2,(1-t.y)*renderer.domElement.height/2,t.z];});if(quad.every(p=>p&&p[2]>-1&&p[2]<1))trackRoi.push(quad.map(p=>p.slice(0,2)));}return {trackRoi,station:st.s,speed:st.v,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,screen:[renderer.domElement.width,renderer.domElement.height],roadRays,sourceElevation:sourceElevationAt(st.s),grade:gradeAtCourseStation(st.s),length:LEN,weather:{mode:q.weather,rain:state.rain,snow:state.snow,rough:state.rough,tint:state.tint,precipitation:weatherPrecipitation,snowVisible:snowMesh.visible,rainVisible:rainMesh.visible},material:{actual:road.material===m,registered:worldWeatherAsphaltMaterials.has(m),count:worldWeatherAsphaltMaterials.size,key:m.customProgramCacheKey(),roughness:m.roughness,tint:m.color.r,normalScale:m.normalScale.toArray(),roughnessMapSamples:samples,roughnessMapRepeat:m.roughnessMap.repeat.toArray(),mapRepeat:m.map.repeat.toArray(),shaderCompiled:!!shader,ripple:shader?.fragmentShader.includes('uRoadRainRippleGain * uRain')??false,rainRippleGain:shader?.uniforms.uRoadRainRippleGain?.value??null,rainRipple:shader?.uniforms.uRain?.value??null,moisture:shader?.uniforms.uWorldAsphaltMoisture?.value??null,shaderRain:shader?.uniforms.uWorldAsphaltRain?.value??null,wetMapPatched:shader?.fragmentShader.includes('roughnessFactor=mix(max(roughnessFactor,.87),weatherSurface,uWorldAsphaltMoisture)')??false,fineFilmRipples:shader?.fragmentShader.includes('vec2 simRainRipple(')??false},composer:activeGraphicsProfile.composerEnabled,bloom:bloom?.enabled??null,contextLost:renderer.getContext().isContextLost(),png:renderer.domElement.toDataURL('image/png')};}
 if(q.warm>0){if(--q.warm===0){q.static=capture();window.icsaActivity.paused=false;}}else if(st.v>0&&(!q.frames.length||st.s-q.frames.at(-1).station>.12)){q.frames.push(capture());if(q.frames.length>=q.count){window.icsaActivity.paused=true;window.__qaSimAsphaltResult={static:q.static,frames:q.frames};window.__qaSimAsphaltCapture=null;}}
}catch(e){window.__qaSimAsphaltError=String(e?.stack??e);window.__qaSimAsphaltCapture=null;}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',required=True);p.add_argument('--station',type=float,required=True);p.add_argument('--detail',type=int,default=75);p.add_argument('--baseline-commit');p.add_argument('--mode',action='append',choices=['golden','rain','snow','heavySnow','lightRain']);p.add_argument('--motion',type=int,default=5);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=subprocess.check_output(['git','show',a.baseline_commit+':ride.html'],cwd=ROOT).decode('utf-8') if a.baseline_commit else (ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+'\n'+CAPTURE,1);needle='// Build two continuous gritted verges from the *same* edge vertices as the asphalt.';assert html.count(needle)==1;html=html.replace(needle,HOOK+'\n'+needle,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+SEEK+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline SIM asphalt QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={a.route}&testTrainer=1&testSpeedKmh=40',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000)
   res={};candidate=not bool(a.baseline_commit)
   for mode in a.mode or ['golden','rain','lightRain']:
    page.evaluate('p=>window.__qaSimAsphaltStart(p)',{'station':a.station,'weather':mode,'count':a.motion});page.wait_for_function('!!window.__qaSimAsphaltResult||!!window.__qaSimAsphaltError',timeout=300000);assert not page.evaluate('window.__qaSimAsphaltError'),page.evaluate('window.__qaSimAsphaltError');r=page.evaluate('window.__qaSimAsphaltResult');assert len(r['frames'])==a.motion and abs(r['static']['station']-a.station)<.001 and r['static']['speed']==0,r['static']
    for i,f in enumerate([r['static'],*r['frames']]):
     png=f.pop('png');(a.out/(mode+('-static.png' if i==0 else f'-motion-{i-1}.png'))).write_bytes(base64.b64decode(png.split(',',1)[1]));m=f['material'];w=f['weather'];assert not f['contextLost'] and f['composer'] and m['actual'] and m['shaderCompiled'] and m['ripple'] and m['registered'] and m['wetMapPatched'] and m['count']==1 and m['fineFilmRipples']==candidate and abs(m['rainRippleGain']-(.20 if candidate else .50))<1e-8,f;assert abs(m['roughness']-w['rough'])<1e-8 and abs(m['tint']-w['tint'])<1e-8 and m['normalScale']==[1.2,1.2] and all(h['error'] is not None and h['error']<.1 and not h['buried'] for h in f['roadRays']),f
     damp=.35*max(0,min(1,(.88-w['rough'])/.25));assert abs(m['moisture']-max(w['rain'],w['snow'],damp))<1e-8 and abs(m['shaderRain']-w['rain'])<1e-8,f
     if mode=='golden':assert w['rain']==w['snow']==0 and not w['rainVisible'] and not w['snowVisible'],f
     if mode=='rain':assert w['rain']==1 and w['rainVisible'] and not w['snowVisible'] and m['rainRipple']>0,f
     if mode=='lightRain':assert abs(w['rain']-.52)<1e-8 and w['rainVisible'] and not w['snowVisible'] and 0<m['rainRipple']<.52,f
     if mode in ('snow','heavySnow'):assert w['snow']>0 and w['snowVisible'] and w['rain']==0 and not w['rainVisible'],f
    assert all(f['speed']>0 for f in r['frames']) and all(r['frames'][i+1]['station']>r['frames'][i]['station'] for i in range(len(r['frames'])-1)),r['frames'];res[mode]=r;(a.out/'report.json').write_text(json.dumps({'route':a.route,'candidate':candidate,'results':res,'errors':err},indent=2),encoding='utf-8');print(json.dumps({'route':a.route,'candidate':candidate,'weather':mode,'static':r['static'],'motionStations':[f['station']for f in r['frames']]}),flush=True);assert not err,err
   ctx.close();browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
