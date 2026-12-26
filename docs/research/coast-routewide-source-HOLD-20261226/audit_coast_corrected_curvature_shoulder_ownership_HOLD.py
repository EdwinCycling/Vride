import json,pathlib,numpy as np,collections
from shapely.geometry import Polygon,shape
from shapely.ops import transform,unary_union
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';raw=src/'coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform; out=[]
for file in [r/'coast-source-ribbon-north-segment12936-13732-corrected-r2-HOLD.json']:
 d=json.load(open(file));origin=np.array(d['originRD']);rows=np.asarray(d['sections'][0]['rows']);W=rows[:,5:].reshape(-1,5,3);P=W[:,2,[0,2]].copy();P[:,0]+=origin[0];P[:,1]=origin[1]-P[:,1];guard=W[:,:,[0,2]].copy();guard[:,:,0]+=origin[0];guard[:,:,1]=origin[1]-guard[:,:,1];road=unary_union([Polygon([a[1],a[3],b[3],b[1]])for a,b in zip(guard[:-1],guard[1:])]);full=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(guard[:-1],guard[1:])]);shoulder=full.difference(road);tile=tuple((P[0]//1000).astype(int)*1000);key=f'{tile[0]}_{tile[1]}';ownership=collections.defaultdict(list)
 for feature in ['wegdeel','onbegroeidterreindeel','begroeidterreindeel','waterdeel','pand']:
  for f in (q for p0 in raw.glob(f'{key}-{feature}-*.json')for q in json.load(open(p0))['features']):
   pr=f['properties'];
   if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand' or pr.get('relatieve_hoogteligging')!=0:continue
   G=transform(rd,shape(f['geometry']));
   if G.intersects(shoulder):
    p=G.intersection(shoulder)
    if p.area>1e-10:ownership[f'{feature}|{pr.get("functie")}|{pr.get("fysiek_voorkomen")}'].append(p)
 regions={k:unary_union(v)for k,v in ownership.items()};area={k:x.area for k,x in regions.items()};U=unary_union(list(regions.values()));conflict=sum(area.values())-U.area;missing=shoulder.difference(U).area
 out.append(dict(file=file.name,shoulderAreaM2=shoulder.area,sourceOwnershipAreasM2=area,missingOwnershipM2=missing,overlapOwnershipM2=conflict,policy='Exact paved ownership stays separate; source nature material only where BGT supports it; conflicts and missing ownership HOLD; no layer copied across shared edges.'));print(out[-1],flush=True)
(r/'coast-corrected-curvature-r2-shoulder-ownership-HOLD.json').write_text(json.dumps(out,indent=2))

