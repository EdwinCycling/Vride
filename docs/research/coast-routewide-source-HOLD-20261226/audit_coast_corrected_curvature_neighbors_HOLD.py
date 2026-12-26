import json,pathlib,numpy as np
from shapely.geometry import LineString,Polygon,shape
from shapely import points,line_locate_point,distance
from shapely.ops import transform,unary_union
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';raw=src/'coast-full-bgt-v13-raw';ledger=json.load(open(r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225/source-ledger.json'));reverse=np.asarray([[a[0],a[1],a[2]]for a in ledger['southbound']['rows']]);R=LineString(reverse[:,1:]);station=np.r_[0,np.cumsum(np.linalg.norm(np.diff(reverse[:,1:],axis=0),axis=1))];rd=Transformer.from_crs(4326,28992,always_xy=True).transform; out=[]
for file in [r/'coast-source-ribbon-north-segment12936-13732-corrected-r2-HOLD.json']:
 d=json.load(open(file));origin=np.array(d['originRD']);rows=np.asarray(d['sections'][0]['rows']);W=rows[:,5:].reshape(-1,5,3);P=W[:,2,[0,2]].copy();P[:,0]+=origin[0];P[:,1]=origin[1]-P[:,1];p=points(P);proj=line_locate_point(R,p);rs=np.interp(proj,station,reverse[:,0]);err=distance(R,p);guard=W[:,:,[0,2]].copy();guard[:,:,0]+=origin[0];guard[:,:,1]=origin[1]-guard[:,:,1];road=unary_union([Polygon([a[1],a[3],b[3],b[1]])for a,b in zip(guard[:-1],guard[1:])]);shoulder=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(guard[:-1],guard[1:])]);tile=tuple((P[0]//1000).astype(int)*1000);key=f'{tile[0]}_{tile[1]}'; hits={};
 for feature in ['wegdeel','waterdeel','pand']:
  feats=[];labels=[]
  for f in (q for p0 in raw.glob(f'{key}-{feature}-*.json')for q in json.load(open(p0))['features']):
   pr=f['properties'];
   if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand' or pr.get('relatieve_hoogteligging')!=0:continue
   if feature=='wegdeel' and pr.get('functie')=='fietspad':continue
   G=transform(rd,shape(f['geometry']));
   if G.intersects(shoulder):feats.append(G);labels.append(dict(function=pr.get("functie"),surface=pr.get("fysiek_voorkomen"),shoulderOverlapM2=G.intersection(shoulder).area))
  U=unary_union(feats);hits[feature]={'pavementOverlapM2':road.intersection(U).area,'fullShoulderOverlapM2':shoulder.intersection(U).area,'intersectingFeatures':len(feats),'features':labels}
 out.append(dict(file=file.name,F=[float(rows[0,0]),float(rows[-1,0])],R=[float(rs[0]),float(rs[-1])],sourceContinuousRdDistanceMaxM=float(err.max()),sourceContinuousRdDistanceP95M=float(np.percentile(err,95)),reverseMonotonic=bool(np.all(np.diff(rs)<0)),reverseSourceLengthM=float(rs[0]-rs[-1]),neighborClearance=hits));print(out[-1],flush=True)
(r/'coast-corrected-curvature-r2-neighbor-clearance-HOLD.json').write_text(json.dumps(out,indent=2))


