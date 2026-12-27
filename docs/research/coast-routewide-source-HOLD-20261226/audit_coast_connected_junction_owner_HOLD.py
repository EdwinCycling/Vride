import pathlib,json,numpy as np,collections,hashlib
from shapely.geometry import Polygon,shape,Point,LineString,box
from shapely import constrained_delaunay_triangles
from shapely.ops import transform,unary_union
from audit_coast_connected_candidate_screen_HOLD import polygons,rd,raw,sample
from build_coast_connected_C2_ribbon_HOLD import datum
R=pathlib.Path('.')
file=R/'coast-source-ribbon-connected-2704-4106-c2-HOLD.json';d=json.load(open(file));origin=np.array(d['originRD']);rows=np.asarray(d['sections'][0]['rows']);W=rows[:,5:].reshape(-1,5,3);A=W[:,:,[0,2]].copy();A[:,:,0]+=origin[0];A[:,:,1]=origin[1]-A[:,:,1];C=A[:,2]
items,tree,G,K=polygons(C)
road=unary_union([Polygon([a[1],a[3],b[3],b[1]])for a,b in zip(A[:-1],A[1:])]);full=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(A[:-1],A[1:])]);shoulder=full.difference(road)
ownership=collections.defaultdict(list);hashes={}
for k in sorted(K):
 for feature in ['wegdeel','ondersteunendwegdeel','onbegroeidterreindeel','begroeidterreindeel','waterdeel','pand']:
  for path in raw.glob(f'{k[0]}_{k[1]}-{feature}-*.json'):
   hashes[path.name]=hashlib.sha256(path.read_bytes()).hexdigest()
   for f in json.load(open(path))['features']:
    pr=f['properties']
    if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand'or pr.get('relatieve_hoogteligging')!=0:continue
    Geom=transform(rd,shape(f['geometry']))
    if Geom.is_empty or not Geom.is_valid:continue
    if not Geom.intersects(full):continue
    p=Geom.intersection(shoulder)
    if p.area>1e-10:ownership[f'{feature}|{pr.get("functie")}|{pr.get("fysiek_voorkomen")}'].append(p)
regions={k:unary_union(v)for k,v in ownership.items()};areas={k:v.area for k,v in regions.items()};U=unary_union(list(regions.values()));conflict=sum(areas.values())-U.area;missing=shoulder.difference(U).area
# Actual source-owned extra junction area within physical same BGT pavement,
# clipped to a bounded 35m local corridor. No generic path fill.
idx=np.flatnonzero((rows[:,0]>=3505)&(rows[:,0]<=3515));C0=C[idx]
guard=LineString(C0).buffer(6,cap_style=2,join_style=2);target=G.intersection(guard);apron=target.difference(full)
# Source-owned shoulder itself carries actual paving inside this local apron.
shoulderPaved=target.intersection(shoulder);T=target.difference(road)
# Partition exact target into ribbon pavement, source-owned paved shoulder and extra apron.
part=target.intersection(road).union(shoulderPaved).union(apron);partGap=target.difference(part).area
# Exact canonical native AHN6 .5m triangles clipped to extra apron; annotate all
# finite source contact, no inferred missing data. Height from triangle source.
def tris(g):
 if g.geom_type=='Polygon':return list(constrained_delaunay_triangles(g).geoms)
 return [t for h in getattr(g,'geoms',[])if h.geom_type=='Polygon'for t in constrained_delaunay_triangles(h).geoms]
xmin,ymin,xmax,ymax=apron.bounds
verts=[];areas2=[]
for x in np.arange(np.floor(xmin*2)*.5-.25,xmax+.5,.5):
 for y in np.arange(np.floor(ymin*2)*.5-.25,ymax+.5,.5):
  # Native sample centers x,y; terrain diagonal top-right to bottom-left.
  for q in [[(x,y+.5),(x+.5,y+.5),(x,y)],[(x+.5,y+.5),(x+.5,y),(x,y)]]:
   p=Polygon(q).intersection(apron)
   if p.area<1e-12:continue
   for tr in tris(p):
    if tr.area<1e-12:continue
    V=np.asarray(tr.exterior.coords)[:3];verts.append(V);areas2.append(tr.area)
verts=np.asarray(verts);Q=verts.reshape(-1,2);z=sample(Q).reshape(-1,3)
_,_,Y=datum.transform(Q[:,0],Q[:,1],z.reshape(-1),errcheck=False);Y=Y.reshape(-1,3);worst=0
# Probe same clipped triangles exact source; actual boundary shared height mismatch measured
# against current continuous source shoulder surface (not yet runtime seam-merged).
q2=verts.mean(axis=1);ground=sample(q2);_,_,actual=datum.transform(q2[:,0],q2[:,1],ground,errcheck=False);err=np.abs(Y.mean(axis=1)-actual)
seam=apron.boundary.intersection(full.boundary);seamPoints=[np.asarray(p.coords)for p in ([seam]if seam.geom_type=='LineString'else getattr(seam,'geoms',[]))if p.geom_type=='LineString']
# Outer shoulder edge line heights from exact same route sampler; identify shared source segments.
seg=[]
for i in range(len(C)-1):
 if rows[i,0]<3504 or rows[i,0]>3516:continue
 for j in [0,4]:seg.append((A[i,j],A[i+1,j],W[i,j,1],W[i+1,j,1]))
seamErrors=[]
for polyline in seamPoints:
 for aa,bb in zip(polyline[:-1],polyline[1:]):
  for p in (aa,(aa+bb)/2,bb):
   best=None
   for a,b,y0,y1 in seg:
    v=b-a; t=np.clip((p-a)@v/(v@v),0,1);e=np.linalg.norm(p-(a+t*v))
    if best is None or e<best[0]:best=(e,y0+t*(y1-y0))
   z0=sample([p])[0];_,_,sourceY=datum.transform(p[0],p[1],z0,errcheck=False)
   if best and best[0]<.001:seamErrors.append(abs(best[1]-sourceY))
# Source-owned shoulder material mesh retains exact existing parent triangle plane.
from shapely.strtree import STRtree
labelList=list(regions);ownedGeoms=[regions[k]for k in labelList];rtree=STRtree(ownedGeoms);ownedTriangles=collections.defaultdict(list);ownedAreas=collections.defaultdict(float);parentArea=0;worstGap=0;worstOverlap=0;worstPlane=0;parentCount=0
for i in range(len(C)-1):
 for j in [0,3]:
  for ids in [[(i,j),(i,j+1),(i+1,j)],[(i,j+1),(i+1,j+1),(i+1,j)]]:
   xyz=np.asarray([W[a,b]for a,b in ids]);p=np.asarray([A[a,b]for a,b in ids]);P=Polygon(p);parentArea+=P.area;parentCount+=1;parts=[]
   coef=np.linalg.solve(np.c_[p-p[0],np.ones(3)],xyz[:,1])
   for k in rtree.query(P,predicate='intersects'):
    part=P.intersection(ownedGeoms[k])
    if part.area<1e-12:continue
    parts.append(part)
    for tri in tris(part):
     if tri.area<1e-12:continue
     xy0=np.asarray(tri.exterior.coords)[:3];yy=np.c_[xy0-p[0],np.ones(3)]@coef
     world=np.c_[xy0[:,0]-origin[0],yy,origin[1]-xy0[:,1]]
     ownedTriangles[labelList[k]].append(world.tolist());ownedAreas[labelList[k]]+=tri.area
   if parts:
    u=unary_union(parts);worstGap=max(worstGap,P.difference(u).area);worstOverlap=max(worstOverlap,sum(x.area for x in parts)-u.area)
   else:worstGap=max(worstGap,P.area)
# Weld only true shared apron vertices onto exact native through-shoulder plane.
# Outside shared seam untouched. All source triangle interiors rechecked post-weld.
origY=Y.copy();weldN=0;weldResidual=0
for i,V in enumerate(verts):
 for k,p in enumerate(V):
  if seam.distance(Point(*p))>1e-6:continue
  best=None
  for a,b,y0,y1 in seg:
   v=b-a; t=np.clip((p-a)@v/(v@v),0,1);e=np.linalg.norm(p-(a+t*v))
   if best is None or e<best[0]:best=(e,y0+t*(y1-y0))
  if best and best[0]<.001:
   Y[i,k]=best[1];weldN+=1;weldResidual=max(weldResidual,abs(Y[i,k]-best[1]))
newErr=np.abs(Y.mean(axis=1)-actual)
(R/'coast-connected-2704-4106-shoulder-material-mesh-local-HOLD.json').write_text(json.dumps({'status':'HOLD','mesh':ownedTriangles},separators=(',',':')))
infos={'status':'HOLD_CPU_SOURCE_PARTITION','ribbonPavementM2':road.area,'fullShouldersM2':shoulder.area,'sourceOwnershipAreasM2':areas,'missingShoulderOwnershipM2':missing,'overlapShoulderOwnershipM2':conflict,'junctionGuardF':[3505,3515],'completeSourceJunctionPavingM2':target.area,'pavedRouteM2':target.intersection(road).area,'sourcePavedShoulderM2':shoulderPaved.area,'extraSourceApronM2':apron.area,'junctionOwnershipGapM2':partGap,'apronMeshTriangles':len(verts),'apronTriangleAreaResidualM2':float(sum(areas2)-apron.area),'apronMaxGroundContactM':float(np.nanmax(err))if len(err)else None,'apronNonfiniteSourceVertices':int(sum(~np.isfinite(Y).reshape(-1))),'apronNonfiniteSourceInterior':int(sum(~np.isfinite(actual))),'sharedSeamSourceProbeN':len(seamErrors),'maxMeasuredExistingShoulderSeamMismatchM':max(seamErrors)if seamErrors else None,'sourceShoulderParentTriangles':parentCount,'sourceShoulderOwnerTriangleCount':{k:len(v)for k,v in ownedTriangles.items()},'sourceShoulderOwnerMeshAreaM2':ownedAreas,'sourceShoulderMeshAreaResidualM2':sum(ownedAreas.values())-parentArea,'sourceShoulderMeshMaxParentGapM2':worstGap,'sourceShoulderMeshMaxParentOverlapM2':worstOverlap,'apronWeldVertexCount':weldN,'apronSharedVertexWeldResidualM':weldResidual,'apronWeldMaxHeightCorrectionM':float(np.max(abs(Y-origY))),'apronPostWeldMaxSourceCentroidErrorM':float(np.nanmax(newErr)),'sourceBGTFileHashes':hashes,'policy':'Actual source paved junction apron retained separately, no rendering runtime or source geometry overwrite; exact apron ground uses measured finite native triangles; blend/mesh seam with source ribbon must be verified before runtime.'}
(R/'coast-connected-2704-4106-junction-owner-report-HOLD.json').write_text(json.dumps(infos,indent=2));print(json.dumps({k:v for k,v in infos.items()if k!='sourceBGTFileHashes'},indent=2),flush=True)
if len(verts)and np.isfinite(Y).all()and np.isfinite(actual).all():
 world=np.stack([verts[:,:,0]-origin[0],Y,origin[1]-verts[:,:,1]],axis=2);(R/'coast-connected-2704-4106-junction-apron-mesh-local-HOLD.json').write_text(json.dumps({'status':'HOLD','mesh':world.tolist()},separators=(',',':')))



