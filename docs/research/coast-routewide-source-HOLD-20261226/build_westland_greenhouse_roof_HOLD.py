import json,pathlib,numpy as np
from shapely.geometry import shape,Polygon
from shapely.affinity import affine_transform
from shapely import constrained_delaunay_triangles
from shapely.ops import unary_union
r=pathlib.Path('.');fit={x['BAG']:x for x in json.load(open(r/'westland-greenhouse-source-fit-HOLD.json'))}; ground={x['BAG']:x for x in json.load(open(r/'westland-greenhouse-frontage-ground-HOLD.json'))}; cv={x['BAG']:x for x in json.load(open(r/'westland-greenhouse-roof-crossvalidation-HOLD.json'))}; periodic=json.load(open(r/'westland-greenhouse-roof-periodicity-HOLD.json'));out=[]
for model in periodic:
 id=model['BAG']; f=fit[id]; best=min(model['options'],key=lambda x:x['profileMedianAbsErrorM']); folds=cv[id]['folds']; held=[v for v in folds if v['heldP95M']>=v['flatP95M']];
 if held:out.append(dict(BAG=id,status='HELD-sector-regression',heldFolds=held));continue
 G=shape(json.load(open(r/f'westland-roof-{id}-geometry-HOLD.json'))['footprint']);o=np.array(best['sourceOriginRD']);U=np.array(best['roofRidgeDirectionRD']);V=np.array(best['perpendicularRD']);A=np.array([U,V]);p=float(np.median([w['periodM'] for w in folds]));q=np.load(r/f'westland-roof-{id}-HOLD.npz');x,y=np.meshgrid(q['X'],q['Y']);z=q['DSM'];M=q['roofFinite']&(abs(z-f['roofOfficialNAP'])<1.0);P=np.c_[x[M],y[M]];Y=z[M];t=(P-o)@V;N=16;idx=(np.mod(t,p)/p*N).astype(int);v=np.array([np.median(Y[idx==i]) for i in range(N)]);ph=(np.arange(N)+.5)/N
 def H(t):return np.interp(np.mod(t,p)/p,ph,v,period=1)
 local=affine_transform(G,[U[0],U[1],V[0],V[1],-float(U@o),-float(V@o)]); minx,miny,maxx,maxy=local.bounds;knots=np.r_[miny,np.arange(np.floor(miny/p*N)-2,np.ceil(maxy/p*N)+2)*p/N+p/(2*N),maxy];knots=np.unique(knots[(knots>=miny)&(knots<=maxy)]); triangles=[]; sourceTriangles=[]; footprints=[];area=0
 for a,b in zip(knots[:-1],knots[1:]):
  clip=local.intersection(Polygon([[minx-1,a],[maxx+1,a],[maxx+1,b],[minx-1,b]]));
  polys=[clip] if clip.geom_type=='Polygon' else [g for g in getattr(clip,'geoms',[]) if g.geom_type=='Polygon'];
  for poly in polys:
   for tri in constrained_delaunay_triangles(poly).geoms:
    if tri.area<1e-10:continue
    xy=np.array(tri.exterior.coords)[:3]; rd=xy@A+o; h=H(xy[:,1]);triangles.append(np.c_[rd,h].tolist()); footprints.append(Polygon(rd));area+=tri.area
 union=unary_union(footprints); outside=union.difference(G).area; missing=G.difference(union).area; overlap=area-union.area
 est=abs(Y-H(t)); info=dict(BAG=id,status='ROOF-source-supported-FRONTAGE-HELD',triangles=len(triangles),footprintM2=G.area,trianglesAreaM2=area,areaMissingM2=missing,areaOutsideM2=outside,areaDuplicateM2=overlap,periodM=p,phaseNAP=v.tolist(),roofMedianErrorM=float(np.median(est)),roofP95ErrorM=float(np.percentile(est,95)),sourceNAPMinMax=[float(Y.min()),float(Y.max())],meshNAPMinMax=[float(v.min()),float(v.max())],roadShoulderClearanceM=f['roadShoulderClearanceM'],frontageSupported=ground[id]['frontageSupported'],frontageCount=ground[id]['frontageCount'],perimeterSupported=ground[id]['supported'],perimeterCount=ground[id]['perimeter']); assert max(abs(missing),abs(outside),abs(overlap))<.0001; assert v.min()>=Y.min() and v.max()<=Y.max();out.append(info);(r/f'westland-roof-{id}-mesh-HOLD.json').write_text(json.dumps(dict(metadata=info,roofTrianglesRD_NAP=triangles),separators=(',',':')));print(id,info,flush=True)
(r/'westland-greenhouse-mesh-proof-HOLD.json').write_text(json.dumps(out,indent=2))
