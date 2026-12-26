"""Bounded range-only official AHN5 crop reader. Review only; no source inpainting.
Run only after native actual F/R gate. Cumulative request/byte limits enforced.
"""
import json,pathlib,threading,time,http.server,re,requests,numpy as np,rasterio
from rasterio.windows import from_bounds
from urllib.parse import urlparse
from shapely import contains_xy
from shapely.geometry import shape
from shapely.ops import unary_union
r=pathlib.Path('.').resolve()
sources=[(2704,'https://basisdata.nl/hwh-ahn/AHN5/02a_DTM_50cm/2023_M_37AN2.TIF'),(30596,'https://basisdata.nl/hwh-ahn/AHN5/02a_DTM_50cm/2023_M_30EZ1.TIF')]
MAXREQ=48;MAXBYTES=14_000_000;MAX_SINGLE=4_000_000
class LimitedSource:
 def __init__(self,url):
  self.url=url;self.s=requests.Session();self.requests=[];self.read=0;self.stopped=None;self.lock=threading.Lock()
  a=self.s.head(url,allow_redirects=True,timeout=(8,15));a.raise_for_status()
  self.final=a.url;self.length=int(a.headers['Content-Length'])
  assert a.headers.get('Accept-Ranges')=='bytes';assert a.headers.get('Content-Type','').startswith('image/tiff')
 def fetch(self,a,b):
  with self.lock:
   if self.stopped:raise RuntimeError(self.stopped)
   n=b-a+1
   if len(self.requests)>=MAXREQ or n>MAX_SINGLE or self.read+n>MAXBYTES:
    self.stopped='bounded range budget reached';raise RuntimeError(self.stopped)
   time.sleep(.35)
   rep=self.s.get(self.final,headers={'Range':f'bytes={a}-{b}'},stream=True,timeout=(8,18))
   self.requests.append({'a':a,'b':b,'status':rep.status_code})
   if rep.status_code==429:
    self.stopped='provider rate limit';rep.close();raise RuntimeError(self.stopped)
   if rep.status_code!=206 or rep.headers.get('Content-Range')!=f'bytes {a}-{b}/{self.length}':
    self.stopped='provider did not return exact range';rep.close();raise RuntimeError(self.stopped)
   data=rep.raw.read(n+1);rep.close()
   if len(data)!=n:self.stopped='range read length mismatch';raise RuntimeError(self.stopped)
   self.read+=len(data);return data
 def handler(self):
  p=self
  class Handler(http.server.BaseHTTPRequestHandler):
   def log_message(self,*a):pass
   def do_HEAD(self):
    if urlparse(self.path).path!='/source.tif':self.send_error(404);return
    self.send_response(200);self.send_header('Content-Length',str(p.length));self.send_header('Accept-Ranges','bytes');self.send_header('Content-Type','image/tiff');self.end_headers()
   def do_GET(self):
    if urlparse(self.path).path!='/source.tif':self.send_error(404);return
    m=re.fullmatch(r'bytes=(\d+)-(\d+)',self.headers.get('Range',''))
    if not m:self.send_error(416);return
    a,b=map(int,m.groups());b=min(b,p.length-1)
    if a<0 or b<a or a>=p.length:self.send_error(416);return
    try:data=p.fetch(a,b)
    except Exception as e:self.send_error(503,str(e));return
    self.send_response(206);self.send_header('Content-Length',str(len(data)));self.send_header('Content-Range',f'bytes {a}-{b}/{p.length}');self.send_header('Accept-Ranges','bytes');self.send_header('Content-Type','image/tiff');self.end_headers();self.wfile.write(data)
  return Handler
out=[]
for core,url in sources:
 q=np.load(r/f'coast-routewide-context-{core}-HOLD.npz');x=q['X'];y=q['Y'];live=q['DTM'];region=q['roiMask'];bounds=(x[0]-.25,y[-1]-.25,x[-1]+.25,y[0]+.25)
 rec={'core':core,'officialSource':url,'sourceYear':2023,'boundsRD':bounds,'sourceDateCompared':2026,'status':'HOLD'}
 provider=LimitedSource(url);server=http.server.ThreadingHTTPServer(('127.0.0.1',0),provider.handler());threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MULTIRANGE='SERIAL',GDAL_HTTP_MAX_RETRY='0',CPL_VSIL_CURL_USE_HEAD='YES',CPL_VSIL_CURL_CHUNK_SIZE='16384',VSI_CACHE='FALSE',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
   with rasterio.open(f'/vsicurl/http://127.0.0.1:{server.server_port}/source.tif') as ds:
    assert abs(ds.transform.a-.5)<1e-8 and abs(ds.transform.e+.5)<1e-8
    w=from_bounds(*bounds,transform=ds.transform).round_offsets().round_lengths();h=ds.read(1,window=w,masked=True).filled(np.nan);tf=ds.window_transform(w)
    assert h.shape==live.shape and abs(tf.c+.25-x[0])<1e-6 and abs(tf.f-.25-y[0])<1e-6
    rec['sourceCRS']=str(ds.crs)
  diff=h-live;both=region&np.isfinite(live)&np.isfinite(h);candidate=region&~np.isfinite(live)&np.isfinite(h)
  rec.update(overlapCells=int(both.sum()),overlapMedianP95AbsM=np.percentile(abs(diff[both]),[50,95]).tolist(),signedMedianM=float(np.median(diff[both])),missingCells=int((region&~np.isfinite(live)).sum()),olderFiniteAtMissing=int(candidate.sum()))
  # Exclude buildings/water and classify each missing cell only if direct
  # surrounding source overlap is locally stable. Do not equate older height
  # with 2026 ground or imply certified change-free interior.
  X,Y=np.meshgrid(x,y);B=json.load(open(r/f'coast-routewide-context-{core}-BGT-HOLD.json'));blocked=[shape(f['geometry'])for f in B['features']if f['label'].startswith(('pand:','waterdeel:'))]
  if blocked:candidate&=~contains_xy(unary_union(blocked),X,Y)
  stable=np.zeros_like(candidate)
  for j,i in zip(*np.where(candidate)):
   j0=max(0,j-6);j1=min(len(y),j+7);i0=max(0,i-6);i1=min(len(x),i+7);d=diff[j0:j1,i0:i1];m=both[j0:j1,i0:i1]
   if m.sum()>=35:
    vals=abs(d[m]);stable[j,i]=np.median(vals)<=.05 and np.percentile(vals,95)<=.15 and vals.max()<=.30
  rec.update(stableNearbyOlderCells=int(stable.sum()),stableNearbyOlderAreaM2=float(stable.sum()*.25),stableNearbyRule='3m local overlap >=35 direct cells, abs med<=.05m,p95<=.15m,max<=.30m; terrain-era consistency evidence only; no interior change certification')
  np.savez_compressed(r/f'coast-AHN5-alternate-crop-{core}-HOLD.npz',olderNAP=h,direct2026NAP=live,olderCandidate=stable,X=x,Y=y)
 except Exception as e:rec['error']=str(e)
 finally:server.shutdown();rec.update(providerRequests=provider.requests,rangeBytes=provider.read,providerStopped=provider.stopped)
 out.append(rec);print(json.dumps(rec,indent=2),flush=True)
(r/'coast-AHN5-alternate-source-comparison-HOLD.json').write_text(json.dumps(out,indent=2))
