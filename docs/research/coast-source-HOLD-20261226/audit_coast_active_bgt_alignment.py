import json,pathlib,numpy as np,collections,hashlib,math
from shapely.geometry import shape,Point
from shapely.ops import transform
from shapely.strtree import STRtree
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223/coast-full-bgt-v13-raw'; rd=Transformer.from_crs(4326,28992,always_xy=True).transform; cache={};hashes={}
def get(k):
 if k in cache:return cache[k]
 files=sorted(src.glob(f'{k}-wegdeel-*.json'));features=[];geoms=[];ids=set()
 for p in files:
  hashes[p.name]=hashlib.sha256(p.read_bytes()).hexdigest();d=json.load(open(p))
  for f in d.get('features',[]):
   if not f.get('geometry'):continue
   props=f['properties'];
   if props.get('eind_registratie') or props.get('termination_date') or props.get('status') not in ('bestaand',None):continue
   id=f.get('id',props.get('lokaal_id'))
   if id in ids:continue
   ids.add(id);g=shape(f['geometry']);g=transform(rd,g)if g.bounds[2]<180 else g
   if g.is_empty:continue
   features.append(props);geoms.append(g)
 cache[k]=(STRtree(geoms),features)if features else (None,[]);return cache[k]
def at(xy):
 k=f'{int(xy[0]//1000)*1000}_{int(xy[1]//1000)*1000}';tree,fs=get(k);p=Point(*xy);a=[]
 if tree:
  ids=tree.query(p,predicate='intersects');a=[dict(type=fs[i].get('functie'),surface=fs[i].get('fysiek_voorkomen'),level=fs[i].get('relatieve_hoogteligging'),id=fs[i].get('lokaal_id'))for i in ids]
 return k,a
out={}
for d in ['northbound','southbound']:
 q=np.load(r/(d+'-runtime-source-audit.npz'));rows=[]
 for i,x in enumerate(q['xy']):
  k,a=at(x);sk,b=at(q['sourceXY'][i]);rows.append(dict(row=i,station=float(q['station'][i]),sourceStation=float(q['sourceStation'][i]),RD=x.tolist(),sourceRD=q['sourceXY'][i].tolist(),tile=k,sourceTile=sk,simBGT=a,sourceBGT=b))
 def cls(a):
  t={x['type'] for x in a};
  if 'fietspad' in t:return 'mapped-cycleway'
  if 'ruiterpad' in t and t<={'ruiterpad','voetpad','voetpad op trap'}:return 'horse-or-foot-only'
  if 'rijbaan lokale weg' in t or 'rijbaan regionale weg'in t:return 'road-not-access-certified'
  if not t:return 'no-matched-wegdeel'
  return '+'.join(sorted(str(x) for x in t))
 for z in rows:z.update(simClass=cls(z['simBGT']),sourceClass=cls(z['sourceBGT']))
 groups=[]
 for z in rows:
  if z['simClass']=='horse-or-foot-only':
   if not groups or z['row']!=groups[-1][-1]['row']+1:groups.append([z])
   else:groups[-1].append(z)
 summary=dict(runtimeCounts=collections.Counter(z['simClass']for z in rows),sourceCounts=collections.Counter(z['sourceClass']for z in rows),horseOnlyRuns=[dict(start=g[0]['station'],end=g[-1]['station'],lengthM=g[-1]['station']-g[0]['station'],rows=len(g),startRD=g[0]['RD'],endRD=g[-1]['RD'],sourceClasses=collections.Counter(z['sourceClass']for z in g))for g in groups],coveredTileCount=len({z['tile']for z in rows}));out[d]=summary;(r/(d+'-full-bgt-active-alignment.json')).write_text(json.dumps(rows,indent=2));print(d,json.dumps(summary,indent=2),flush=True)
(r/'coast-full-bgt-active-summary.json').write_text(json.dumps(dict(directions=out,sourceSHA256=hashes,sourceNotes='Local cached BGT official polygons transformed WGS84→RD; map function is not legal access proof; overlap/unknown not fabricated'),indent=2))
