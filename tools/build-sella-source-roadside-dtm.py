import argparse,base64,hashlib,json,pathlib,collections
import numpy as np,rasterio,rasterio.features
from PIL import Image,ImageFilter
from rasterio.transform import from_origin
from shapely.geometry import LineString,shape,mapping,box
A=argparse.ArgumentParser();A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--road-axes',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();a.out.mkdir(parents=True,exist_ok=True)
O=[716527.4756763623,5155429.7860590685];SIDE=500;STEP=10;W=SIDE//STEP+1;SCALE=.1;DATUM=2000.;src=a.source_dir
files=sorted(set([*src.glob('bz-*-dtm.tif'),*[q for d in src.glob('bz-ring-*-2.5m') for q in d.glob('*.tif')]]));meta=[];bounds=[]
for f in files:
 with rasterio.open(f) as r:
  assert r.crs.to_epsg()==25832;B=r.bounds;bounds.append((f,B,r.res[0]));meta.append({'file':f.name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'bounds':[B.left,B.bottom,B.right,B.top],'resolution':r.res[0]})
axes=json.loads(a.road_axes.read_text());lines=[LineString([(x+O[0],O[1]-z) for x,z in ax]).simplify(1,preserve_topology=False) for ax in axes];corridors=[l.buffer(420,quad_segs=4) for l in lines]
# Candidate tiles intentionally source BZ coverage only; no PAT/CRS inference.
keys=[]
for e in range(int((O[0]-6660)//SIDE*SIDE),int((O[0]+6660)//SIDE*SIDE)+SIDE,SIDE):
 for n in range(int((O[1]-6660)//SIDE*SIDE),int((O[1]+6660)//SIDE*SIDE)+SIDE,SIDE):
  b=box(e,n,e+SIDE,n+SIDE)
  if any(c.intersects(b) for c in corridors) and any(B.left<=e+SIDE and B.right>=e and B.bottom<=n+SIDE and B.top>=n for _,B,_ in bounds):keys.append((e,n))
# Exact global grid coordinates deduplicate every shared tile node.
points=sorted(set((e+i*STEP,n+j*STEP) for e,n in keys for i in range(W) for j in range(W)));xy=np.array(points);vals=np.full(len(points),np.nan);res=np.full(len(points),999.);ids=np.full(len(points),-1)
for j,(f,B,rstep) in enumerate(bounds):
 idx=np.flatnonzero((xy[:,0]>B.left)&(xy[:,0]<B.right)&(xy[:,1]>B.bottom)&(xy[:,1]<B.top)&(rstep<res));
 if not len(idx):continue
 with rasterio.open(f) as r:
  # Vectorized nearest raster sample at exact 10m grid, source spacing2.5/0.5m.
  arr=r.read(1);ri,ci=rasterio.transform.rowcol(r.transform,xy[idx,0],xy[idx,1]);z=arr[np.asarray(ri),np.asarray(ci)];ok=np.isfinite(z)&(z!=r.nodata)&(z>500)&(z<3500);vals[idx[ok]]=z[ok];res[idx[ok]]=rstep;ids[idx[ok]]=j
print('candidate tiles',len(keys),'sample points',len(points),'valid',int(np.isfinite(vals).sum()),flush=True);pointId={q:i for i,q in enumerate(points)}
# Exact mapped objects and source land-use exclusions, no remote access.
protected={};srcMeta=[]
for f in [*sorted((src/'bz-ring-20km-official-land-buildings').glob('building-*.json')),*sorted((src/'bz-ring-20km-official-land-buildings').glob('landcover-*.json'))]:
 raw=f.read_bytes();d=json.loads(raw);found=0;building=f.name.startswith('building-')
 for q in d['features']:
  prop=q['properties'];c=prop.get('CODE')
  if not building and c not in [11120,11220,12000,13100,13300,14100,15100]:continue
  k=('building' if building else 'land',q.get('id',prop.get('ID')));g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if not g.is_empty and any(g.bounds[0]<=e+SIDE and g.bounds[2]>=e and g.bounds[1]<=n+SIDE and g.bounds[3]>=n for e,n in keys):
   if k not in protected or protected[k].area<g.area:protected[k]=g
   found+=1
 if found:srcMeta.append({'file':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'features':found})
print('protected official footprints/areas',len(protected),flush=True);tiles=[];missing=0
# Global raster once, conservative 10m dilation, then exact shared tile slice.
E0=min(e for e,n in keys);N0=min(n for e,n in keys);E1=max(e+SIDE for e,n in keys);N1=max(n+SIDE for e,n in keys)
M0=rasterio.features.rasterize([(mapping(x),1) for x in protected.values()],out_shape=((N1-N0)//STEP,(E1-E0)//STEP),transform=from_origin(E0,N1,STEP,STEP),fill=0,dtype=np.uint8,all_touched=True)
M0=(np.asarray(Image.fromarray(M0*255).filter(ImageFilter.MaxFilter(3)))>0).astype(np.uint8)
for e,n in keys:
 rows=np.array([[pointId[(e+i*STEP,n+SIDE-j*STEP)] for i in range(W)] for j in range(W)]);v=vals[rows];ok=np.isfinite(v);missing+=int((~ok).sum())
 if ok.sum()<W*W*.55:continue
 i=(e-E0)//STEP;j=(N1-n-SIDE)//STEP;M=M0[j:j+W-1,i:i+W-1]
 q=np.full((W,W),-32768,dtype='<i2');q[ok]=np.round((v[ok]-DATUM)/SCALE).astype('<i2');tiles.append({'bbox':[e,n,e+SIDE,n+SIDE],'validNodes':int(ok.sum()),'relativeHeights':base64.b64encode(q.tobytes()).decode(),'protectedMask':base64.b64encode(np.packbits(M.flatten(),bitorder='little').tobytes()).decode()})
source={'originEPSG25832':O,'tileSideM':SIDE,'tileWidth':W,'sampleStepM':STEP,'relativeScaleM':SCALE,'sourceDatumRemovedM':DATUM,'missingValue':-32768,'sourceFiles':[m for j,m in enumerate(meta) if j in set(ids[ids>=0])],'sourceProtectionFiles':srcMeta,'protectedFeatures':len(protected),'tileCount':len(tiles),'axisUnitM':.25,'canonicalAxes':[base64.b64encode(np.round(np.array(ax)*4).astype('<i2').tobytes()).decode() for ax in axes],'validUniqueNodes':int(np.isfinite(vals).sum()),'missingTileNodes':missing,'tiles':tiles};print({k:v for k,v in source.items() if k not in ['tiles','sourceFiles','sourceProtectionFiles','canonicalAxes']},flush=True);(a.out/'simulated-sella-roadside-source.mjs').write_text('// Official BZ DTM source-relative data, source datum removed; visual relative use only.\nexport const SELLA_ROADSIDE_SOURCE='+json.dumps(source,separators=(',',':'))+';\n',encoding='utf-8')
