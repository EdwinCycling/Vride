import pathlib,sys,json,numpy as np,collections
from shapely.geometry import Polygon,shape
from shapely.ops import transform,unary_union
from audit_coast_connected_candidate_screen_HOLD import polygons,rd,raw,gettile
R=pathlib.Path('.');key=sys.argv[1];doc=json.load(open(R/f'coast-source-ribbon-connected-{key}-c2-HOLD.json'));o=np.array(doc['originRD']);rows=np.asarray(doc['sections'][0]['rows']);W=rows[:,5:].reshape(-1,5,3);A=W[:,:,[0,2]].copy();A[:,:,0]+=o[0];A[:,:,1]=o[1]-A[:,:,1]
items,tree,G,K=polygons(A[:,2]);closed=unary_union([geom for key0,geom in items if key0[1]=='fietspad'and key0[2]=='gesloten verharding']);road=unary_union([Polygon([a[1],a[3],b[3],b[1]])for a,b in zip(A[:-1],A[1:])]);full=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(A[:-1],A[1:])]);shoulder=full.difference(road);regions=collections.defaultdict(list)
for k in K:
 gettile(k) # exact source CRS, extent and lattice verified
 for feature in ['wegdeel','ondersteunendwegdeel','onbegroeidterreindeel','begroeidterreindeel','waterdeel','pand']:
  for path in raw.glob(f'{k[0]}_{k[1]}-{feature}-*.json'):
   for f in json.load(open(path))['features']:
    pr=f['properties']
    if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand'or pr.get('relatieve_hoogteligging')!=0:continue
    M=transform(rd,shape(f['geometry']))
    if M.is_empty or not M.is_valid or not M.intersects(shoulder):continue
    part=M.intersection(shoulder)
    if part.area>1e-10:regions[f'{feature}|{pr.get("functie")}|{pr.get("fysiek_voorkomen")}'].append(part)
regions={k:unary_union(v)for k,v in regions.items()};areas={k:v.area for k,v in regions.items()};U=unary_union(list(regions.values()));info={'status':'HOLD_CPU_SOURCE_OWNERSHIP','pavementAreaM2':road.area,'outsideExactClosedPavingM2':road.difference(closed).area,'shoulderAreaM2':shoulder.area,'sourceOwnerAreasM2':areas,'missingShoulderOwnershipM2':shoulder.difference(U).area,'overlapShoulderOwnershipM2':sum(areas.values())-U.area,'allUsedAHN6TileGridValidated':True,'sourceCRS':'EPSG:7415'}
(R/f'coast-connected-{key}-c2-ownership-report-HOLD.json').write_text(json.dumps(info,indent=2));print(json.dumps(info,indent=2),flush=True)
