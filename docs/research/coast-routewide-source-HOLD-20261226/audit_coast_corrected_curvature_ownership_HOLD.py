import json,pathlib,numpy as np,collections
from shapely.geometry import Polygon,shape,LineString
from shapely import points,line_locate_point,distance,constrained_delaunay_triangles
from shapely.ops import transform,unary_union
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';raw=src/'coast-full-bgt-v13-raw';ledger=json.load(open(r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225/source-ledger.json'));reverse=np.asarray([[a[0],a[1],a[2]]for a in ledger['southbound']['rows']]);R=LineString(reverse[:,1:]);station=np.r_[0,np.cumsum(np.linalg.norm(np.diff(reverse[:,1:],axis=0),axis=1))];rd=Transformer.from_crs(4326,28992,always_xy=True).transform; out=[]
for file in [r/'coast-source-ribbon-north-segment12936-13732-corrected-r2-HOLD.json']:
 d=json.load(open(file));o=np.array(d['originRD']);rows=np.asarray(d['sections'][0]['rows']);W=rows[:,5:].reshape(-1,5,3).astype(np.float32).astype(float);P=W[:,:,[0,2]].copy();P[:,:,0]+=o[0];P[:,:,1]=o[1]-P[:,:,1];center=P[:,2];p=points(center);proj=line_locate_point(R,p);rs=np.interp(proj,station,reverse[:,0]);err=distance(R,p);tile=tuple((center[0]//1000).astype(int)*1000);key=f'{tile[0]}_{tile[1]}';classes=collections.defaultdict(list)
 for f in (q for p0 in raw.glob(f'{key}-wegdeel-*.json')for q in json.load(open(p0))['features']):
  pr=f['properties'];tag=pr.get('fysiek_voorkomen');
  if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand' or pr.get('relatieve_hoogteligging')!=0 or pr.get('functie')!='fietspad'or tag not in ['open verharding','gesloten verharding']:continue
  classes[tag].append(transform(rd,shape(f['geometry'])))
 classes={k:unary_union(v)for k,v in classes.items()};mesh=collections.defaultdict(list);areas=collections.defaultdict(float);parentArea=0;worst=0;covered=0;idx=-1;transition=[];maxOverlap=0;maxGap=0
 for n in range(len(P)-1):
  active=set()
  for band in [1,2]:
   for tri in [[(n,band),(n,band+1),(n+1,band)],[(n,band+1),(n+1,band+1),(n+1,band)]]:
    idx+=1;xyz=np.array([W[a,b]for a,b in tri]);xy=np.array([P[a,b]for a,b in tri]);G=Polygon(xy);parentArea+=G.area;coeff=np.linalg.solve(np.c_[xy-xy[0],np.ones(3)],xyz[:,1]);subareas=0;piece=[]
    for tag,region in classes.items():
     q=G.intersection(region);polys=[q]if q.geom_type=='Polygon'else [v for v in getattr(q,'geoms',[])if v.geom_type=='Polygon'];
     for sub in polys:
      if sub.area>1e-8:active.add(tag);piece.append(sub)
      for t in constrained_delaunay_triangles(sub).geoms:
       if t.area<1e-12:continue
       xy2=np.array(t.exterior.coords)[:3];h=np.c_[xy2-xy[0],np.ones(3)]@coeff;world=np.c_[xy2[:,0]-o[0],h,o[1]-xy2[:,1]];normal=np.cross(world[1]-world[0],world[2]-world[0]);world=world if normal[1]>0 else world[[0,2,1]];mesh[tag].append([idx,world.tolist()]);areas[tag]+=t.area;subareas+=t.area
    union=unary_union(piece);maxOverlap=max(maxOverlap,sum(v.area for v in piece)-union.area);maxGap=max(maxGap,G.difference(union).area);worst=max(worst,abs(subareas-G.area));covered+=subareas
  if len(active)>1:transition.append(float(rows[n,0]))
 info=dict(file=file.name,status='HOLD_EXACT_MIXED_PAVING_SOURCE',F=[float(rows[0,0]),float(rows[-1,0])],R=[float(rs[0]),float(rs[-1])],sourceContinuousRdDistanceMaxM=float(err.max()),reverseMonotonic=bool(np.all(np.diff(rs)<0)),parentPavementTriangles=idx+1,ownershipTriangleCount={k:len(v)for k,v in mesh.items()},sourceOwnerAreasM2=areas,originalPavementAreaM2=parentArea,clippedPavementAreaM2=covered,areaResidualM2=covered-parentArea,worstParentTriangleResidualM2=worst,maxParentOverlapM2=maxOverlap,maxParentGapM2=maxGap,mixedPavementCrossSectionStations=transition);print(info,flush=True);assert abs(covered-parentArea)<1e-5 and worst<1e-6 and maxOverlap<1e-6 and maxGap<1e-6
 out.append(info);(r/f'{file.stem}-pavement-owner-local.json').write_text(json.dumps(dict(metadata=info,mesh=mesh),separators=(',',':')))
(r/'coast-corrected-curvature-r2-pavement-ownership-HOLD.json').write_text(json.dumps(out,indent=2))

