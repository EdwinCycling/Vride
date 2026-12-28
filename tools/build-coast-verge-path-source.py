"""Exact BGT lateral pedestrian/bridle path ownership and local AHN6 relative height.
Only categorical visual surfaces are emitted; source heights used solely for guard.
"""
from pathlib import Path
import argparse,base64,json,hashlib,collections
import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_origin
from shapely.geometry import LineString,box,mapping,shape
from shapely import transform as transform_shape
from shapely.ops import unary_union
from pyproj import Transformer
A=argparse.ArgumentParser();A.add_argument('--dtm-cache',type=Path,required=True);A.add_argument('--bgt-cache',type=Path,required=True);a=A.parse_args()
root=Path(__file__).resolve().parents[1]; E0,N0,E1,N1=75520,454630,75800,454980;step=.5;W=int((E1-E0)/step);H=int((N1-N0)/step);roi=box(E0,N0,E1,N1);trans=from_origin(E0,N1,step,step)
proj=Transformer.from_crs(4326,28992,always_xy=True).transform;groups=collections.defaultdict(list);manifest=[];seen=set();errors=0
for f in a.bgt_cache.glob('*.json'):
 tile,typ,*_=f.stem.split('-');E,N=map(int,tile.split('_'))
 if E+1000<E0 or E>E1 or N+1000<N0 or N>N1 or typ not in ('begroeidterreindeel','onbegroeidterreindeel','pand','waterdeel','wegdeel','ondersteunendwegdeel'):continue
 raw=f.read_bytes();manifest.append((f.name,hashlib.sha256(raw).hexdigest()))
 for feat in json.loads(raw)['features']:
  pp=feat['properties'];g=feat.get('geometry');key=(typ,feat.get('id') or pp.get('lokaal_id'))
  if key in seen or pp.get('status')!='bestaand' or pp.get('termination_date') or pp.get('eind_registratie') or pp.get('relatieve_hoogteligging',0)!=0 or not g or g.get('type') not in ('Polygon','MultiPolygon'):continue
  fys=pp.get('fysiek_voorkomen');func=pp.get('functie');cat='exclude'
  if typ=='wegdeel' and func=='fietspad' and fys=='gesloten verharding':cat='cycle'
  if typ=='wegdeel' and func=='voetpad' and fys in ('half verhard','onverhard'):cat='foot'
  if typ=='wegdeel' and func=='ruiterpad' and fys in ('half verhard','onverhard'):cat='bridle'
  if typ=='begroeidterreindeel' and fys=='duin':cat='dune'
  if typ=='onbegroeidterreindeel' and fys=='zand':cat='dune'
  try:
   geom=transform_shape(shape(g),proj,interleaved=False)
   if geom.intersects(roi):groups[cat].append(geom.intersection(roi));seen.add(key)
  except Exception:errors+=1
assert not errors
shape0=(H,W)
def raster(g,all_touched=False):return rasterize(g,out_shape=shape0,transform=trans,fill=0,dtype=np.uint8,all_touched=all_touched).astype(bool)
owner=np.zeros(shape0,np.uint8)
# Exact union interior carries support across adjacent source class boundaries,
# but never assigns an invented material where ownership changes. Class 4 is
# support-only (including the existing mapped bicycle path), not a new ride lane.
support=unary_union([g for k in ('foot','bridle','dune','cycle') for g in groups[k]]).buffer(-step/2*2**.5)
owner[raster([(mapping(support),1)])]=4
for cls,cat in [(1,'foot'),(2,'bridle'),(3,'dune')]:
 if groups[cat]:owner[raster([(mapping(unary_union(groups[cat]).buffer(-step/2*2**.5)),1)])]=cls
excluded=raster([(mapping(g),1) for g in groups['exclude']],True)
data=json.loads((root/'assets/simulated-routes/coast.json').read_text());guard=[];corridor=[];axis=[]
for raw in data['axes'].values():
 xy=np.frombuffer(base64.b64decode(raw),'<i4').reshape(-1,2)/10;xy[:,0]+=data['centerX'];xy[:,1]=-data['centerZ']-xy[:,1]
 line=LineString(xy).intersection(roi.buffer(20))
 if line.is_empty:continue
 guard.append((mapping(line.buffer(1.7)),1));corridor.append((mapping(line.buffer(7)),1))
 lines=[line] if line.geom_type=='LineString' else [g for g in line.geoms if g.geom_type=='LineString']
 for l in lines:
  axis.extend([(l.interpolate(s).x,l.interpolate(s).y) for s in np.linspace(0,l.length,int(l.length/.5)+1)])
axis=np.unique(np.round(np.array(axis),3),axis=0);assert len(axis)>100
protected=raster(guard,True);near=raster(corridor,True);owner[excluded|~near|protected]=0
# Same native 0.5m public DTM tile, no absolute elevation data published.
f=a.dtm_cache/'AHN6_2026_M_75000_454000.TIF';assert f.exists();ds=rasterio.open(f);assert ds.crs.to_epsg() in (28992,7415)
rows,cols=np.nonzero(owner);xy=np.column_stack((E0+(cols+.5)*step,N1-(rows+.5)*step));nn=np.concatenate([np.argmin(np.sum((xy[i:i+512,None,:]-axis[None,:,:])**2,axis=2),axis=1) for i in range(0,len(xy),512)])
def sample(pts):
 return np.array([v[0] for v in ds.sample(pts)],dtype=np.float64)
dt=sample(xy);datum=sample(axis)[nn];valid=(dt>-20)&(dt<80)&(datum>-20)&(datum<80)&np.isfinite(dt)&np.isfinite(datum);relative=np.zeros(shape0,np.uint8);rel=np.round((dt[valid]-datum[valid])/.05).astype(np.int32);ok=np.abs(rel)<=60;relative[rows[valid][ok],cols[valid][ok]]=(128+rel[ok]).astype(np.uint8)
# Visual-only release candidate: retain exact path category only where measured
# AHN local relative ground is within +/-0.25m. No terrain/support/relative height
# data are shipped. This avoids depicting an invented path on unsupported grade.
classes=np.where(np.isin(owner,[1,2])&(relative>=123)&(relative<=133),owner,0).astype(np.uint8)
assert np.any(classes>0) and not np.any((classes>0)&(excluded|protected|~near))
counts={str(c):int((classes==c).sum()) for c in (1,2)};runs=[];old=int(classes.ravel()[0]);n=0
for q0 in classes.ravel():
 q=int(q0)
 if q!=old or n>=255:runs.extend([n,old]);old=q;n=0
 n+=1
runs.extend([n,old]);print('visual path classes',counts,'source-owned path raw',int(np.isin(owner,[1,2]).sum()),'valid source DTM cells',int((relative>0).sum()))
meta={'source':'Public PDOK BGT active exact half-paved/unpaved pedestrian and bridle path interiors CC0; AHN6 0.5m DTM CC BY 4.0, locally relative nearest public virtual coast axis datum used only as flatness guard; categorical visual material only, no absolute or relative source elevations shipped','boundsRD':[E0,N0,E1,N1],'stepM':step,'width':W,'height':H,'classCounts':counts,'routeGuardM':1.7,'sourceCorridorM':7,'sourceFlatnessGuardM':.25,'bgtSourceFiles':len(manifest),'bgtManifestSHA256':hashlib.sha256(json.dumps(sorted(manifest),separators=(',',':')).encode()).hexdigest(),'AHNSourceSHA256':hashlib.sha256(f.read_bytes()).hexdigest(),'transformErrors':errors}
p=root/'assets/simulated-coast-verge-path-source.mjs';p.write_text('// Derived categorical public source path mask, no source heights or geometry.\nexport const COAST_VERGE_PATH_META='+json.dumps(meta,separators=(',',':'))+';\nexport const COAST_VERGE_PATH_RLE='+json.dumps(base64.b64encode(bytes(runs)).decode())+';\n',encoding='utf-8');print(meta,p.stat().st_size)
