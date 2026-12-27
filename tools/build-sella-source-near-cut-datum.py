"""Build bounded BZ CC0 source-adjacent DTM data, exact open road links only.
Source heights reduced by a constant datum; runtime uses cross-road differences.
Reads only already-authorized local source files. No road axis/ride elevation output.
"""
import argparse,base64,hashlib,json,pathlib
import numpy as np,rasterio,rasterio.features
from rasterio.transform import from_origin
from PIL import Image,ImageFilter
from shapely.geometry import shape,box,mapping
from shapely.ops import unary_union
A=argparse.ArgumentParser();A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();src=a.source_dir
O=[716527.4756763623,5155429.7860590685];SIDE=250;STEP=5;W=SIDE//STEP+1;SCALE=.05;DATUM=2000.;IDS={723686,734966}
transport=src/'bz-sella-transport-rendering-source.json';bridgefile=src/'bz-sella-Infrastructures-RoadBridges.json';data=json.loads(transport.read_text());selected=[];other=[];proof=[]
for q in data['features']:
 p=q['properties'];g=shape(q['geometry']);i=p['ID']
 if i in IDS:
  assert p['LOCATION']==-1 and p['SURFACE']==4 and p['STATUS']==5 and p['CATEGORY']=='SS' and p['ACRONYM']=='SS.243';assert p['Z_LEVEL']==.07
  selected.append(g);proof.append({'id':i,'road':p['ACRONYM'],'lengthM':g.length,'sourceOpenLocation':p['LOCATION'],'sourceSurface':p['SURFACE'],'sourceStatus':p['STATUS']})
 else:other.append(g)
assert {q['id'] for q in proof}==IDS
axis=unary_union(selected);domain=axis.buffer(120,quad_segs=8);bounds=domain.bounds
keys=[(e,n)for e in range(int(bounds[0]//SIDE*SIDE),int(bounds[2]//SIDE*SIDE)+SIDE,SIDE)for n in range(int(bounds[1]//SIDE*SIDE),int(bounds[3]//SIDE*SIDE)+SIDE,SIDE)if domain.intersects(box(e,n,e+SIDE,n+SIDE))]
points=sorted(set((e+i*STEP,n+j*STEP)for e,n in keys for i in range(W)for j in range(W)));xy=np.array(points);vals=np.full(len(points),np.nan);res=np.full(len(points),999.);ids=np.full(len(points),-1)
files=sorted(set([*src.glob('bz-*-dtm.tif'),*[q for d in src.glob('bz-ring-*-2.5m')for q in d.glob('*.tif')]]));meta=[]
for j,f in enumerate(files):
 with rasterio.open(f)as r:
  assert r.crs.to_epsg()==25832;B=r.bounds;step=r.res[0];meta.append({'file':f.name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'resolutionM':step,'bounds':list(B)})
  idx=np.flatnonzero((xy[:,0]>B.left)&(xy[:,0]<B.right)&(xy[:,1]>B.bottom)&(xy[:,1]<B.top)&(step<res));
  if not len(idx):continue
  # Bilinear source cell-centre interpolation, not nearest raster quantization.
  arr=r.read(1);u=(xy[idx,0]-B.left)/step-.5;v=(B.top-xy[idx,1])/step-.5;c=np.floor(u).astype(int);rr=np.floor(v).astype(int);inside=(c>=0)&(c<arr.shape[1]-1)&(rr>=0)&(rr<arr.shape[0]-1);idx=idx[inside];u=u[inside]-c[inside];v=v[inside]-rr[inside];c=c[inside];rr=rr[inside];quad=np.stack([arr[rr,c],arr[rr,c+1],arr[rr+1,c],arr[rr+1,c+1]],axis=1);ok=np.all(np.isfinite(quad)&(quad!=r.nodata)&(quad>500)&(quad<3500),axis=1);z=(quad[:,0]*(1-u)+quad[:,1]*u)*(1-v)+(quad[:,2]*(1-u)+quad[:,3]*u)*v;vals[idx[ok]]=z[ok];res[idx[ok]]=step;ids[idx[ok]]=j
# Protected source objects, excluded non-ground landuse; road-associated spaces
# 13100 intentionally allowed only near the two separately proven open links.
allow={};blocked={};srcMeta=[]
for f in [*sorted((src/'bz-ring-20km-official-land-buildings').glob('building-*.json')),*sorted((src/'bz-ring-20km-official-land-buildings').glob('landcover-*.json'))]:
 raw=f.read_bytes();d=json.loads(raw);found=0;building=f.name.startswith('building-')
 for q in d['features']:
  g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if g.is_empty or not g.intersects(domain):continue
  p=q['properties'];k=(building,q.get('id',p.get('ID')));c=p.get('CODE');target=blocked if building or c in [11120,11220,12000,13300,14100,15100,51000,52000,53000,61000] or c is None else allow
  if k not in target or target[k].area<g.area:target[k]=g
  found+=1
 if found:srcMeta.append({'file':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'features':found})
assert allow and blocked
# Other links, bridges and any junctions protect actual source and unmodeled traffic;
# source safety margin 14m other roads, 45m mapped bridge footprint.
other=[g.buffer(14)for g in other if g.distance(domain)<14]
bridges=[shape(q['geometry']).buffer(45)for q in json.loads(bridgefile.read_text())['features']if shape(q['geometry']).distance(domain)<45]
ob=[g.buffer(10)for g in blocked.values()]+other+bridges
E0=min(e for e,n in keys);N0=min(n for e,n in keys);E1=max(e+SIDE for e,n in keys);N1=max(n+SIDE for e,n in keys);sz=((N1-N0)//STEP,(E1-E0)//STEP);transform=from_origin(E0,N1,STEP,STEP)
def raster(gs):return rasterio.features.rasterize([(mapping(x),1)for x in gs],out_shape=sz,transform=transform,fill=0,dtype=np.uint8,all_touched=True).astype(bool) if gs else np.zeros(sz,dtype=bool)
allowed=raster(list(allow.values()));prohibited=raster(ob);prohibited=np.array(Image.fromarray(prohibited.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(3)))>0;domainMask=raster([domain]);eligible=allowed&domainMask&~prohibited
# Nearest canonical real open source link must lie within 4m of virtual axis
# at runtime; source link coordinate lines retained compressed without z.
def encode(g):return base64.b64encode(np.round((np.array(g.coords)-np.array(O))*10).astype('<i4').tobytes()).decode()
pointId={q:i for i,q in enumerate(points)};tiles=[]
for e,n in keys:
 q=np.full((W,W),-32768,dtype='<i2');v=np.array([vals[pointId[(e+i*STEP,n+(W-1-j)*STEP)]]for j in range(W)for i in range(W)]).reshape((W,W));ok=np.isfinite(v);q[ok]=np.round((v[ok]-DATUM)/SCALE).astype('<i2');r=(N1-n-SIDE)//STEP;c=(e-E0)//STEP;m=eligible[r:r+W-1,c:c+W-1];tiles.append({'bbox':[e,n,e+SIDE,n+SIDE],'validNodes':int(ok.sum()),'relativeHeights':base64.b64encode(q.tobytes()).decode(),'eligibleMask':base64.b64encode(np.packbits(m.flatten(),bitorder='little').tobytes()).decode()})
out={'originEPSG25832':O,'tileSideM':SIDE,'tileWidth':W,'sampleStepM':STEP,'relativeScaleM':SCALE,'sourceDatumRemovedM':DATUM,'missingValue':-32768,'sourceFiles':[m for j,m in enumerate(meta)if j in set(ids[ids>=0])],'sourceProtectionFiles':srcMeta,'transportSha256':hashlib.sha256(transport.read_bytes()).hexdigest(),'bridgeSha256':hashlib.sha256(bridgefile.read_bytes()).hexdigest(),'openRoadLinks':proof,'linkCoordinates':[encode(g)for g in selected],'tileCount':len(tiles),'eligibleCells':int(eligible.sum()),'validUniqueNodes':int(np.isfinite(vals).sum()),'blockedLandFeatures':len(blocked),'otherLinksProtected':len(other),'bridgesProtected':len(bridges),'tiles':tiles}
a.out.write_text('// Official BZ CC0 near open-road terrain, source datum removed, no virtual-road height.\nexport const SELLA_NEAR_CUT_DATUM_SOURCE='+json.dumps(out,separators=(',',':'))+';\n',encoding='utf-8');print({k:v for k,v in out.items()if k not in ['tiles','sourceFiles','sourceProtectionFiles','linkCoordinates']})

