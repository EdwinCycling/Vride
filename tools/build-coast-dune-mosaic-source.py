"""Public categorical coastal dune ground finish. No source RGB is shipped.
PDOK BGT CC0 exact 2m full-cell ownership and 2025 RGB CC BY 4.0 4m colour proxies.
"""
from pathlib import Path
import argparse,base64,json,hashlib,collections
import numpy as np
from PIL import Image
from shapely.geometry import LineString,box,mapping,shape
from shapely import transform as transform_shape
from shapely.ops import unary_union
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin
A=argparse.ArgumentParser();A.add_argument('--ortho-cache',type=Path,required=True);A.add_argument('--bgt-cache',type=Path,required=True);a=A.parse_args()
root=Path(__file__).resolve().parents[1]; E0,N0,E1,N1=75440,454520,75940,455160;step=2;W=(E1-E0)//step;H=(N1-N0)//step;roi=box(E0,N0,E1,N1);trans=from_origin(E0,N1,step,step)
projection=Transformer.from_crs(4326,28992,always_xy=True).transform
groups=collections.defaultdict(list);manifest=[];seen=set();errors=0
for f in a.bgt_cache.glob('*.json'):
 tile,typ,*_=f.stem.split('-');E,N=map(int,tile.split('_'))
 if E+1000<E0 or E>E1 or N+1000<N0 or N>N1 or typ not in ('begroeidterreindeel','onbegroeidterreindeel','pand','waterdeel','wegdeel','ondersteunendwegdeel'):continue
 raw=f.read_bytes();manifest.append((f.name,hashlib.sha256(raw).hexdigest()))
 for feat in json.loads(raw)['features']:
  pp=feat['properties'];g=feat.get('geometry')
  if pp.get('status')!='bestaand' or pp.get('termination_date') or pp.get('eind_registratie') or pp.get('relatieve_hoogteligging',0)!=0 or not g or g.get('type') not in ('Polygon','MultiPolygon'):continue
  key=(typ,feat.get('id') or pp.get('lokaal_id'))
  if key in seen:continue
  cat='exclude';fys=pp.get('fysiek_voorkomen');plus=pp.get('plus_fysiek_voorkomen')
  if typ=='begroeidterreindeel' and fys=='duin':cat='closed' if plus=='gesloten duinvegetatie' else 'open'
  if typ=='onbegroeidterreindeel' and (fys=='zand' or plus=='zand'):cat='sand'
  try:
   geom=transform_shape(shape(g),projection,interleaved=False)
   if geom.intersects(roi):groups[cat].append(geom.intersection(roi));seen.add(key)
  except Exception:errors+=1
assert errors==0
shape0=(H,W)
def raster(g,all_touched=False):return rasterize(g,out_shape=shape0,transform=trans,fill=0,dtype=np.uint8,all_touched=all_touched).astype(bool)
owner=np.zeros(shape0,np.uint8)
for cls,cat in [(1,'sand'),(2,'open'),(3,'closed')]:
 if groups[cat]:owner[raster([(mapping(unary_union(groups[cat]).buffer(-step/2*2**.5)),1)])]=cls
excluded=raster([(mapping(g),1) for g in groups['exclude']],True)
data=json.loads((root/'assets/simulated-routes/coast.json').read_text());guard=[]
for raw in data['axes'].values():
 xy=np.frombuffer(base64.b64decode(raw),'<i4').reshape(-1,2)/10;xy[:,0]+=data['centerX'];xy[:,1]=-data['centerZ']-xy[:,1]
 line=LineString(xy).intersection(roi.buffer(15))
 if not line.is_empty:guard.append((mapping(line.buffer(6)),1))
protected=raster(guard,True)
green=np.zeros(shape0,bool);warm=np.zeros(shape0,bool);records=[]
for E in range(E0//1000*1000,E1//1000*1000+1,1000):
 for N in range(N0//1000*1000,N1//1000*1000+1,1000):
  f=a.ortho_cache/(f'{E}_{N}.png')
  if not f.exists():continue
  raw=f.read_bytes();pixels=np.asarray(Image.open(f).convert('RGBA'),dtype=np.int16);assert pixels.shape==(250,250,4)
  r,g,b,alpha=(pixels[:,:,i] for i in range(4));veg=(g>=r-4)&(g-b>=12)&(g>=75)&(g<=205)&(alpha>=245)
  pale=(r>=165)&(g>=155)&(b>=115)&(r>=g-5)&(g-b>=6)&(g-b<=56)&(r-b<=76)&(r<=245)&(alpha>=245)
  def supported(v):
   pad=np.pad(v,1);neighbor=sum(pad[i:i+250,j:j+250].astype(np.uint8) for i in range(3) for j in range(3));return v&(neighbor>=4)
  veg=supported(veg);pale=supported(pale)&~veg
  rows=np.arange(H);cols=np.arange(W);ee=E0+step*cols+step/2;nn=N1-step*rows-step/2;ii=np.flatnonzero((nn>N)&(nn<N+1000));jj=np.flatnonzero((ee>E)&(ee<E+1000))
  if not len(ii) or not len(jj):continue
  z=((N+1000-nn[ii])//4).astype(int);x=((ee[jj]-E)//4).astype(int);green[np.ix_(ii,jj)]=veg[np.ix_(z,x)];warm[np.ix_(ii,jj)]=pale[np.ix_(z,x)]
  records.append({'boundsRD':[E,N,E+1000,N+1000],'sha256':hashlib.sha256(raw).hexdigest(),'sourcePixelM':4})
valid=(owner>0)&~excluded&~protected
# Bare sand requires agreement: exact BGT bare sand plus warm proxy, or open dune
# with observed warm exposed area. Closed dune never receives bare finish.
classes=np.zeros(shape0,np.uint8);classes[valid&((owner==1)|(owner==2))&warm]=1;classes[valid&(owner==2)&green]=2;classes[valid&(owner==3)&green]=3
assert np.any(classes>0) and not np.any((classes>0)&(~valid|excluded|protected)) and not np.any((classes==1)&(owner==3))
print('ownership',collections.Counter(owner.ravel()),'valid',valid.sum(),'veg',green.sum(),'warm',warm.sum(),'class',collections.Counter(classes.ravel()))
vals=classes.ravel().tolist();runs=[];prev=vals[0];count=0
for v in vals:
 if v!=prev or count>=255:runs.extend([count,prev]);prev=v;count=0
 count+=1
runs.extend([count,prev])
meta={'source':'Public PDOK BGT exact sand/open/closed dune polygon interiors (CC0), 2025_ortho25 (CC BY 4.0) categorical warm mineral and vegetation proxy only; representative ground finish, no raw aerial image or surveyed vegetation','boundsRD':[E0,N0,E1,N1],'stepM':step,'width':W,'height':H,'classCounts':{str(i):int((classes==i).sum()) for i in range(1,4)},'routeGuardM':6,'bgtExactSourceFiles':len(manifest),'bgtExactManifestSHA256':hashlib.sha256(json.dumps(sorted(manifest),separators=(',',':')).encode()).hexdigest(),'transformErrors':errors,'orthoTiles':records}
out=root/'assets/simulated-coast-dune-mosaic-source.mjs';out.write_text('// Derived categorical public source mask, no source RGB or geometry.\nexport const COAST_DUNE_MOSAIC_META='+json.dumps(meta,separators=(',',':'))+';\nexport const COAST_DUNE_MOSAIC_RLE='+json.dumps(base64.b64encode(bytes(runs)).decode())+';\n',encoding='utf-8');print(meta,'size',out.stat().st_size)
# Local categorical audit map, not shipping source imagery.
colors=np.array([[45,45,45],[216,188,135],[141,152,91],[75,113,59]],np.uint8);Image.fromarray(colors[classes]).save(root/'qa-dune-mosaic-class-map.png')
