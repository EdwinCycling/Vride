import json,pathlib,numpy as np,collections
from shapely.geometry import Polygon,shape
from shapely.ops import transform,unary_union
from shapely import constrained_delaunay_triangles
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';raw=src/'coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform;d=json.load(open(r/'coast-source-ribbon-north-segment32512-HOLD.json'));o=np.array(d['originRD']);rows=np.asarray(d['sections'][0]['rows']);W=rows[:,5:].reshape(-1,5,3).astype(np.float32).astype(float);P=W[:,:,[0,2]].copy();P[:,:,0]+=o[0];P[:,:,1]=o[1]-P[:,:,1];key='85000_466000';classes=collections.defaultdict(list)
for feature in ['wegdeel','begroeidterreindeel','onbegroeidterreindeel']:
 for f in (q for p0 in raw.glob(f'{key}-{feature}-*.json')for q in json.load(open(p0))['features']):
  pr=f['properties'];
  if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand' or pr.get('relatieve_hoogteligging')!=0:continue
  tag=f'{feature}|{pr.get("functie")}|{pr.get("fysiek_voorkomen")}';
  if tag in ['wegdeel|voetpad|half verhard','wegdeel|fietspad|gesloten verharding','begroeidterreindeel|None|duin']: classes[tag].append(transform(rd,shape(f['geometry'])))
classes={k:unary_union(v)for k,v in classes.items()};mesh=collections.defaultdict(list);area=collections.defaultdict(float);parentArea=0;worstUncovered=0;parentIndex=-1;simpleParents=0;maxParentHeightError=0;covered=0;parentIndex=-1;simpleParents=0
for n in range(len(P)-1):
 for band in [0,3]:
  for idx in [[(n,band),(n,band+1),(n+1,band)],[(n,band+1),(n+1,band+1),(n+1,band)]]:
   parentIndex+=1;xyz=np.array([W[a,b]for a,b in idx]); xy=np.array([P[a,b]for a,b in idx]);G=Polygon(xy);parentArea+=G.area;coeff=np.linalg.solve(np.c_[xy-xy[0],np.ones(3)],xyz[:,1]);subareas=0
   for tag,region in classes.items():
    p=G.intersection(region);polys=[p] if p.geom_type=='Polygon' else [v for v in getattr(p,'geoms',[])if v.geom_type=='Polygon'];
    for sub in polys:
     for tri in constrained_delaunay_triangles(sub).geoms:
      if tri.area<1e-12:continue
      t=np.array(tri.exterior.coords)[:3];h=np.c_[t-xy[0],np.ones(3)]@coeff;world=np.c_[t[:,0]-o[0],h,o[1]-t[:,1]]; normal=np.cross(world[1]-world[0],world[2]-world[0]); world=world if normal[1]>0 else world[[0,2,1]];mesh[tag].append([parentIndex,world.tolist()]); area[tag]+=tri.area;subareas+=tri.area
   worstUncovered=max(worstUncovered,abs(subareas-G.area));covered+=subareas
report=dict(status='HOLD_EXACT_SHOULDER_MATERIAL_PARTITION_NO_RUNTIME',sourceSection='F32512..33160',parentShoulderTriangleCount=(len(P)-1)*4,clippedTriangleCounts={k:len(v)for k,v in mesh.items()},sourceOwnerAreasM2=area,originalShoulderAreaM2=parentArea,clippedShoulderAreaM2=covered,areaResidualM2=covered-parentArea,worstParentTriangleAreaResidualM2=worstUncovered,geometryRule='each source-owned fragment triangulated inside exact existing source shoulder triangle; heights evaluated by same parent affine triangle; no new height, no shoulder expansion; no render until actual terrain cut/contact and seams tested');assert abs(covered-parentArea)<1e-5 and worstUncovered<1e-6;print(report);(r/'coast-dune648-shoulder-partition-report-f32-HOLD.json').write_text(json.dumps(report,indent=2));(r/'coast-dune648-shoulder-partition-mesh-f32-HOLD.json').write_text(json.dumps(dict(metadata=report,mesh=mesh),separators=(',',':')))

