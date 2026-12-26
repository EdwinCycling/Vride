import json,pathlib,hashlib,numpy as np,collections
from shapely.geometry import Polygon,shape,Point,LineString,box
from shapely.ops import unary_union,transform
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225';f=src/'urban-exact-buildings/havens.json';m=json.load(open(f));audit=json.load(open(r/'scheveningen-harbour-model-clearance-HOLD.json'))['models'];sel=[x for x in audit if 16870<x['closestRoad'][0]['station']<16960 and x['supportP95AbsM']<.22 and x['clearanceToCurrentAxesM'][0]<40];ids={x['id']for x in sel};O=[69096.518,446702.9515];bgt=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223/coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform;F=collections.defaultdict(list);W=[];files=[];hashes={};
for p in list(bgt.glob('77000_456000-pand-*.json'))+list(bgt.glob('77000_456000-waterdeel-*.json'))+list(bgt.glob('77000_456000-wegdeel-*.json')):
 d=json.load(open(p));hashes[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
 for f in d['features']:
  props=f['properties'];
  if not f.get('geometry') or props.get('eind_registratie') or props.get('termination_date')or props.get('status')not in ('bestaand',None):continue
  g=shape(f['geometry']);g=transform(rd,g)if g.bounds[2]<180 else g
  if '-pand-' in p.name and props.get('bag_pnd'):F[props['bag_pnd']].append(g)
  elif '-waterdeel-' in p.name:W.append(g)
  elif '-wegdeel-'in p.name and props.get('functie')=='fietspad':files.append(g)
water=unary_union(W);cycle=unary_union(files);models=[];polys=[];data=[]
for model in m['models']:
 if model['id']not in ids:continue
 t=np.array(model['_tri'],float);t[:,:,0]+=O[0];t[:,:,2]=O[1]-t[:,:,2];s=np.array(model['_mat']);ground=t[s==0];poly=unary_union([Polygon(x[:,[0,2]])for x in ground if Polygon(x[:,[0,2]]).area>1e-8]);bag=model['id'].split('.')[-1].split('-')[0];b=unary_union(F[bag]);iou=poly.intersection(b).area/poly.union(b).area if not b.is_empty else 0;models.append(dict(id=model['id'],activeBGTMatch=not b.is_empty,activeBGTIoU=iou,activeBGTOutsideModelM2=b.difference(poly).area,sourceModelGroundOutsideActiveBGTM2=poly.difference(b).area,sourceSupportP95M=model['groundP95AbsDeltaM'],actualGroundNAPS=[float(ground[:,:,1].min()),float(ground[:,:,1].max())],sourceModelDistanceToMappedWaterM=float(poly.distance(water)),sourceModelDistanceToMappedCyclewayM=float(poly.distance(cycle))))
 polys.append(poly);data.append(dict(id=model['id'],triangles=t.tolist(),semantics=s.tolist()))
union=unary_union(polys);center=np.array(union.centroid.coords[0]);Q=[]
for d in ['northbound','southbound']:
 q=np.load(r/(d+'-runtime-source-audit.npz'));dist=np.array([union.distance(Point(*x)) for x in q['xy']]);i=int(np.argmin(dist));station=q['station'][i];
 for off in [-100,-80,-60,-40,-20,0,20]:
  k=int(np.argmin(abs(q['station']-(station+off))));v=q['sourceXY'][min(k+3,len(q['xy'])-1)]-q['sourceXY'][max(0,k-3)];u=center-q['sourceXY'][k];bearing=np.degrees(np.arctan2(np.cross(v,u),np.dot(v,u)));Q.append(dict(direction=d,station=float(q['station'][k]),sourceStation=float(q['sourceStation'][k]),roadRD=q['sourceXY'][k].tolist(),sourceNAP=float(q['sourceHeight'][k]),bearing=float(bearing),centerDistance=float(np.linalg.norm(u)),distanceToClusterM=float(dist[k]),sourceBgtCycleway=bool(cycle.covers(Point(*q['sourceXY'][k])))))
(r/'scheveningen-source-harbour-cluster-HOLD.json').write_text(json.dumps(dict(status='HOLD potential bounded source-supported harbor row massing; exact active BGT footprint, no integration',models=models,centerRD=center.tolist(),actualWaterDistanceM=float(union.distance(water)),cameraCandidates=Q,sourceBgtSHA256=hashes),indent=2));(r/'scheveningen-source-harbour-cluster-geometry-HOLD.json').write_text(json.dumps(dict(models=data,cycleway=cycle.intersection(box(77700,456560,78050,456950)).__geo_interface__,water=water.intersection(box(77700,456560,78050,456950)).__geo_interface__),indent=2));print('models',[(x['id'],round(x['activeBGTIoU'],3),round(x['sourceSupportP95M'],2))for x in models]);print('cluster water',union.distance(water));print('natural cameras',[(x['direction'],round(x['station'],1),round(x['bearing'],1),round(x['centerDistance'],1),x['sourceBgtCycleway'])for x in Q])
