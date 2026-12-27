"""Reduce public ESA WorldCover 2021 v200 and bounded IGN vegetation into visual ground cover only."""
import argparse,base64,hashlib,json,pathlib,collections,struct
import numpy as np
from PIL import Image,ImageFilter
def blur(a,r):return np.array(Image.fromarray(a.astype(np.uint8)*255).filter(ImageFilter.GaussianBlur(radius=r)),dtype=np.float32)/255.
from rasterio.features import rasterize
from rasterio.transform import from_origin
from shapely.geometry import shape,LineString,mapping
from shapely import make_valid
p=argparse.ArgumentParser();p.add_argument('--worldcover-dir',type=pathlib.Path,required=True);p.add_argument('--ign-dir',type=pathlib.Path,required=True);p.add_argument('--road-axes',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();meta=json.loads((a.worldcover_dir/'source-meta.json').read_text());raw=np.load(a.worldcover_dir/'worldcover30m.npy');O=meta['originEPSG2154'];step=meta['step'];half=meta['half'];n=meta['size'];assert O==[954495.8,6459032.305] and raw.shape==(n,n) and step==30
transform=from_origin(O[0]-half-step/2,O[1]+half+step/2,step,step)
def raster(g,touched=False):return rasterize([(mapping(x),1) for x in g if not x.is_empty],out_shape=raw.shape,transform=transform,fill=0,dtype=np.uint8,all_touched=touched).astype(bool) if g else np.zeros(raw.shape,dtype=bool)
axes=json.loads(a.road_axes.read_text());assert len(axes)==14;lines=[LineString([(x+O[0],O[1]-z) for x,z in l]).simplify(.3) for l in axes];protected=raster([x.buffer(90) for x in lines],True);corridor=raster([x.buffer(5000) for x in lines]);nearAllowed=raster([x.buffer(150) for x in lines],True)
# Preserve mapped water, buildings, bare built areas/crops and source snow; NEVER infer unknown as grass.
exclude=np.isin(raw,[0,40,50,70,80,90,95]);exclude=np.array(Image.fromarray(exclude.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(3)))>0
ign=json.loads((a.ign_dir/'manifest.json').read_text());groups=collections.defaultdict(list);seen=set();jobs=[]
for j in ign['jobs']:
 if j['type'] not in ['zone_de_vegetation','batiment','surface_hydrographique','troncon_hydrographique','troncon_de_route']:continue
 data=(a.ign_dir/j['file']).read_bytes();assert hashlib.sha256(data).hexdigest()==j['sha256'];x=json.loads(data);assert x['numberMatched']==x['numberReturned']==len(x['features']);jobs.append(j)
 for f in x['features']:
  q=f['properties'];key=(j['type'],q.get('cleabs') or f['id']);
  if key in seen:continue
  seen.add(key);g=make_valid(shape(f['geometry']));kind=q.get('nature','')
  if j['type']=='zone_de_vegetation':
   if kind=='Lande ligneuse':groups['heath'].append(g)
   elif kind.startswith('Forêt') or kind=='Bois':groups['forest'].append(g)
  elif j['type']=='batiment':groups['protected'].append(g.buffer(10))
  else:groups['protected'].append(g.buffer(10))
forest=raster(groups['forest']);heath=raster(groups['heath']);ignProtected=raster(groups['protected'],True);exclude|=ignProtected
# Source vegetation wins within actual mapped polygons. Tree class and woody heath
# influence material only, never tree placement, height, density or source canopy.
classes=np.stack([raw==60,raw==30,np.isin(raw,[10,20]),raw==100]);ignVeg=(forest|heath)&~exclude;classes[:,ignVeg]=False;classes[2,ignVeg]=True
known=(classes.sum(axis=0)==1)&~exclude&~protected&corridor;classes &=known[None,:,:]
# Four channels are premultiplied weights, not a conventional RGBA color.
# Feather source and corridor edges; zero mask at roads, water, built/snow.
weights=np.stack([blur(x,1.) for x in classes]);total=weights.sum(axis=0);weights/=np.maximum(total,.000001)
confidence=np.clip((blur(known,1.25)-.25)/.75,0,1)*known
fade=np.clip((blur(corridor,15)-.38)/.62,0,1)*corridor;near=np.clip((blur(~nearAllowed,2)-.12)/.88,0,1)*(~protected);alpha=confidence*fade*near
rgba=np.round(np.moveaxis(weights,0,-1)*alpha[:,:,None]*15).astype(np.uint16);flat=(rgba[:,:,0]|(rgba[:,:,1]<<4)|(rgba[:,:,2]<<8)|(rgba[:,:,3]<<12)).reshape(-1);b=bytearray();start=0
for i in range(1,len(flat)+1):
 if i==len(flat) or i-start>=65535 or flat[i]!=flat[start]:b.extend(struct.pack('<HH',i-start,int(flat[start])));start=i
stats={'grid':n,'stepM':step,'sampleOriginLocal':[-half,-half],'originEPSG2154':O,'knownCells':int(known.sum()),'activeCells':int((flat>0).sum()),'knownAreaKm2':float(known.sum()*step*step/1e6),'activeAreaKm2':float((flat>0).sum()*step*step/1e6),'bareCells':int(classes[0].sum()),'grassCells':int(classes[1].sum()),'woodyCells':int(classes[2].sum()),'mossCells':int(classes[3].sum()),'ignForestCells':int((forest&known).sum()),'ignHeathCells':int((heath&known).sum()),'protectedRoadCells':int(protected.sum()),'protectedRoadM':90,'sourceYear':2021,'sourceProduct':'ESA WorldCover v200 10m, derived to30m EPSG2154; IGN BD TOPO woody/forest overrides','sourceLicense':'CC BY 4.0; IGN Licence Ouverte 2.0','sourceURL':meta['sourceURL'],'sourceTiles':meta['tiles'],'ignSourceJobs':jobs,'sourceGridSHA256':hashlib.sha256(raw.tobytes()).hexdigest(),'rleBytes':len(b),'sha256Rle':hashlib.sha256(b).hexdigest()};print(json.dumps({k:v for k,v in stats.items() if k not in ['ignSourceJobs','sourceTiles']},indent=2));stats['rle']=base64.b64encode(b).decode();a.out.write_text('// Adapted ESA WorldCover CC BY4.0; IGN BD TOPO LO2.0. Representative ground material only.\nexport const FRANCE_WORLDCOVER_SOURCE='+json.dumps(stats,separators=(',',':'))+';\n',encoding='utf-8')
