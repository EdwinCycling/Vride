import json,pathlib,hashlib,numpy as np,rasterio,collections
from shapely.geometry import Polygon,box,shape
from shapely.ops import unary_union
from shapely import polygons
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';st=json.load(open(src/'coast-corridor-download-status.json'));tile='77000_456000';p=src/st[tile]['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==st[tile]['sourceSHA256']; dtm=rasterio.open(p);X=np.arange(77755.25,77945,1.);Y=np.arange(456635.25,456855,1.);xx,yy=np.meshgrid(X,Y);ix=np.rint((X-(dtm.transform.c+.25))/.5).astype(int);iy=np.rint(((dtm.transform.f-.25)-Y)/.5).astype(int);h=dtm.read(1)[iy[:,None],ix[None,:]].astype(float);h[h<-9998]=np.nan;h-=.228;mesh=np.stack([xx,yy,h],axis=-1).reshape(-1,3);v=np.arange(h.size).reshape(h.shape);A=np.stack([v[:-1,:-1],v[:-1,1:],v[1:,:-1]],-1).reshape(-1,3);D=np.stack([v[1:,1:],v[1:,:-1],v[:-1,1:]],-1).reshape(-1,3);T=np.concatenate([A,D]);T=T[np.isfinite(mesh[T]).all(axis=(1,2))];P=mesh[T];raw=unary_union(polygons(P[:,:,:2]));roi=box(X.min(),Y.min(),X.max(),Y.max());missing=roi.difference(raw);print('raw area',raw.area,'missing',missing.area,flush=True)
U=r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225/urban-source-visual';m=json.load(open(U/'manifest.json'));x=next(x for x in m['regions']if x['region']=='havens');p=U/x['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==x['sha256'];b=np.frombuffer(p.read_bytes(),'<f4').reshape(-1,3,3).astype(float);b[:,:,0]+=m['sourceOriginRD'][0];b[:,:,2]=m['sourceOriginRD'][1]-b[:,:,2];b=b[:,:,[0,2,1]];b[:,:,2]-=.228;mat=np.concatenate([np.full(p['triangleCount'],p['kind'],dtype='<U12')for p in x['materials']]);sel=(b[:,:,0].max(axis=1)>X.min())&(b[:,:,0].min(axis=1)<X.max())&(b[:,:,1].max(axis=1)>Y.min())&(b[:,:,1].min(axis=1)<Y.max());B=b[sel];mat=mat[sel];print('source triangles within ROI',len(B),flush=True);from shapely.prepared import prep;pr=prep(missing);polys=[];data=[];kind=[];mx=0
for k,t in enumerate(B):
 poly=Polygon(t[:,:2]);
 if not poly.is_valid or poly.area<1e-8 or not pr.intersects(poly):continue
 inter=missing.intersection(poly);ns=np.cross(t[1]-t[0],t[2]-t[0]);
 if abs(ns[2])<1e-9:continue
 for q in ([inter]if inter.geom_type=='Polygon'else [g for g in getattr(inter,'geoms',[])if g.geom_type=='Polygon']):
  if q.area<1e-8:continue
  xy=np.array(q.exterior.coords);z=t[0,2]-((xy[:,0]-t[0,0])*ns[0]+(xy[:,1]-t[0,1])*ns[1])/ns[2];
  # preserve any holes by triangulating clipped polygon and keeping only fully covered triangles
  from shapely import constrained_delaunay_triangles
  tri=constrained_delaunay_triangles(q)
  for part in tri.geoms:
   if part.area<1e-8 or not q.covers(part):continue
   xy=np.array(part.exterior.coords[:3]);z=t[0,2]-((xy[:,0]-t[0,0])*ns[0]+(xy[:,1]-t[0,1])*ns[1])/ns[2];data.append(np.column_stack([xy,z]));kind.append(mat[k]);polys.append(part)
covered=unary_union(polys);overlap=covered.intersection(raw).area;remain=missing.difference(covered).area;report=dict(status='HOLD independent existing source CityJSON TIN clipped into raw raster no-data only',rawAreaM2=raw.area,rawNoDataAreaM2=missing.area,sourceModelledTINCoverageM2=covered.area,remainingUnknownAreaM2=remain,sourceRawOverlapM2=overlap,sourceModelTrianglesInROI=len(B),renderClippedTriangles=len(data),sourceModelSHA256=x['sha256'],sourceAuthoredGeometry=False,sourceNoDataFabricated=False,sourceTerrainRuntimeChanged=False);(r/'scheveningen-harbour-cluster-modeled-source-coverage-HOLD.json').write_text(json.dumps(report,indent=2));np.savez_compressed(r/'scheveningen-harbour-cluster-modeled-source-coverage-HOLD.npz',triangles=np.array(data),materials=np.array(kind));print(json.dumps(report,indent=2))
