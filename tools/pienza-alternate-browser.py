"""Offline actual route-picker and moving normal F/R junction smoke for Pienza v2.
The served HTML alone is instrumented; no account or physical trainer writes.
"""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading,math,subprocess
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
window.__qaPienzaRows=async()=>{const all=await getLibraryRoutes();return all.filter(r=>r.id.startsWith('scenic-border-pienza-alternate')).map(r=>({id:r.id,name:r.name,distance:r.distanceMeters,ascent:r.ascentMeters,type:r.type}));};
window.__qaPienzaItinerary=()=>{const t=selectedWorldItinerary();if(!WORLD_ROUTE||SIM_ROUTE||!t)throw Error('wrong route');let s=0;const joints=[];for(let i=0;i<t.legs.length;i++){const leg=t.legs[i],edge=worldRouteRuntimeGraph.segments.find(e=>e.id===leg.edgeId);s+=edge.lengthMeters;const next=t.legs[(i+1)%t.legs.length];if(leg.toNodeId==='pienza-finish')joints.push({station:s,before:leg.edgeId,after:next.edgeId});}return {id:t.id,length:t.distanceMeters,ascent:t.ascentMeters,joints,legs:t.legs.map(l=>({id:l.edgeId,reverse:l.reverse}))};};
window.__qaPienzaStart=(joint,weather)=>{applyWeatherMode(weather,true,false);landing.classList.add('hidden');if(!window.icsaActivity)startActivityNow('offline-pienza-qa');if(!window.icsaActivity)throw Error('test trainer not started');window.icsaActivity.paused=true;const start=joint-3;const distance=start-worldRouteRuntime.getState().progressMeters;if(distance<0)throw Error('only increasing test stations');worldRouteRuntime.advance(distance,{cadenceRpm:80,elapsedMs:1000});st.s=worldRouteRuntime.getState().progressMeters;st.dist=st.s;const p=worldRouteRuntime.sampleAt(st.s);updateWorldRoadStreaming(p.x,p.z,true);updateWorldTerrainDetail(p.x,p.z);st.v=0;window.__qaPienzaResult=null;window.__qaPienzaError=null;window.__qaPienzaMove={joint,warm:4,frames:[],proof:[]};};
'''
CAPTURE=r'''
if(testTrainerEnabled&&window.__qaPienzaMove){try{const q=window.__qaPienzaMove;if(q.warm>0){if(--q.warm===0)window.icsaActivity.paused=false;}else{const s=st.s;if(!q.proof.length||s-q.proof.at(-1).station>.12){const c=sampleRoadContact(s,0,{}),a=sampleRoadContact(s-4,0,{}),b=sampleRoadContact(s+4,0,{});if(!c||!a||!b)throw Error('missing physical contact');const u=[c.x-a.x,c.z-a.z],v=[b.x-c.x,b.z-c.z],angle=Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]))*180/Math.PI;const meshes=[];scene.traverse(o=>{if(o.isMesh&&o.visible&&(o.name==='World road batch'||o.name==='World road junction'))meshes.push(o);});const ray=new THREE.Raycaster(),hits=[];for(const lane of [-1.25,0,1.25]){const p=sampleRoadContact(s,lane,{});if(!p){hits.push(null);continue;}ray.set(new V3(p.x,p.y+5,p.z),new V3(0,-1,0));ray.near=0;ray.far=10;const h=ray.intersectObjects(meshes,false)[0]?.point?.y;hits.push(Number.isFinite(h)?Math.abs(h-p.y):null);}const actualMaterials=[...new Set(meshes.map(m=>m.material).filter(m=>m?.roughnessMap))];if(!q.junctionAppearance){const ids=['pienza-route','pienza-close','border-pienza-entry-south','border-pienza-return-south'];const hub=worldRouteGraph.nodes.find(n=>n.id==='pienza-finish');const reports={};for(const id of ids){const counts={common:0,transition:0,original:0,minCommon:1,maxCommon:0,materialAttributes:0};for(const m of meshes){if(m.userData.qaSegmentId!==id)continue;{const p=m.geometry?.attributes?.position,d=m.geometry?.attributes?.aRoadDressing;if(!p||!d)continue;counts.materialAttributes++;for(let j=0;j<p.count;j++){const r=Math.hypot(p.getX(j)-hub.x,p.getZ(j)-hub.y),v=d.getZ(j);if(r>=6&&r<=12){counts.common++;counts.minCommon=Math.min(counts.minCommon,v);counts.maxCommon=Math.max(counts.maxCommon,v);}else if(r>12&&r<=35)counts.transition++;else if(r>35&&r<60)counts.original++;}}}reports[id]=counts;}q.junctionAppearance={center:[hub.x,hub.y],reports};}const worldWeather=typeof worldWeatherAsphaltMaterials!=='undefined'?{count:worldWeatherAsphaltMaterials.size,uniform:worldAsphaltMoisture.value,rainUniform:typeof worldAsphaltRain!=='undefined'?worldAsphaltRain.value:null}:null;q.proof.push({weather:{rain:visualWx.rain,snow:visualWx.snow??0,rough:visualWx.rough,tint:visualWx.tint,precipitation:weatherPrecipitation,worldWeather,actualMaterials:actualMaterials.map(m=>({roughness:m.roughness,tint:m.color.r,key:m.customProgramCacheKey?.().includes('world-asphalt-moisture-v')??false}))},station:s,segment:worldRouteRuntime.getState().segmentId,angle,hits,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),speed:st.v,composer:!!activeGraphicsProfile.composerEnabled,contextLost:renderer.getContext().isContextLost()});q.frames.push(renderer.domElement.toDataURL('image/png'));}if(s>=q.joint+3){window.icsaActivity.paused=true;window.__qaPienzaResult={proof:q.proof,frames:q.frames,joint:q.joint,junctionAppearance:q.junctionAppearance};window.__qaPienzaMove=null;}}}catch(error){window.__qaPienzaError=String(error?.stack??error);window.__qaPienzaMove=null;}}
'''
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--detail',type=int,default=35);p.add_argument('--route',action='append');p.add_argument('--weather',choices=['golden','rain'],default='golden');p.add_argument('--skip-picker',action='store_true');p.add_argument('--junction',type=int,action='append');p.add_argument('--baseline-commit');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 html=subprocess.check_output(['git','show',a.baseline_commit+':ride.html'],cwd=ROOT).decode('utf-8') if a.baseline_commit else (ROOT/'ride.html').read_text(encoding='utf-8');needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert html.count(needle)==1;html=html.replace(needle,needle+CAPTURE,1);html=html.replace("mesh.name='World road batch';","mesh.name='World road batch';mesh.userData.qaSegmentId=segment.id;");m=re.search(r'<script type="module">([\s\S]*?)</script>',html);assert m;html=html[:m.end(1)]+PROBE+html[m.end(1):]
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if a.baseline_commit and path=='/assets/world-road-materials.js':return route.fulfill(status=200,content_type='text/javascript',body=subprocess.check_output(['git','show',a.baseline_commit+':assets/world-road-materials.js'],cwd=ROOT).decode('utf-8'))
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline Pienza QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   rid='scenic-border-pienza-alternate-v2';ids=[rid,rid+'-return']
   if not a.skip_picker:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None)
    page.goto(f'{base}/ride.html?testTrainer=1&open=routes',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('typeof window.__qaPienzaRows==="function" && document.querySelector("#routeLibraryDialog")?.open',timeout=300000);rows=page.evaluate('window.__qaPienzaRows()');assert sorted(r['id'] for r in rows)==ids,rows
    page.locator('#routeLibraryDialog input[name="q"]').fill('Pienza');picker=[]
    for id in ids:
     card=page.locator(f'#routeLibraryDialog .rl-card[data-rl-route="{id}"]').first;card.wait_for(timeout=30000);text=card.inner_text();card.click();detail=page.locator('#routeLibraryDialog .rl-detail');detail.wait_for();metrics=detail.locator('.rl-metrics').inner_text();picker.append({'id':id,'card':text,'metrics':metrics});page.screenshot(path=str(a.out/(id+'-picker.png')));page.locator('#routeLibraryDialog [data-rl-action="back"]').click()
    assert not err,err;(a.out/'picker.json').write_text(json.dumps({'rows':rows,'picker':picker},indent=2),encoding='utf-8');print(json.dumps({'picker':picker,'rows':rows}),flush=True);ctx.close()
   for route_id in a.route or ids:
    ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=world&route={route_id}&start=tuesday-border-start&direction=forward&testTrainer=1&testSpeedKmh=40&audit=physical-contact',wait_until='domcontentloaded',timeout=300000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=300000);it=page.evaluate('window.__qaPienzaItinerary()');assert it['id']==route_id and abs(it['length']-93068.6913)<.03 and len(it['joints'])==2,it
    results=[]
    for i,joint in enumerate(it['joints']):
     if a.junction is not None and i not in a.junction:continue
     page.evaluate('([s,w])=>window.__qaPienzaStart(s,w)',[joint['station'],a.weather]);page.wait_for_function('!!window.__qaPienzaResult||!!window.__qaPienzaError',timeout=180000);assert not page.evaluate('window.__qaPienzaError'),page.evaluate('window.__qaPienzaError');res=page.evaluate('window.__qaPienzaResult');pngs=res.pop('frames');proof=res['proof'];assert len(proof)>=2 and proof[0]['station']<joint['station']<proof[-1]['station'] and all(not f['contextLost'] and f['angle']<40 and f['speed']>0 and all(h is not None and h<.11 for h in f['hits']) for f in proof),res
     for n,png in enumerate(pngs):(a.out/(route_id+f'-junction{i}-frame{n}.png')).write_bytes(base64.b64decode(png.split(',',1)[1]))
     results.append(res)
    assert not err,err;report={'itinerary':it,'junctions':results,'errors':err};(a.out/(route_id+'.json')).write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps({'route':route_id,'report':report}),flush=True);ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
