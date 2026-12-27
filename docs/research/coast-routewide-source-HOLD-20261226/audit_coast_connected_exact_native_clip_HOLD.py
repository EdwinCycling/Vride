import pathlib,sys,json,numpy as np,math,hashlib
from shapely.geometry import Polygon
from shapely.ops import unary_union
from audit_coast_connected_candidate_screen_HOLD import gettile,polygons,tilekey
from build_coast_connected_C2_ribbon_HOLD import datum
R=pathlib.Path('.');key=sys.argv[1]if len(sys.argv)>1 else '2704-4106';file=R/f'coast-source-ribbon-connected-{key}-c2-HOLD.json';doc=json.load(open(file));origin=np.array(doc['originRD']);rows=np.asarray(doc['sections'][0]['rows']);W=rows[:,5:].reshape(-1,5,3);A=W[:,:,[0,2]].copy();A[:,:,0]+=origin[0];A[:,:,1]=origin[1]-A[:,:,1]
items,tree,G,K=polygons(A[:,2]);closed=unary_union([geom for key,geom in items if key[1]=='fietspad'and key[2]=='gesloten verharding'])
def zAt(p):
 k=tilekey(p); t=gettile(k)
 if t is None:return np.nan
 a,tr=t; i=int(round((p[0]-tr.c)/.5-.5));j=int(round((tr.f-p[1])/.5-.5))
 return float(a[j,i]) if 0<=i<a.shape[1]and 0<=j<a.shape[0]else np.nan
Q=[];Height=[];GroundNAP=[];Tag=[];areas=[];bad=[];closedOutside=0.;nativePieces=0;parentArea=0
for i in range(len(A)-1):
 for c in range(4):
  for ids in [[(i,c),(i,c+1),(i+1,c)],[(i,c+1),(i+1,c+1),(i+1,c)]]:
   xy=np.asarray([A[j,k]for j,k in ids]);y=np.asarray([W[j,k,1]for j,k in ids]);P=Polygon(xy);parentArea+=P.area
   if c in [1,2]:closedOutside+=P.difference(closed).area
   coeff=np.linalg.solve(np.c_[xy-xy[0],np.ones(3)],y)
   xmin,ymin,xmax,ymax=P.bounds
   for x in np.arange(math.floor((xmin-.25)*2)*.5+.25,xmax,.5):
    for yy in np.arange(math.floor((ymin-.25)*2)*.5+.25,ymax,.5):
     # The source raster triangles share the native top-right to bottom-left diagonal.
     for tri in [[(x,yy+.5),(x+.5,yy+.5),(x,yy)],[(x+.5,yy+.5),(x+.5,yy),(x,yy)]]:
      native=Polygon(tri);part=P.intersection(native)
      if part.area<=1e-12:continue
      nativePieces+=1;areas.append(part.area)
      zz=np.array([zAt(p)for p in tri])
      if not np.isfinite(zz).all():bad.append([float(rows[i,0]),c,part.area]);continue
      tri=np.array(tri);ncoeff=np.linalg.solve(np.c_[tri-tri[0],np.ones(3)],zz)
      # On each exact source grid triangle, both surfaces are affine in RD
      # (transform to EGM2008 is smooth; evaluate independently at every clipped polygon vertex).
      sub=np.asarray(part.exterior.coords)[:-1];Q.extend(sub);Height.extend(np.c_[sub-xy[0],np.ones(len(sub))]@coeff);GroundNAP.extend(np.c_[sub-tri[0],np.ones(len(sub))]@ncoeff);Tag.extend([[i,c]]*len(sub))
Q=np.asarray(Q);height=np.asarray(Height);gn=np.asarray(GroundNAP);tag=np.asarray(Tag);_,_,actual=datum.transform(Q[:,0],Q[:,1],gn,errcheck=False);delta=np.abs(height-actual);pave=(tag[:,1]==1)|(tag[:,1]==2)
report={'status':'HOLD_CPU_CLIPPED_NATIVE_TERRAIN_PROOF','nativeSourceTileCRS':'EPSG:7415 (RD/NAP)','sourceGridTransform':'0.5x0.5m exact 2000x2000 and expected tile bounds; assert all used tiles','exactClosedPavingOutsideM2':closedOutside,'nativeCellIntersections':nativePieces,'clipAreaResidualM2':float(sum(areas)-parentArea),'nativeGridTriangleIntersectionVertexChecks':len(delta),'nonFiniteGroundAreaM2':float(sum(x[2]for x in bad)),'nonFiniteCaseCount':len(bad),'nonFiniteCases':bad,'maxPavementHeightM':float(np.nanmax(delta[pave])),'maxShoulderHeightM':float(np.nanmax(delta[~pave])),'pavementP95M':float(np.nanpercentile(delta[pave],95)),'shoulderP95M':float(np.nanpercentile(delta[~pave],95)),'maxPavementSourceStation':float(rows[tag[np.nanargmax(np.where(pave,delta,np.nan)),0],0]),'maxShoulderSourceStation':float(rows[tag[np.nanargmax(np.where(~pave,delta,np.nan)),0],0])}
(R/f'coast-connected-{key}-c2-exact-native-clipping-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2),flush=True)

