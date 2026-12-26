import json,pathlib,numpy as np,rasterio
from shapely.geometry import shape,LineString
from shapely.ops import transform,unary_union
from shapely import contains_xy
from pyproj import Transformer
from collections import defaultdict
from rasterio.merge import merge
from contextlib import ExitStack
import math
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';raw=src/'coast-full-bgt-v13-raw';status=json.load(open(src/'coast-context-AHN6-DSM-v13-status.json'));rd=Transformer.from_crs(4326,28992,always_xy=True).transform
rows=json.load(open(r/'northbound-coast-native-1m-top2-pavement-rows-HOLD.json'));out=[]
for lo,hi,tile in [(2704,3509,'69000_447000'),(30596,31012,'84000_464000')]:
 A=np.array([v['xy']for v in rows if lo<=v['s']<=hi]);roi=LineString(A).buffer(40,cap_style=2);data=[];classes=defaultdict(float);by=defaultdict(list)
 minx,miny,maxx,maxy=roi.bounds;bounds=tuple([math.floor(v*2)/2-2 for v in [minx,miny]]+[math.ceil(v*2)/2+2 for v in [maxx,maxy]]);tiles=[f'{i}_{j}'for i in range(math.floor(bounds[0]/1000)*1000,math.ceil(bounds[2]/1000)*1000,1000)for j in range(math.floor(bounds[1]/1000)*1000,math.ceil(bounds[3]/1000)*1000,1000)]
 for cat in ['begroeidterreindeel','onbegroeidterreindeel','waterdeel','pand','wegdeel']:
  ids=set()
  for f in (q for tk in tiles for p in raw.glob(f'{tk}-{cat}-*.json')for q in json.load(open(p))['features']):
   q=f['properties']
   if not f['geometry']or q.get('eind_registratie')or q.get('termination_date')or q.get('status')!='bestaand':continue
   uid=q.get('lokaal_id')
   if uid in ids:continue
   ids.add(uid);g=transform(rd,shape(f['geometry'])).intersection(roi)
   if g.area<.01:continue
   label=cat+':'+str(q.get('fysiek_voorkomen')or q.get('functie')or q.get('type')or 'onbekend');classes[label]+=g.area;by[label].append(g)
   data.append({'label':label,'areaM2':g.area,'sourceID':q.get('lokaal_id'),'geometry':g.__geo_interface__})
 with ExitStack() as stack:
  dtmfiles=[src/'coast-corridor-native-cache'/f'AHN6_2026_M_{tk}.TIF'for tk in tiles]
  dtm=[stack.enter_context(rasterio.open(f))for f in dtmfiles if f.exists()]
  dsm=[stack.enter_context(rasterio.open(src/status[tk]['file']))for tk in tiles if tk in status and status[tk].get('state')=='verified'and (src/status[tk]['file']).exists()]
  assert dtm and dsm
  for ds in dtm+dsm:assert abs(ds.transform.a-.5)<1e-8 and abs(ds.transform.e+.5)<1e-8
  H,tf=merge(dtm,bounds=bounds,res=(.5,.5),nodata=np.nan,dtype='float32',method='first',target_aligned_pixels=False)
  S,tf2=merge(dsm,bounds=bounds,res=(.5,.5),nodata=np.nan,dtype='float32',method='first',target_aligned_pixels=False);assert tf==tf2 and H.shape==S.shape
  h=H[0];top=S[0]
  X=tf.c+tf.a*(np.arange(h.shape[1])+.5);Y=tf.f+tf.e*(np.arange(h.shape[0])+.5);xx,yy=np.meshgrid(X,Y);M=contains_xy(roi,xx,yy);N=top-h
  print('actual mosaic',tiles,tf,h.shape,flush=True)
  print(tile,'classes',dict(classes),flush=True);stats={}
  for k,gl in by.items():
   g=unary_union(gl);mask=M&contains_xy(g,xx,yy);m=int(mask.sum());finite=mask&np.isfinite(h)&np.isfinite(top);wd=mask&np.isfinite(top)
   stats[k]={'cells':m,'dtmDsmFinite':int(finite.sum()),'dsmFinite':int(wd.sum()),'dsmHeightP05MedianP95':np.percentile(top[wd],[5,50,95]).tolist()if wd.any()else None,'aboveGroundP05MedianP95':np.percentile(N[finite],[5,50,95]).tolist()if finite.any()else None}
  print(json.dumps(stats,indent=2),flush=True)
  np.savez_compressed(r/f'coast-routewide-context-{lo}-HOLD.npz',X=X,Y=Y,DTM=h,DSM=top,roiMask=M)
  (r/f'coast-routewide-context-{lo}-BGT-HOLD.json').write_text(json.dumps({'features':data,'classes':classes,'stats':stats},indent=2))
  out.append({'sourceRange':[lo,hi],'tile':tile,'sourceMosaicTiles':tiles,'gridBounds':list(bounds),'classesM2':dict(classes),'stats':stats,'roiAreaM2':roi.area,'rawCells':int(M.sum()),'dtmFinite':int((M&np.isfinite(h)).sum()),'dsmFinite':int((M&np.isfinite(top)).sum())})
(r/'coast-routewide-context-HOLD.json').write_text(json.dumps(out,indent=2))
