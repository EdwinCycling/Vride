import json,pathlib,collections,hashlib,base64,struct
import numpy as np
import rasterio.features
from rasterio.transform import from_origin
from shapely.geometry import shape,box,LineString,mapping
from shapely.ops import unary_union
from PIL import Image,ImageFilter
import argparse
a=argparse.ArgumentParser();a.add_argument('--source-dir',type=pathlib.Path,required=True);a.add_argument('--road-axes',type=pathlib.Path,required=True);a.add_argument('--out',type=pathlib.Path,required=True);a=a.parse_args();p=a.source_dir;out=a.out;out.mkdir(parents=True,exist_ok=True);O=[716527.4756763623,5155429.7860590685];step=30;size=445;half=6660;terrain=box(O[0]-half-step/2,O[1]-half-step/2,O[0]+half+step/2,O[1]+half+step/2)
files=['bz-gardena-landuse.json','bz-sella-landuse.json','bz-campolongo-landuse.json','pat-pordoi-landcover-2017.json'];groups=collections.defaultdict(list);authorities=collections.defaultdict(list);seen={};meta=[];patBounds=None
for n in files:
 b=(p/n).read_bytes();d=json.loads(b);f=d['features'];count=collections.Counter();
 if not n.startswith('bz-'):patBounds=d['bounds']
 for q in f:
  prop=q['properties'];bz=n.startswith('bz-');cid=prop['ID'] if bz else prop['objectid'];code=prop['CODE'] if bz else prop['cod_cs'];key=('BZ' if bz else 'PAT',cid);k=({41000:'rock',42000:'scree',32300:'vegetated',31500:'vegetated',31400:'vegetated',32400:'vegetated',13100:'excluded',11220:'excluded',13300:'excluded'} if bz else {3320:'rock',3210:'vegetated',3100:'vegetated',3221:'vegetated',3222:'vegetated'}).get(code)
  if k is None:continue
  count[k]+=1
  if key in seen:
   assert seen[key]==code;continue
  seen[key]=code;g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if not g.is_empty:
   groups[k].append(g);authorities[('BZ' if bz else 'PAT',k)].append(g)
 meta.append({'file':n,'sha256':hashlib.sha256(b).hexdigest(),'features':len(f),'classes':dict(count)})
transform=from_origin(O[0]-half-step/2,O[1]+half+step/2,step,step)
def raster(gs,all_touched=False):return rasterio.features.rasterize([(mapping(g),1) for g in gs],out_shape=(size,size),transform=transform,fill=0,dtype=np.uint8,all_touched=all_touched).astype(bool)
print('source geometry groups', {k:len(v) for k,v in groups.items()},flush=True);ras={k:raster(v) for k,v in groups.items() if v};print('rasterized',flush=True);classes=np.stack([ras.get(k,np.zeros((size,size),dtype=bool)) for k in ['rock','scree','vegetated']]);conflict=classes.sum(axis=0)>1;known=(classes.sum(axis=0)==1)&~ras.get('excluded',False);classes &= known[None,:,:]
def blur(a,r):return np.array(Image.fromarray(a.astype(np.uint8)*255).filter(ImageFilter.GaussianBlur(radius=r)),dtype=np.float32)/255.
weights=np.stack([blur(a,0.9) for a in classes]);total=weights.sum(axis=0);weights/=np.maximum(total,.000001);confidence=np.clip((blur(known,1.3)-.45)/.55,0,1)*known
roads=json.loads(a.road_axes.read_text());roadline=[LineString([(x+O[0],O[1]-z) for x,z in ax]) for ax in roads];roadmask=raster(roadline,all_touched=True);protected=np.asarray(Image.fromarray(roadmask.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(5)))>0;allowed=~protected;roadAlpha=np.clip((blur(allowed,1.2)-.35)/.65,0,1)*allowed;alpha=confidence*roadAlpha
# The explicit southern PAT extract is rectangular. Taper only at its source
# crop edge, unless independently mapped by BZ. Keep true class boundaries.
patKnown=raster([g for (auth,k),gs in authorities.items() if auth=='PAT' and k!='excluded' for g in gs]);bzKnown=raster([g for (auth,k),gs in authorities.items() if auth=='BZ' and k!='excluded' for g in gs]);e,n=np.meshgrid(O[0]-half+step*np.arange(size),O[1]+half-step*np.arange(size));E0,N0,E1,N1=patBounds;patEdge=np.clip(np.minimum.reduce([e-E0,E1-e,n-N0,N1-n])/150.,0,1);patEdge=patEdge*patEdge*(3-2*patEdge);alpha*=np.where(patKnown&~bzKnown,patEdge,1.)
rgba=np.zeros((size,size,4),dtype=np.uint8);rgba[:,:,:3]=np.round(np.moveaxis(weights,0,-1)*255).astype(np.uint8);rgba[:,:,3]=np.round(alpha*255).astype(np.uint8);rgba[rgba[:,:,3]==0,:3]=0
flat=rgba.reshape(-1,4);b=bytearray();start=0
for i in range(1,len(flat)+1):
 if i==len(flat) or i-start>=65535 or not np.array_equal(flat[i],flat[start]):
  b.extend(struct.pack('<H',i-start));b.extend(bytes(flat[start]));start=i
stats={'grid':size,'stepM':step,'knownCells':int(known.sum()),'conflictCells':int(conflict.sum()),'activeCells':int((rgba[:,:,3]>0).sum()),'rockCells':int(classes[0].sum()),'screeCells':int(classes[1].sum()),'vegetatedCells':int(classes[2].sum()),'knownAreaKm2':float(known.sum()*step*step/1e6),'activeAreaKm2':float((rgba[:,:,3]>0).sum()*step*step/1e6),'rleBytes':len(b),'rawBytes':rgba.nbytes,'roadProtectionM':60,'patCropFeatherM':150,'sampleOriginLocal':[-half,-half],'sourceFiles':meta};print(json.dumps(stats,indent=2));(out/'mask-meta.json').write_text(json.dumps(stats,indent=2));(out/'sella-mask.rle').write_bytes(b);Image.fromarray(rgba).save(out/'sella-mask-preview.png');stats['sha256Rle']=hashlib.sha256(b).hexdigest();stats['rle']=base64.b64encode(b).decode();(out/'simulated-sella-landuse-source.mjs').write_text('// Adapted official BZ CC0 and PAT CC BY 4.0 land-use raster; see docs attribution.'+chr(10)+'export const SELLA_LANDUSE_SOURCE='+json.dumps(stats,separators=(',',':'))+';'+chr(10))
