import json,pathlib,numpy as np,math,hashlib,time
from shapely.geometry import shape,box,Polygon,LineString
from shapely.ops import transform,unary_union
from shapely import contains_xy
from shapely.prepared import prep
from pyproj import Transformer
from PIL import Image,ImageDraw
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';b=src/'coast-full-bgt-v13-raw/84000_463000-wegdeel-0.json';raw=json.load(open(b));rd=Transformer.from_crs(4326,28992,always_xy=True).transform;F=[f for f in raw['features']if f['geometry'] and f['properties'].get('functie')=='fietspad' and f['properties'].get('fysiek_voorkomen')=='open verharding' and f['properties'].get('relatieve_hoogteligging')in(0,'0',None)];G=unary_union([transform(rd,shape(f['geometry']))for f in F]).intersection(box(84495,463730,84695,463930));prepG=prep(G);cover=json.load(open(r/'meijendel-bgt-landcover-HOLD.json'));con=unary_union([shape(q['geometry'])for q in cover['features']if q['properties'].get('fysiek_voorkomen')=='naaldbos']);mixed=unary_union([shape(q['geometry'])for q in cover['features']if q['properties'].get('fysiek_voorkomen')=='gemengd bos']);
a=np.load(r/'meijendel-source-visual-terrain-HOLD.npz');X=a['X'][::2];Y=a['Y'][::2];h=a['groundEGM2008'][::2,::2];top=a['DSM_EGM2008'][::2,::2];mask=a['canopyMask'][::2,::2];axis=a['axis'];z=a['sourceHeight'];N=len(X);xx,yy=np.meshgrid(X,Y);mesh=np.stack([xx,yy,h],axis=-1).reshape(-1,3);v=np.arange(N*N).reshape(N,N);I=np.stack([v[:-1,:-1],v[:-1,1:],v[1:,:-1]],-1).reshape(-1,3);J=np.stack([v[1:,1:],v[1:,:-1],v[:-1,1:]],-1).reshape(-1,3);T=np.concatenate([I,J]);T=T[np.isfinite(mesh[T]).all(axis=(1,2))];P=mesh[T];cen=P.mean(axis=1);normal=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);normal/=np.linalg.norm(normal,axis=1)[:,None];sun=np.array([-.45,-.5,.75]);sun/=np.linalg.norm(sun);sh=np.clip(normal@sun,.1,1);cols=np.tile([176,150,108],(len(P),1));cols[contains_xy(mixed,cen[:,0],cen[:,1])]=[98,127,73];cols[contains_xy(con,cen[:,0],cen[:,1])]=[58,98,68];cols=np.uint8(np.clip(cols*(.55+.45*sh[:,None]),0,255));roadNear=contains_xy(G.buffer(1.5),cen[:,0],cen[:,1]);roadPolys={};area=0
for k in np.flatnonzero(roadNear):
 p=P[k];tri=Polygon(p[:,:2]);g=G.intersection(tri)
 if g.is_empty:continue
 ns=np.cross(p[1]-p[0],p[2]-p[0]);
 for poly in ([g] if g.geom_type=='Polygon' else [u for u in getattr(g,'geoms',[])if u.geom_type=='Polygon']):
  if poly.area<1e-10:continue
  xy=np.array(poly.exterior.coords);z3=p[0,2]-((xy[:,0]-p[0,0])*ns[0]+(xy[:,1]-p[0,1])*ns[1])/ns[2];roadPolys.setdefault(k,[]).append(np.column_stack([xy,z3]));area+=poly.area
tested=G.intersection(LineString(axis).buffer(4,cap_style=2)); painted=unary_union([Polygon(x[:,:2]) for polys in roadPolys.values()for x in polys]); gap=float(tested.difference(painted).area); print('120m tested area',tested.area,'uncovered',gap,flush=True)
# Ground exactly paints road on its original finite terrain plane. Distinct from simulated trainer/canonical profile.
print('painted exact BGT area',area,'ground source finite triangles',len(P),'painted polygons',sum(map(len,roadPolys.values())),flush=True)
# Observed canopy is a height-envelope QA projection (not a tree model), only valid DSM + forest + canopy>2.
cm=np.stack([xx,yy,top],-1).reshape(-1,3);m=mask.reshape(-1);CT=T[np.all(m[T],axis=1)&np.isfinite(cm[T]).all(axis=(1,2))];CP=cm[CT];cc=CP.mean(axis=1);cn=np.cross(CP[:,1]-CP[:,0],CP[:,2]-CP[:,0]);cn/=np.linalg.norm(cn,axis=1)[:,None];ctshade=np.clip(cn@sun,.1,1);ccol=np.uint8(np.tile([47,91,55],(len(CP),1))*(.55+.45*ctshade[:,None]));
W,H=1080,620;focal=W*.72;views=[]
for rev in [False,True]:
 i=len(axis)//2;cam=np.r_[axis[i],z[i]+1.65];j=i+(-30 if rev else 30);look=np.r_[axis[j],z[j]+1.65];forward=look-cam;forward/=np.linalg.norm(forward);right=np.cross(forward,[0,0,1]);right/=np.linalg.norm(right);up=np.cross(right,forward)
 def project(p):
  d=p-cam;depth=d@forward;pt=np.column_stack([W/2+(d@right)/depth*focal,H/2-(d@up)/depth*focal]);return pt,depth
 img=Image.new('RGB',(W,H),'#b6c8d3');draw=ImageDraw.Draw(img);groundDepth=(P-cam)@forward;canDepth=(CP-cam)@forward;inds=[(float(groundDepth[k].mean()),0,int(k))for k in np.flatnonzero((groundDepth>.2).all(axis=1))];inds.sort(reverse=True)
 for _,kind,k in inds:
  pp=P[k]if kind==0 else CP[k];pt,dd=project(pp)
  if np.max(pt[:,0])<0 or np.min(pt[:,0])>W or np.max(pt[:,1])<0 or np.min(pt[:,1])>H:continue
  draw.polygon([tuple(t)for t in pt],fill=tuple(int(x)for x in (cols[k]if kind==0 else ccol[k])))
  if kind==0 and k in roadPolys:
   for poly in roadPolys[k]:
    p,d=project(poly)
    if np.min(d)>.2:draw.polygon([tuple(t)for t in p],fill=(139,139,125))
 draw.rectangle((12,12,650,72),fill='#16212a');draw.text((24,23),'HOLD | MEIJENDEL | actual source ground + BGT cycleway',fill='white');draw.text((24,43),'Bare earth contact diagnostic | observed canopy in separate map',fill='#bbdbe5');draw.text((24,57),'Direction '+('southbound'if rev else'northbound')+' | 1.65m surveyed crown camera',fill='#bbdbe5');name='meijendel-source-CPU-ground-'+('R'if rev else'F')+'-HOLD.png';img.save(r/name);views.append(dict(direction='R'if rev else'F',camera=cam.tolist(),look=look.tolist(),screenshot=name));print(name,flush=True)
report=dict(status='HOLD non-riding CPU source visualization',sourceTerrainFiniteTriangles=len(P),exactPaintedRoadAreaM2=area,sourceBGTPolygonAreaM2=G.area,tested120mCyclewayAreaM2=float(tested.area),tested120mRoadUncoveredM2=gap,observedCanopyEnvelopeTriangles=len(CP),camera=views,meshSpacingM=1,sourceGridSpacingM=.5,noGPU=True,limitations='Painter-ordered CPU preview only; observed canopy envelope not tree mesh/photoreal; no inferred terrain through NoData; road is exact BGT clipped against same terrain planes, not direct deck certification; no runtime')
(r/'meijendel-source-CPU-ground-report-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
