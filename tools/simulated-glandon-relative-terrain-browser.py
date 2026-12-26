"""Offline actual standard-frame source-relative Glandon N terrain A/B.
Baseline/candidate are separate local contexts so original scenery is grounded on original terrain.
No external account/trainer/history writes. Production ride file unmodified.
"""
import argparse,base64,functools,http.server,json,pathlib,re,sys,threading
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
if(window.__glandonTerrainCapture&&--window.__glandonTerrainCapture.frames===0){
 window.__glandonTerrainCapture=null;const png=renderer.domElement.toDataURL(),ray=new THREE.Raycaster(),cast=(p,obj,far=20)=>{ray.set(new V3(...p),new V3(0,-1,0));ray.near=.0001;ray.far=far;return(Array.isArray(obj)?ray.intersectObjects(obj,true):ray.intersectObject(obj,true))[0]??null;};
 const roadAudit={count:0,missing:0,buried:0,error:0};for(let s=Math.max(0,st.s-20);s<=Math.min(LEN-1,st.s+20);s+=5)for(const lane of [-2.4,0,2.4]){roadAudit.count++;const q=sampleRoadContact(s,lane,{});if(!q){roadAudit.missing++;continue;}const h=cast([q.x,q.y+10,q.z],road),t=cast([q.x,q.y+10,q.z],terrain);if(!h)roadAudit.missing++;else roadAudit.error=Math.max(roadAudit.error,Math.abs(10-h.distance));if(t&&t.distance<9.9)roadAudit.buried++;}
 const fineAudit={interior:0,terrainMissing:0,fineMissing:0,coarseOverlap:0,seam:0,seamMissing:0,maxSamplerError:0,maxSeamError:0,floraCount:0,floraRayMissing:0,maxFloraRootError:0,maxFloraGroundError:0};
 if(simulatedGlandonRelief&&glandonTerrainMount){const plan=simulatedGlandonRelief,mesh=glandonTerrainMount.mesh,coarse=terrain.children.filter(m=>m!==mesh),cells=[...plan.cells.values()];
  for(let i=0;i<cells.length;i+=Math.max(1,Math.floor(cells.length/12))){const c=cells[i],step=plan.grid.step;
   for(const [u,v] of [[.28,.37],[.66,.61]]){const x=c.x+step*u,z=c.z+step*v,y=meshH(x,z),all=cast([x,y+10,z],terrain),fine=cast([x,y+10,z],mesh),old=cast([x,y+10,z],coarse);fineAudit.interior++;if(!all)fineAudit.terrainMissing++;else fineAudit.maxSamplerError=Math.max(fineAudit.maxSamplerError,Math.abs(all.point.y-y));if(!fine)fineAudit.fineMissing++;if(old)fineAudit.coarseOverlap++;}
   for(const [x,z,dx,dz] of [[c.x,c.z+step*.37,1,0],[c.x+step,c.z+step*.59,1,0],[c.x+step*.43,c.z,0,1],[c.x+step*.61,c.z+step,0,1]])for(const e of [-.05,0,.05]){const xx=x+dx*e,zz=z+dz*e,y=meshH(xx,zz),h=cast([xx,y+10,zz],terrain);fineAudit.seam++;if(!h)fineAudit.seamMissing++;else fineAudit.maxSeamError=Math.max(fineAudit.maxSeamError,Math.abs(h.point.y-y));}
  }
  const landscape=scene.getObjectByName('Virtual roadside landscape'),m=new THREE.Matrix4(),v=new V3();landscape?.traverse(obj=>{if(!obj.isInstancedMesh)return;for(let i=0;i<obj.count;i++){obj.getMatrixAt(i,m);v.setFromMatrixPosition(m).applyMatrix4(obj.matrixWorld);const y=plan.heightAt(v.x,v.z);if(y===null)continue;fineAudit.floraCount++;fineAudit.maxFloraRootError=Math.max(fineAudit.maxFloraRootError,Math.abs(v.y+.10-y));if(fineAudit.floraCount<=100){const p=cast([v.x,y+10,v.z],mesh);if(!p)fineAudit.floraRayMissing++;else fineAudit.maxFloraGroundError=Math.max(fineAudit.maxFloraGroundError,Math.abs(p.point.y-y));}}});
 }
 window.__glandonTerrainResult={station:st.s,camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),length:LEN,ascent:real.simulation.ascentMeters,grade:liveGradeAt(st.s/LEN),stats:simulatedGlandonRelief?.stats??null,roadAudit,fineAudit,png};
}
'''
SEEK='''\nwindow.__glandonTerrainSeek=s=>{st.s=s;st.v=0;window.__glandonTerrainResult=null;window.__glandonTerrainCapture={frames:4};};'''
STATIONS={'sim-glandon-north-forward':15994.840580968777,'sim-glandon-north-reverse':2914.749005224596}
def make_html(baseline):
 html=(ROOT/'ride.html').read_text(encoding='utf-8')
 # Integrated runtime: candidate is the ordinary production environment. Only
 # the isolated baseline disables its one scoped module, never alters terrain code.
 mounted='let simulatedGlandonRelief=null;' in html
 if mounted:
  guard="const glandonTerrainModule=SIM_ROUTE&&real.terrainOriginEPSG2154?await import('./assets/simulated-glandon-relative-terrain.mjs?v=1'):null;";assert html.count(guard)==1
  if baseline:html=html.replace(guard,'const glandonTerrainModule=null;',1)
 else:
  html=(ROOT/'ride.html').read_text(encoding='utf-8');needle='let sellaFineTerrainAt=';assert needle in html;html=html.replace(needle,'let simulatedGlandonRelief=null;\n'+needle,1);needle='function meshH(x,z){';assert needle in html;html=html.replace(needle,needle+'\n if(simulatedGlandonRelief){const y=simulatedGlandonRelief.heightAt(x,z);if(y!==null)return y;}',1)
  i=html.index('const duneReliefModule=duneCover?');html=html[:i]+("const glandonTerrainModule=null;\n" if baseline else "const glandonTerrainModule=SIM_ROUTE&&real.terrainOriginEPSG2154?await import('./assets/simulated-glandon-relative-terrain.mjs?v=1'):null;\nif(glandonTerrainModule)simulatedGlandonRelief=glandonTerrainModule.planSimulatedGlandonRelativeTerrain({origin:real.terrainOriginEPSG2154,points:P,ground:baseMeshH,grid:harbourWaterGrid,cut:simulatedCutIndex,detail:settings.graphicsDetail});\n")+html[i:];needle='if(simulatedDuneRelief?.contains(x,z)||';assert needle in html;html=html.replace(needle,'if(simulatedGlandonRelief?.contains(x,z)||simulatedDuneRelief?.contains(x,z)||',1);needle='if(simulatedDuneRelief)duneReliefModule.mountSimulatedDuneRelief';assert needle in html;i=html.index(needle);html=html[:i]+"const glandonTerrainMount=simulatedGlandonRelief?glandonTerrainModule.mountSimulatedGlandonRelativeTerrain(THREE,terrain,terrainMat,tGeo,simulatedGlandonRelief):null;\n"+html[i:]
 needle='rideRenderGuard.render(activeGraphicsProfile.composerEnabled,composer,frameNow);';assert needle in html;html=html.replace(needle,needle+'\n'+PROBE,1);m=re.search(r'<script type="module">([\s\S]*?)</script>',html);return html[:m.end(1)]+SEEK+html[m.end(1):]
def main():
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--route',action='append');p.add_argument('--detail',type=int,default=75);p.add_argument('--mode',choices=['both','baseline','candidate'],default='both');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 server=Server(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';html=''
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   def offline(route):
    url=route.request.url
    if not url.startswith(base+'/'):return route.abort()
    path=urlparse(url).path
    if path=='/ride.html':return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    if path in ('/account-bootstrap.js','/account-ui.js','/firebase/companion-desktop.js'):return route.fulfill(status=200,content_type='text/javascript',body='// Offline source terrain QA.')
    if path.startswith('/api/'):return route.abort()
    return route.continue_()
   for rid in a.route or list(STATIONS):
    for mode in ['baseline','candidate'] if a.mode=='both' else [a.mode]:
     html=make_html(mode=='baseline');ctx=browser.new_context(viewport={'width':1360,'height':900},service_workers='block');ctx.route('**/*',offline);ctx.add_init_script('localStorage.setItem("vride-settings-v1",JSON.stringify({graphicsDetail:'+str(a.detail)+'}));');page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('console',lambda msg:err.append(msg.text) if msg.type=='error' and ('Shader Error' in msg.text or 'WebGLProgram' in msg.text) else None);page.goto(f'{base}/ride.html?course=custom&simRoute={rid}&testTrainer=1',wait_until='domcontentloaded',timeout=180000);page.wait_for_function('!!window.__ICSA_BOOT?.firstFrameAt',timeout=180000)
     page.evaluate('s=>window.__glandonTerrainSeek(s)',STATIONS[rid]);page.wait_for_function('!!window.__glandonTerrainResult',timeout=90000);res=page.evaluate('window.__glandonTerrainResult');name=rid+'-'+mode;(a.out/(name+'.png')).write_bytes(base64.b64decode(res.pop('png').split(',',1)[1]));proof={'id':rid,'mode':mode,'proof':res,'errors':err};(a.out/(name+'.json')).write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps(proof),flush=True);assert not err,err
     road=res['roadAudit'];assert not road['missing'] and not road['buried'] and road['error']<.10,road
     if mode=='candidate':
      s=res['stats'];q=res['fineAudit'];assert s and s['cells']>0 and s['minRoadM']>=40 and q['interior']>0 and q['seam']>0;q0=q['terrainMissing']+q['fineMissing']+q['coarseOverlap']+q['seamMissing']+q['floraRayMissing'];assert q0==0 and q['maxSamplerError']<.006 and q['maxSeamError']<.006 and q['maxFloraRootError']<.004 and q['maxFloraGroundError']<.006,q
     ctx.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
