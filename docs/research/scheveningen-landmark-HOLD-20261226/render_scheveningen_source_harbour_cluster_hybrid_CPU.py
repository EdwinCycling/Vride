import json,pathlib,hashlib,numpy as np,rasterio,math,collections
from shapely.geometry import shape,box,Polygon,Point
from shapely.ops import transform,unary_union
from shapely import contains_xy
from shapely.prepared import prep
from pyproj import Transformer
from PIL import Image,ImageDraw
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';st=json.load(open(src/'coast-corridor-download-status.json'));tile='77000_456000';p=src/st[tile]['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==st[tile]['sourceSHA256']; dtm=rasterio.open(p);f=r/'scheveningen-source-harbour-cluster-geometry-HOLD.json';cluster=json.load(open(f));meta=json.load(open(r/'scheveningen-source-harbour-cluster-HOLD.json'));assert all(x['activeBGTIoU']>.95 and x['sourceSupportP95M']<.22 for x in meta['models']);bbox=box(77755,456635,77945,456855);rd=Transformer.from_crs(4326,28992,always_xy=True).transform;B=src/'coast-full-bgt-v13-raw';C=collections.defaultdict(list);bgtHashes={}
for p in B.glob(f'{tile}-wegdeel-*.json'):
 bgtHashes[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
 for q in json.load(open(p))['features']:
  a=q['properties'];
  if not q['geometry']or a.get('eind_registratie')or a.get('termination_date')or a.get('status')not in ('bestaand',None):continue
  kind=a.get('functie');surf=a.get('fysiek_voorkomen');g=shape(q['geometry']);g=transform(rd,g)if g.bounds[2]<180 else g;g=g.intersection(bbox)
  if not g.is_empty:C[(kind,surf)].append(g)
C={k:unary_union(v)for k,v in C.items()};cycle=unary_union([v for k,v in C.items()if k[0]=='fietspad']);roads=unary_union([v for k,v in C.items()if k[0]in ('rijbaan lokale weg','rijbaan regionale weg','OV-baan')]);foot=unary_union([v for k,v in C.items()if k[0]in ('voetpad','parkeervlak')]);
# Exact original raw pixel centers; 1m display mesh uses every second .5m source sample.
X=np.arange(77755.25,77945,1.);Y=np.arange(456635.25,456855,1.);xx,yy=np.meshgrid(X,Y);ix=np.rint((X-(dtm.transform.c+.25))/.5).astype(int);iy=np.rint(((dtm.transform.f-.25)-Y)/.5).astype(int);h=dtm.read(1)[iy[:,None],ix[None,:]].astype(float);h[h<-9998]=np.nan;h-=.228;mesh=np.stack([xx,yy,h],axis=-1).reshape(-1,3);v=np.arange(h.size).reshape(h.shape);A=np.stack([v[:-1,:-1],v[:-1,1:],v[1:,:-1]],-1).reshape(-1,3);D=np.stack([v[1:,1:],v[1:,:-1],v[:-1,1:]],-1).reshape(-1,3);T=np.concatenate([A,D]);T=T[np.isfinite(mesh[T]).all(axis=(1,2))];P=mesh[T];cen=P.mean(axis=1);normal=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);normal/=np.linalg.norm(normal,axis=1)[:,None];sun=np.array([-.45,-.5,.75]);sun/=np.linalg.norm(sun);sh=np.clip(normal@sun,.1,1);cols=np.tile([139,144,107],(len(P),1));cols[contains_xy(foot,cen[:,0],cen[:,1])]=[155,150,143];cols[contains_xy(roads,cen[:,0],cen[:,1])]=[100,100,100];cols=np.uint8(np.clip(cols*(.55+.45*sh[:,None]),0,255));roadNear=contains_xy(cycle.buffer(1.5),cen[:,0],cen[:,1]);paint={};area=0
for k in np.flatnonzero(roadNear):
 p=P[k];g=cycle.intersection(Polygon(p[:,:2]));ns=np.cross(p[1]-p[0],p[2]-p[0]);
 if g.is_empty:continue
 for poly in ([g]if g.geom_type=='Polygon'else [x for x in getattr(g,'geoms',[])if x.geom_type=='Polygon']):
  if poly.area<1e-10:continue
  xy=np.array(poly.exterior.coords);z3=p[0,2]-((xy[:,0]-p[0,0])*ns[0]+(xy[:,1]-p[0,1])*ns[1])/ns[2];paint.setdefault(k,[]).append(np.column_stack([xy,z3]));area+=poly.area
# Existing independent exact PDOK modeled TIN clipped into raw NoData only; no fabricated terrain.
Z=np.load(r/'scheveningen-harbour-cluster-modeled-source-coverage-HOLD.npz');TP=Z['triangles'];TC=Z['materials'];tc=np.array([{'paving':[155,150,143],'asphalt':[100,100,100],'soil':[147,126,97],'green':[107,131,84]}.get(str(k),[139,144,107])for k in TC]);tn=np.cross(TP[:,1]-TP[:,0],TP[:,2]-TP[:,0]);tn/=np.maximum(np.linalg.norm(tn,axis=1)[:,None],1e-9);tc=np.uint8(np.clip(tc*(.55+.45*np.clip(abs(tn@sun),.1,1)[:,None]),0,255));
# True original LoD2.2 triangles and semantic material colors. No added shapes/facade/roof topology/support. Same local NAP→EGM2008 shift for terrain, model, crown.
M=[];Mat=[]
for m in cluster['models']:
 p=np.array(m['triangles']);p[:,:,1]-=.228;p=p[:,:,[0,2,1]];M.extend(p);Mat.extend(m['semantics'])
M=np.array(M);Mat=np.array(Mat);nn=np.cross(M[:,1]-M[:,0],M[:,2]-M[:,0]);nn/=np.maximum(np.linalg.norm(nn,axis=1)[:,None],1e-9);ms=np.clip(abs(nn@sun),.2,1);mc=np.array([[164,158,142],[201,181,160],[116,102,98]])[np.minimum(Mat,2)];mc=np.uint8(np.clip(mc*(.62+.38*ms[:,None]),0,255));W,H=1200,675;focal=W*.72;cams=json.load(open(r/'scheveningen-harbour-cluster-camera-ground-HOLD.json'));reports=[]
for direction,target in [('northbound',16844.9),('southbound',24806.6)]:
 q=np.load(r/(direction+'-runtime-source-audit.npz'));c=min([x for x in cams if x['direction']==direction],key=lambda x:abs(x['station']-target));assert abs(c['sourceMinusDTM'])<.1 and c['sourceBgtCycleway'];i=int(np.argmin(abs(q['station']-c['station'])));j=min(i+3,len(q['station'])-1);cam=np.r_[q['sourceXY'][i],q['sourceHeight'][i]-.228+1.65];look=np.r_[q['sourceXY'][j],q['sourceHeight'][j]-.228+1.65];forward=look-cam;forward/=np.linalg.norm(forward);right=np.cross(forward,[0,0,1]);right/=np.linalg.norm(right);up=np.cross(right,forward)
 def project(p):
  d=p-cam;depth=d@forward;pt=np.column_stack([W/2+(d@right)/depth*focal,H/2-(d@up)/depth*focal]);return pt,depth
 img=Image.new('RGB',(W,H),'#b6c8d3');draw=ImageDraw.Draw(img);groundDepth=(P-cam)@forward;modelDepth=(M-cam)@forward;tinDepth=(TP-cam)@forward;inds=[(float(groundDepth[k].mean()),0,int(k))for k in np.flatnonzero((groundDepth>.2).all(axis=1))]+[(float(modelDepth[k].mean()),1,int(k))for k in np.flatnonzero((modelDepth>.2).all(axis=1))]+[(float(tinDepth[k].mean()),2,int(k))for k in np.flatnonzero((tinDepth>.2).all(axis=1))];inds.sort(reverse=True)
 for _,kind,k in inds:
  pp=P[k]if kind==0 else (M[k]if kind==1 else TP[k]);pt,dd=project(pp)
  if np.max(pt[:,0])<0 or np.min(pt[:,0])>W or np.max(pt[:,1])<0 or np.min(pt[:,1])>H:continue
  draw.polygon([tuple(t)for t in pt],fill=tuple(int(x)for x in(cols[k]if kind==0 else (mc[k]if kind==1 else tc[k]))))
  if kind==0 and k in paint:
   for poly in paint[k]:
    p,d=project(poly)
    if np.min(d)>.2:draw.polygon([tuple(t)for t in p],fill=(144,107,88))
 draw.rectangle((12,12,755,70),fill='#16212a');draw.text((24,23),'HOLD | SCHEVENINGEN HARBOUR AREA | 8 existing measured PDOK LoD2.2 masses',fill='white');draw.text((24,43),'Actual source cycleway + raw/modeled ground, natural direction; no fabricated fill',fill='#bbdbe5');draw.text((24,57),'Non-riding CPU placement QA | incomplete surrounding context',fill='#bbdbe5');name='scheveningen-harbour-cluster-CPU-hybrid-'+('F'if direction=='northbound'else'R')+'-HOLD.png';img.save(r/name);reports.append(dict(direction=direction,station=c['station'],sourceStation=c['sourceStation'],cameraRDEGM2008=cam.tolist(),lookRDEGM2008=look.tolist(),actualSourceRoadCrownVsDTM=c['sourceMinusDTM'],naturalBearing=c['bearing'],screenshot=name));print(name,flush=True)
report=dict(status='HOLD non-riding exact harbour-area massing visual geometry',sourceAHN6SHA256=st[tile]['sourceSHA256'],meshSpacingM=1,finiteTerrainTriangles=len(P),terrainNoDataNodes=int(np.isnan(h).sum()),actualMappedCyclewayPaintedAreaM2=area,sourceCyclewayMappedAreaM2=cycle.area,sourceModels=len(cluster['models']),sourceModelTriangles=len(M),independentSourceTINTriangles=len(TP),remainingUnknownAreaM2=17884.929598683968,sourceModelP95SupportRangeM=[min(x['sourceSupportP95M']for x in meta['models']),max(x['sourceSupportP95M']for x in meta['models'])],camera=reports,noGPU=True,sourceBgtSHA256=bgtHashes,limitations='Exact source model masses only, no facade or name guessing; nearby unscreened buildings omitted; CPU painter raster proof (not production browser), NoData unfilled and no real trainer/collision/route release')
(r/'scheveningen-harbour-cluster-CPU-hybrid-report-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items()if k!='sourceBgtSHA256'},indent=2))
