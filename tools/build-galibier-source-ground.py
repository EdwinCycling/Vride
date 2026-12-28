"""Bounded source-backed Galibier ground sample; original 1m LiDAR tiles not distributed."""
import argparse,json,hashlib,base64,math,pathlib
import numpy as np
from shapely.geometry import shape,box,mapping
from rasterio.features import rasterize
from rasterio.transform import from_origin
p=argparse.ArgumentParser();p.add_argument('--tiles',type=pathlib.Path,required=True);p.add_argument('--ign',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
E0,N0,E1,N1=968200,6447400,968680,6448040;S=4;W=(E1-E0)//S+1;H=(N1-N0)//S+1;O=[954495.8,6459032.305];manifest=json.loads((a.tiles/'manifest.json').read_text());tilecache={};jobs=[];grid=np.full((H,W),np.nan,dtype=float)
def pixel(E,N):
 X,Y=math.floor(E/500)*500,math.floor(N/500)*500;f=f'ign-mnt-1m-{X}-{Y}.bil32'
 if f not in tilecache:
  path=a.tiles/f;m=next((r for r in manifest if r['file']==f),None)
  if not path.exists() or not m or 'sha256' not in m:tilecache[f]=None
  else:
   data=path.read_bytes();assert hashlib.sha256(data).hexdigest()==m['sha256'];tilecache[f]=np.frombuffer(data,dtype='<f4').reshape(500,500);jobs.append(m)
 b=tilecache[f];return np.nan if b is None else float(b[int(Y+500-N),int(E-X)])
for j in range(H):
 for i in range(W):
  E,N=E0+i*S,N1-j*S
  # Pixel centers on both sides of any tile seam; bilinear interpolation at integer coordinate.
  v=[pixel(E+e,N+n) for e in (-.5,.5) for n in (-.5,.5)]
  if np.isfinite(v).all():grid[j,i]=sum(v)/4
manifest2=json.loads((a.ign/'manifest.json').read_text());features=[];geoms=[];rect=box(E0,N0,E1,N1)
for name,buf in [('troncon_de_route',12),('batiment',18),('surface_hydrographique',18),('troncon_hydrographique',14),('construction_lineaire',10),('zone_de_vegetation',5)]:
 f='00-'+name+'.json';data=(a.ign/f).read_bytes();m=next(r for r in manifest2['jobs'] if r['file']==f);assert hashlib.sha256(data).hexdigest()==m['sha256'];n=0
 for row in json.loads(data)['features']:
  g=shape(row['geometry']);g=g if g.is_valid else g.buffer(0)
  if g.is_empty or not g.intersects(rect.buffer(buf)):continue
  geoms.append(g.buffer(buf));n+=1
 features.append({'file':f,'sha256':m['sha256'],'url':m['url'],'bufferM':buf,'features':n})
mask=rasterize([(mapping(g),1) for g in geoms],out_shape=(H-1,W-1),transform=from_origin(E0,N1,S,S),all_touched=True,fill=0,dtype=np.uint8).astype(bool);missing=~np.isfinite(grid);mask|=missing[:-1,:-1]|missing[1:,:-1]|missing[:-1,1:]|missing[1:,1:];raw=np.full(grid.shape,-32768,dtype='<i2');valid=~missing;raw[valid]=np.round((grid[valid]-2400)*100).astype('<i2');assert np.max(np.abs(raw[valid]*.01+2400-grid[valid]))<=.0051
source={'schema':'vride.galibier-source-ground.v1','originEPSG2154':O,'boundsEPSG2154':[E0,N0,E1,N1],'stepM':S,'width':W,'height':H,'baseM':2400,'scaleM':.01,'missing':-32768,'sourceLicense':'IGN LiDAR HD MNT / BD TOPO, Licence Ouverte v2.0','sourceJobs':jobs,'featureMasks':features,'finite':int(valid.sum()),'protectedCells':int(mask.sum()),'heightSha256':hashlib.sha256(raw.tobytes()).hexdigest(),'maskSha256':hashlib.sha256(np.packbits(mask.ravel(),bitorder='little').tobytes()).hexdigest(),'ground':base64.b64encode(raw.tobytes()).decode(),'mask':base64.b64encode(np.packbits(mask.ravel(),bitorder='little').tobytes()).decode()};a.out.write_text('// IGN LiDAR HD MNT, modeled terrain source; no original raster.\nexport const GALIBIER_GROUND=Object.freeze('+json.dumps(source,separators=(',',':'))+');\n');print({k:v for k,v in source.items() if k not in ('ground','mask','sourceJobs','featureMasks')},'tiles',len(jobs),'features',[(x['file'],x['features']) for x in features])
