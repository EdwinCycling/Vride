import json,pathlib,collections,numpy as np
from shapely.geometry import shape,Point
from shapely.ops import transform
from shapely.strtree import STRtree
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223/coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform;F=[];props=[];ids=set()
for tile in ['84000_462000','84000_463000']:
 for f in src.glob(f'{tile}-wegdeel-*.json'):
  for x in json.load(open(f))['features']:
   p=x['properties'];id=p.get('lokaal_id');
   if id in ids or not x['geometry']or p.get('eind_registratie')or p.get('termination_date')or p.get('status')not in ('bestaand',None):continue
   ids.add(id);g=shape(x['geometry']);g=transform(rd,g)if g.bounds[2]<180 else g;F.append(g);props.append(p)
tree=STRtree(F);rows=json.load(open(r/'Ganzenhoekweg-physical-corridor-rows-HOLD.json'));out=[]
for q in rows:
 pt=Point(*q['RD']);match=tree.query(pt,predicate='intersects');nearest=int(tree.nearest(pt));q['actualBGT']=[dict(id=props[j]['lokaal_id'],kind=props[j]['functie'],surface=props[j]['fysiek_voorkomen'],plus=props[j]['plus_fysiek_voorkomen'])for j in match];q['nearestBGT']={k:props[nearest][k]for k in ['lokaal_id','functie','fysiek_voorkomen']};q['nearestBGTDist']=float(F[nearest].distance(pt));out.append(q)
print('outside',collections.Counter(tuple(sorted(set(x['kind']for x in q['actualBGT'])))for q in out if not q['insidePhysPolygon']));print('outside nearest',collections.Counter(q['nearestBGT']['functie']for q in out if not q['insidePhysPolygon'])); print('outside distance',np.percentile([q['nearestBGTDist']for q in out if not q['insidePhysPolygon']],[0,50,95,100]));grp=[]
for q in out:
 if q['insidePhysPolygon']:continue
 if not grp or q['station']-grp[-1][-1]['station']>1.01:grp.append([q])
 else:grp[-1].append(q)
print([(g[0]['station'],g[-1]['station'],len(g),collections.Counter(x['nearestBGT']['functie']for x in g))for g in grp]);(r/'Ganzenhoekweg-active-BGT-outside-corridor-HOLD.json').write_text(json.dumps(out,indent=2))
