import json,pathlib,collections,hashlib
from shapely.geometry import shape,box
from shapely.ops import transform
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223/coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform;bbox=box(84495,463730,84695,463930);cats=collections.defaultdict(float);out=[]
for coll in ['begroeidterreindeel','onbegroeidterreindeel','vegetatieobject_vlak','vegetatieobject_punt']:
 for p in src.glob(f'84000_463000-{coll}-*.json'):
  d=json.load(open(p));sha=hashlib.sha256(p.read_bytes()).hexdigest()
  for f in d.get('features',[]):
   if not f.get('geometry'):continue
   g=shape(f['geometry']);g=transform(rd,g)if g.bounds[2]<180 else g;i=g.intersection(bbox)
   if i.is_empty:continue
   props={k:v for k,v in f['properties'].items()if any(x in k.lower() for x in ('functie','voorkomen','type','lokaal_id','hoogte')) and 'codespace' not in k and 'leeg' not in k};cat=coll+' | '+str(props.get('fysiek_voorkomen')or props.get('type')or props.get('functie'))+' | '+str(props.get('plus_fysiek_voorkomen')or props.get('plus_type'));cats[cat]+=i.area;out.append(dict(collection=coll,source=p.name,sha256=sha,properties=props,areaM2=i.area,geometry=i.__geo_interface__))
(r/'meijendel-bgt-landcover-HOLD.json').write_text(json.dumps(dict(bbox=list(bbox.bounds),categoriesM2=cats,features=out),indent=2));print(json.dumps(cats,indent=2))
