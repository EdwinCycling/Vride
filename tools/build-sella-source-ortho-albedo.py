"""Derived georeferenced low-frequency source ground albedo from official BZ 2023 WMS.
CC BY4.0 attribution. No raw photos, roads or building textures; known source classes only.
"""
import argparse,base64,hashlib,json,math,pathlib,collections
import numpy as np,rasterio.features
from rasterio.transform import from_origin
from PIL import Image,ImageFilter
from shapely.geometry import shape,box,LineString,MultiLineString,mapping
A=argparse.ArgumentParser();A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--road-axes',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();a.out.mkdir(parents=True,exist_ok=True)
O=[716527.4756763623,5155429.7860590685];STEP=12;RAW=4;E0=math.floor((O[0]-6660)/STEP)*STEP;E1=math.ceil((O[0]+6660)/STEP)*STEP;N0=math.ceil((O[1]+6660)/STEP)*STEP;N1=math.floor((O[1]-6660)/STEP)*STEP;nx=(E1-E0)//STEP;nz=(N0-N1)//STEP;ext=box(E0,N1,E1,N0);tr=from_origin(E0,N0,STEP,STEP)
mosaic=np.zeros((nz*3,nx*3,4),dtype=np.uint8);tileMeta=[]
for folder in ['bz-ring-far-expansion-ortho2023-4m','bz-ring-west-far-expansion-ortho2023-4m','bz-ring-20km-ortho2023-1m']:
 for f in sorted((a.source_dir/folder).glob('*.png')):
  E,N=map(int,f.stem.split('-'));x=(E-E0)//RAW;y=(N0-N-1000)//RAW;xa=max(0,x);ya=max(0,y);xb=min(nx*3,x+250);yb=min(nz*3,y+250)
  if xb<=xa or yb<=ya:continue
  with Image.open(f) as im:
   assert im.size in [(1000,1000),(250,250)];rawSize=im.width;tile=np.asarray(im.convert('RGBA').resize((250,250),Image.Resampling.BOX));tile=tile[ya-y:yb-y,xa-x:xb-x];part=mosaic[ya:yb,xa:xb];present=tile[:,:,3]>245;part[present]=tile[present]
  tileMeta.append({'file':folder+'/'+f.name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'bounds':[E,N,E+1000,N+1000],'requestedSourceResolutionM':1000/rawSize,'validResampledPixels':int(present.sum())})
print('ortho tiles',len(tileMeta),'valid 4m samples',int((mosaic[:,:,3]>245).sum()),flush=True)
rgb=mosaic[:,:,:3].astype(np.float32).reshape(nz,3,nx,3,3).mean(axis=(1,3))/255;valid=mosaic[:,:,3].reshape(nz,3,nx,3).min(axis=(1,3))>245;del mosaic
# Official known land-cover classes. Unmapped and conflicting polygons stay absent.
codeMap={32300:'grass',32400:'grass',21000:'field',31500:'forest',31400:'scrub',31600:'scrub',41000:'rock',42000:'scree'};names=['grass','field','forest','scrub','rock','scree'];known={};meta=[];sourceFiles=[a.source_dir/n for n in ('bz-gardena-landuse.json','bz-sella-landuse.json','bz-campolongo-landuse.json')]+sorted((a.source_dir/'bz-ring-20km-official-land-buildings').glob('landcover-*.json'))
for f in sourceFiles:
 raw=f.read_bytes();used=0
 for q in json.loads(raw)['features']:
  prop=q['properties'];c=prop['CODE'];i=prop['ID'];g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if g.is_empty or not g.intersects(ext):continue
  if i in known:assert known[i][0]==c
  if i not in known or g.area>known[i][1].area:known[i]=(c,g)
  used+=1
 if used:meta.append({'file':f.relative_to(a.source_dir).as_posix(),'sha256':hashlib.sha256(raw).hexdigest(),'features':used})
def raster(gs,all_touched=False):return rasterio.features.rasterize([(mapping(g),1) for g in gs if not g.is_empty],out_shape=(nz,nx),transform=tr,fill=0,dtype=np.uint8,all_touched=all_touched).astype(bool)
classes=np.stack([raster([g for c,g in known.values() if codeMap.get(c)==name]) for name in names]);other=raster([g.buffer(12) for c,g in known.values() if c not in codeMap],True);conflict=classes.sum(axis=0)>1
# All mapped buildings and all source route road surfaces/near cut protected.
bs=[];buildingMeta=[]
for f in sorted((a.source_dir/'bz-ring-20km-official-land-buildings').glob('building-*.json')):
 raw=f.read_bytes();used=0
 for q in json.loads(raw)['features']:
  g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if not g.is_empty and g.intersects(ext):bs.append(g.buffer(18));used+=1
 if used:buildingMeta.append({'file':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'features':used})
axes=json.loads(a.road_axes.read_text());road=MultiLineString([LineString([(x+O[0],O[1]-z) for x,z in v]).simplify(.8,preserve_topology=False) for v in axes]);protected=raster([road.buffer(78,quad_segs=4)],True)|raster(bs,True)|other;mask=valid&(classes.sum(axis=0)==1)&~protected;classes&=mask[None,:,:]
# Source photographs are not material reflectance. Remove global exposure and
# deep cast-shadow bias per source class, preserve measured spatial color and
# contrast. Original near grass/rock texture and vertex shading remain in shader.
luma=rgb@np.array([.2126,.7152,.0722]);albedo=np.zeros_like(rgb);confidence=np.zeros((nz,nx),dtype=np.float32);targets={'grass':.52,'field':.50,'forest':.38,'scrub':.45,'rock':.56,'scree':.54};classStats={}
for i,name in enumerate(names):
 m=classes[i];lv=luma[m];assert len(lv)>10,name;p05,p15,p35,med,p90,p97=np.quantile(lv,[.05,.15,.35,.5,.9,.97]);ratio=lv/max(med,.01);lift=np.where(ratio<.78,.78+(ratio-.78)*.30,ratio);photoChroma=rgb[m]/np.maximum(lv[:,None],.03);mid=(lv>=p35)&(lv<=p90);classChroma=np.median(photoChroma[mid],axis=0);shadowBlend=np.clip((ratio-.55)/.38,0,1);shadowBlend=shadowBlend*shadowBlend*(3-2*shadowBlend);chroma=classChroma*(1-shadowBlend[:,None])+photoChroma*shadowBlend[:,None];blueCast=(photoChroma[:,2]>photoChroma[:,0]*1.12)&(ratio<.80);
 if name in ('rock','scree'):
  lift=np.where(blueCast,np.maximum(lift,.88),lift);chroma=np.where(blueCast[:,None],classChroma,chroma);chroma=np.clip(chroma,.83,1.17)
 else:chroma=np.clip(chroma,.45,1.48)
 lift=np.clip(lift,.66,1.52 if name in ('rock','scree') else 1.32);targetLum=targets[name]*lift;chroma=.90*chroma+.10;albedo[m]=np.clip(targetLum[:,None]*chroma,0,1)
 shadow=np.clip((lv-max(.04,p05*.75))/max(.05,p35-p05*.75),.58,1)*np.clip(lv/.065,0,1);bright=np.clip((1.-lv)/.12,.35,1);weight=(.80 if name in ('forest','scrub') else .94)*shadow*bright;confidence[m]=weight;classStats[name]={'cells':int(m.sum()),'sourceLumaMedian':round(float(med),4),'sourceLumaP05':round(float(p05),4),'sourceLumaP97':round(float(p97),4),'targetLumaMedian':targets[name],'sourceRgbMedian':np.round(np.median(rgb[m],axis=0)*255).astype(int).tolist(),'derivedRgbMedian':np.round(np.median(albedo[m],axis=0)*255).astype(int).tolist()}
# Feather into the exact existing terrain on source gaps, protected sites and
# image coverage edges; never extend classified source color outside known cells.
def blur(v,r):return np.asarray(Image.fromarray(np.round(np.clip(v,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=r)),dtype=np.float32)/255.
edge=np.clip((blur(mask.astype(float),2.2)-.35)/.65,0,1)*mask;coverageEdge=np.clip((blur(valid.astype(float),7.)-.45)/.55,0,1)*valid;alpha=edge*coverageEdge*confidence
# Zero-alpha surrounding color uses a weighted neighboring source color to avoid
# black filtering halos, but is not enabled outside the actual mask.
for c in range(3):
 num=blur(albedo[:,:,c]*mask,1.2);den=blur(mask.astype(float),1.2);albedo[:,:,c]=np.where(mask,albedo[:,:,c],np.where(den>.005,num/np.maximum(den,.005),.45))
rgba=np.zeros((nz,nx,4),dtype=np.uint8);rgba[:,:,:3]=np.round(np.clip(albedo,0,1)*255).astype(np.uint8);rgba[:,:,3]=np.round(alpha*255).astype(np.uint8);assert not rgba[protected,3].any() and not rgba[~valid,3].any() and not rgba[conflict,3].any();out=a.out/'simulated-sella-ortho-albedo.png';Image.fromarray(rgba).save(out,optimize=True);stats={'schema':'vride.sella-bz-ortho-albedo.v1','sourceURL':'https://data.civis.bz.it/it/dataset/ortofoto-2023','attribution':'Provincia Autonoma di Bolzano - Alto Adige, Ortofoto 2023, CC BY 4.0; adapted averaged and exposure-normalized terrain color, masked/modified by vRide','licenseURL':'https://creativecommons.org/licenses/by/4.0/','originEPSG25832':O,'originLocalEdge':[E0-O[0],O[1]-N0],'stepM':STEP,'nx':nx,'nz':nz,'orthoTiles':tileMeta,'landuseFiles':meta,'buildingFiles':buildingMeta,'knownCells':int(mask.sum()),'activeCells':int((rgba[:,:,3]>0).sum()),'protectedCells':int(protected.sum()),'conflictCells':int(conflict.sum()),'knownAreaKm2':float(mask.sum()*STEP*STEP/1e6),'activeAreaKm2':float((rgba[:,:,3]>0).sum()*STEP*STEP/1e6),'nativeRoadProtectionM':78,'sourceTileGapFeatherSigmaM':84,'classStats':classStats,'imageSha256':hashlib.sha256(out.read_bytes()).hexdigest(),'rgbaSha256':hashlib.sha256(rgba.tobytes()).hexdigest(),'imageBytes':out.stat().st_size};(a.out/'simulated-sella-ortho-albedo-source.mjs').write_text('// Official BZ 2023 orthophoto derived averaged terrain albedo metadata, CC BY 4.0.\nexport const SELLA_ORTHO_ALBEDO=Object.freeze('+json.dumps(stats,separators=(',',':'))+');\n',encoding='utf-8');print(json.dumps({k:v for k,v in stats.items() if k not in ('orthoTiles','landuseFiles','buildingFiles')},indent=2),flush=True)
