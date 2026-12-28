"""Derive representative warm mineral yard class from public BGT + PDOK ortho.
No raw aerial image shipped; source class, source ownership and exact route guards.
Usage: python tools/build-coast-noordwijk-mineral-yard.py --bgt-cache ... --ortho-cache ...
"""
from pathlib import Path
import argparse,base64,collections,hashlib,json
import numpy as np
from PIL import Image
from shapely.geometry import shape,box,LineString,mapping
from shapely import transform as transform_shape
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin
A=argparse.ArgumentParser();A.add_argument('--bgt-cache',type=Path,required=True);A.add_argument('--ortho-cache',type=Path,required=True);a=A.parse_args()
root=Path(__file__).resolve().parents[1];E0,N0,E1,N1=89550,473300,90200,474000;W,H=325,350;step=2;roi=box(E0,N0,E1,N1);tx=from_origin(E0,N1,2,2)
projection=Transformer.from_crs(4326,28992,always_xy=True).transform
groups=collections.defaultdict(list);manifest=[];seen=set();errors=0
for f in a.bgt_cache.glob('*.json'):
 tile,typ,*_=f.stem.split('-');E,N=map(int,tile.split('_'))
 if E+1000<E0 or E>E1 or N+1000<N0 or N>N1 or typ not in ('onbegroeidterreindeel','pand','waterdeel','begroeidterreindeel','wegdeel','ondersteunendwegdeel'):continue
 raw=f.read_bytes();manifest.append((f.name,hashlib.sha256(raw).hexdigest()))
 for v in json.loads(raw)['features']:
  p=v['properties'];g=v.get('geometry')
  if p.get('status')!='bestaand' or p.get('termination_date') or p.get('eind_registratie') or p.get('relatieve_hoogteligging',0)!=0 or not g or g.get('type') not in ('Polygon','MultiPolygon'):continue
  key=v.get('id') or p.get('lokaal_id')
  if key in seen:continue
  category='yard' if typ=='onbegroeidterreindeel' and p.get('fysiek_voorkomen')=='erf' else 'exclude'
  try:
   geom=transform_shape(shape(g),projection,interleaved=False)
   if geom.intersects(roi):
    groups[category].append((mapping(geom.intersection(roi)),1));seen.add(key)
  except Exception:errors+=1
assert errors==0
yard=rasterize(groups['yard'],out_shape=(H,W),transform=tx,fill=0,dtype=np.uint8).astype(bool)
# Conservative all-touched mask excludes surveyed structures, water,
# vegetation and other explicitly-surveyed ground outside the erf class.
exclude=rasterize(groups['exclude'],out_shape=(H,W),transform=tx,fill=0,dtype=np.uint8,all_touched=True).astype(bool)
data=json.loads((root/'assets/simulated-routes/coast.json').read_text());axes=[]
for b in data['axes'].values():
 xy=np.frombuffer(base64.b64decode(b),'<i4').reshape(-1,2)/10
 xy[:,0]+=data['centerX'];xy[:,1]=-data['centerZ']-xy[:,1]
 line=LineString(xy).intersection(roi.buffer(20));
 if not line.is_empty:axes.append((mapping(line.buffer(10)),1))
guard=rasterize(axes,out_shape=(H,W),transform=tx,fill=0,dtype=np.uint8,all_touched=True).astype(bool)
current=(root/'assets/simulated-coast-noordwijk-ground-source.mjs').read_text()
orig=json.JSONDecoder().raw_decode(current.split('export const COAST_PROMENADE_RLE=',1)[1])[0]
packed=np.frombuffer(base64.b64decode(orig),dtype=np.uint8).reshape(-1,2);old=np.repeat(packed[:,1],packed[:,0]).reshape(H,W)
assert not np.any(old==2),'North ground green channel is currently unused; must not reinterpret cycle paving'
ortho=np.zeros((H,W),bool);records=[]
for E in range(E0//1000*1000,E1//1000*1000+1,1000):
 for N in range(N0//1000*1000,N1//1000*1000+1,1000):
  f=a.ortho_cache/(f'{E}_{N}.png')
  if not f.exists():continue
  raw=f.read_bytes();pixels=np.asarray(Image.open(f).convert('RGBA'),dtype=np.int16);assert pixels.shape==(250,250,4)
  r,g,b,alpha=(pixels[:,:,i] for i in range(4))
  # Source-derived categorical brightness/chroma gate; avoid dark shadows,
  # foliage, neutral white and isolated light spots. No source RGB is shipped.
  warm=(r>=210)&(g>=205)&(b>=185)&(r>=g-5)&(g-b>=12)&(r-b<=45)&(alpha>=245)
  pad=np.pad(warm,1);votes=sum(pad[i:i+250,j:j+250].astype(np.uint8) for i in range(3) for j in range(3))
  warm&=votes>=5
  rows=np.arange(H);cols=np.arange(W);ee=E0+2*cols+1;nn=N1-2*rows-1
  ii=np.flatnonzero((nn>N)&(nn<N+1000));jj=np.flatnonzero((ee>E)&(ee<E+1000))
  if not len(ii) or not len(jj):continue
  z=((N+1000-nn[ii])//4).astype(int);x=((ee[jj]-E)//4).astype(int)
  ortho[np.ix_(ii,jj)]=warm[np.ix_(z,x)]
  records.append({'boundsRD':[E,N,E+1000,N+1000],'sha256':hashlib.sha256(raw).hexdigest(),'sourcePixelM':4})
mask=yard&~exclude&~guard&(old==0)&ortho
assert mask.any() and not np.any(mask&(~yard|exclude|guard|(old>0)|~ortho))
vals=mask.astype(np.uint8).ravel().tolist();runs=[];prev=vals[0];count=0
for v in vals:
 if v!=prev or count>=255:runs.extend([count,prev]);prev=v;count=0
 count+=1
runs.extend([count,prev])
meta={'source':'Public PDOK active BGT exact erf polygons (CC0), official PDOK 2025_ortho25 (CC BY 4.0) categorical warm mineral class only; representative finish, not surveyed material or public access','boundsRD':[E0,N0,E1,N1],'stepM':2,'width':W,'height':H,'classCount':int(mask.sum()),'yardCells':int(yard.sum()),'excludedCells':int(exclude.sum()),'routeGuardM':10,'guardCells':int(guard.sum()),'existingPavingCells':int((old>0).sum()),'bgtSourceFiles':len(manifest),'bgtManifestSHA256':hashlib.sha256(json.dumps(sorted(manifest),separators=(',',':')).encode()).hexdigest(),'orthoTiles':records,'transformErrors':errors}
out=root/'assets/simulated-coast-noordwijk-mineral-yard-source.mjs';out.write_text('// Derived categorical public source mask, no raw source imagery or geometry.\nexport const COAST_NOORDWIJK_MINERAL_YARD_META='+json.dumps(meta,separators=(',',':'))+';\nexport const COAST_NOORDWIJK_MINERAL_YARD_RLE='+json.dumps(base64.b64encode(bytes(runs)).decode())+';\n',encoding='utf-8')
print(meta,'size',out.stat().st_size)
