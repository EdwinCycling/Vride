import json,csv,pathlib,hashlib,numpy as np,collections,rasterio,math
from shapely.geometry import shape,Point,LineString
from shapely.ops import transform,unary_union
from shapely.prepared import prep
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';p=src/'coast-meijendel-v14-trimmed-native-AHN6-1m.csv';q=list(csv.DictReader(open(p)));a=np.array([[float(x['newCandidateStationM']),float(x['RD_x_m']),float(x['RD_y_m']),float(x['AHN6_native_DTM_NAP_m'])]for x in q]);axis=LineString(a[:,1:3]);F=src/'coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform;ids={'G0629.80d71de21b5b0e3be053be020b0aaf0c','G0629.80d71de21c6f0e3be053be020b0aaf0c'};selected=[];active={};hashes={};wanted=[];st=json.load(open(src/'coast-corridor-download-status.json'));tiles={}
for prefix in ['84000_462000','84000_463000']:
 for p in F.glob(prefix+'-wegdeel-*.json'):
  hashes[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
  for f in json.load(open(p))['features']:
   pr=f['properties']; id=pr.get('lokaal_id');
   if not f.get('geometry')or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')not in ('bestaand',None)or id in active:continue
   g=shape(f['geometry']);g=transform(rd,g)if g.bounds[2]<180 else g
   if id in ids or (pr.get('functie')=='fietspad' and g.distance(axis)<.05):active[id]=dict(type=pr.get('functie'),surface=pr.get('fysiek_voorkomen'),plusSurface=pr.get('plus_fysiek_voorkomen'),geometry=g);selected.append(g)
G=unary_union(selected);assert ids<=set(active);rows=[];norm=np.gradient(a[:,1:3],a[:,0],axis=0);norm/=np.linalg.norm(norm,axis=1)[:,None];norm=np.column_stack([-norm[:,1],norm[:,0]])
def height(xy):
 tx=int(xy[0]//1000)*1000;ty=int(xy[1]//1000)*1000;k=f'{tx}_{ty}'
 if k not in tiles:
  e=st[k];p=src/e['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==e['sourceSHA256'];tiles[k]=rasterio.open(p)
 v=float(next(tiles[k].sample([xy]))[0]);return v if v>-9998 and np.isfinite(v)else None
for i,x in enumerate(a):
 xy=x[1:3];n=norm[i];pt=Point(*xy);c=G.intersection(LineString([xy-n*10,xy+n*10]));l=[c]if c.geom_type=='LineString'else [g for g in getattr(c,'geoms',[])if g.geom_type=='LineString'];p=[line for line in l if line.distance(pt)<.005];
 if not p:rows.append(dict(station=float(x[0]),RD=xy.tolist(),sourceNAP=float(x[3]),insidePhysPolygon=False,missingGround=True));continue
 z=np.array(p[0].coords);offs=(z-xy)@n;lr=[float(offs.min()),float(offs.max())];sampleOffsets=np.linspace(lr[0]*.85,lr[1]*.85,5);hs=[height(xy+t*n)for t in sampleOffsets];rows.append(dict(station=float(x[0]),RD=xy.tolist(),sourceNAP=float(x[3]),insidePhysPolygon=True,physicalWidthM=float(lr[1]-lr[0]),leftClearanceM=-lr[0],rightClearanceM=lr[1],sourceCrossSampleNAP=hs,missingGround=any(v is None for v in hs),physicalSurfaceOnly=True,sourceBgtTypes=[v['type']+':'+str(v['surface'])for v in active.values()if v['geometry'].covers(pt)]))
ok=[x for x in rows if x['insidePhysPolygon']];missing=[x for x in rows if x['missingGround']];complete=[x for x in ok if not x['missingGround']];out=dict(status='HOLD physical corridor only: active BGT labels conflict with official cycleway source; no access/road-deck certification',selectedBgtIDs={k:{a:v for a,v in x.items()if a!='geometry'}for k,x in active.items()},sourceBgtSHA256=hashes,candidateRows=len(rows),insidePhysPolygonCount=len(ok),outsideCount=len(rows)-len(ok),crossSectionWidthM_p0_p5_p50_p95_p100=np.percentile([x['physicalWidthM']for x in ok],[0,5,50,95,100]).tolist(),minimumSideClearanceM_p0_p5_p50=np.percentile([min(x['leftClearanceM'],x['rightClearanceM'])for x in ok],[0,5,50]).tolist(),crossGroundIncomplete=len(missing),completeCrossGround=len(complete),crossGroundSpanP95MaxM=np.percentile([max(x['sourceCrossSampleNAP'])-min(x['sourceCrossSampleNAP'])for x in complete],[95,100]).tolist(),polygonLabelConflict=True,surfaceVisualEvidence='OSM paving_stones and 2026 PDOK visible grey paved geometry; active BGT says unpaved horse, retain both in evidence; no blanket reclassification')
(r/'Ganzenhoekweg-physical-corridor-HOLD.json').write_text(json.dumps(out,indent=2));(r/'Ganzenhoekweg-physical-corridor-rows-HOLD.json').write_text(json.dumps(rows,indent=2));(r/'Ganzenhoekweg-physical-corridor-shape-HOLD.json').write_text(json.dumps(G.__geo_interface__));print(json.dumps({k:v for k,v in out.items()if k!='sourceBgtSHA256'},indent=2))
