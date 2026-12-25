import argparse,requests,pathlib,math,json,hashlib,concurrent.futures,io
from pyproj import Transformer
from PIL import Image
import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import reproject,Resampling
ap=argparse.ArgumentParser();ap.add_argument('--raw',type=pathlib.Path,required=True);ap.add_argument('--expected-manifest',type=pathlib.Path);args=ap.parse_args();p=args.raw;p.mkdir(parents=True,exist_ok=True);t=Transformer.from_crs(25832,3857,always_xy=True);bounds=(714100,5151750,715200,5152350); corners=[t.transform(x,y) for x in bounds[::2] for y in bounds[1::2]];minx=min(x for x,y in corners);maxx=max(x for x,y in corners);miny=min(y for x,y in corners);maxy=max(y for x,y in corners);n=18;res=.597164283559817;span=res*256;origin=20037508.342787;c0=math.floor((minx+origin)/span);c1=math.floor((maxx+origin)/span);r0=math.floor((origin-maxy)/span);r1=math.floor((origin-miny)/span);tiles=[(r,c) for r in range(r0,r1+1) for c in range(c0,c1+1)]; print('tiles',len(tiles),'bounds',r0,c0,r1,c1,flush=True);assert len(tiles)<=90
u='https://geoportale.agea.gov.it/image/rest/services/AgEA/Ortofoto_AgEA_2023/ImageServer/WMTS/tile/1.0.0/AgEA_Ortofoto_AgEA_2023/default/GoogleMapsCompatible/{}/{}/{}';rawdir=p/'agea2023-middle-tiles';rawdir.mkdir(exist_ok=True)
def get(rc):
 r,c=rc;path=rawdir/f'{n}-{r}-{c}.img'
 if not path.exists():
  response=requests.get(u.format(n,r,c),timeout=30,headers={'User-Agent':'vRide open data route research (bounded local test)'});response.raise_for_status();assert len(response.content)<1024*1024;path.write_bytes(response.content)
 b=path.read_bytes(); img=Image.open(io.BytesIO(b)).convert('RGBA');assert img.size==(256,256);return r,c,np.asarray(img),hashlib.sha256(b).hexdigest()
canvas=np.zeros(((r1-r0+1)*256,(c1-c0+1)*256,4),dtype=np.uint8);manifest=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
 for r,c,img,sha in ex.map(get,tiles):
  canvas[(r-r0)*256:(r-r0+1)*256,(c-c0)*256:(c-c0+1)*256]=img;manifest.append({'row':r,'col':c,'sha256':sha})
  if len(manifest)%10==0:print('received',len(manifest),flush=True)
assert len(manifest)==len(tiles);src_transform=from_origin(-origin+c0*span,origin-r0*span,res,res);dst_transform=from_origin(bounds[0],bounds[3],.5,.5);dest=np.zeros((4,1200,2200),dtype=np.uint8)
for i in range(4):reproject(canvas[:,:,i],dest[i],src_transform=src_transform,src_crs='EPSG:3857',dst_transform=dst_transform,dst_crs='EPSG:25832',resampling=Resampling.nearest)
img=Image.fromarray(np.moveaxis(dest,0,2),'RGBA');out=p/'pordoi-middle-agea2023-reprojected.png';img.save(out);m={'visualOnly':True,'sourceTemplate':u,'level':n,'tileResolutionWebMercator':res,'tileBoundsRowsCols':[r0,c0,r1,c1],'projectedBoundsEPSG25832':bounds,'sourceTileHashes':manifest,'targetPixelSizeM':.5,'resampling':'nearest source pixel for visual review only','targetSha256':hashlib.sha256(out.read_bytes()).hexdigest(),'alphaNonzeroPixels':int((dest[3]>0).sum()),'totalPixels':dest[3].size};(p/'pordoi-middle-agea2023-tile-manifest.json').write_text(json.dumps(m,indent=2));print('reprojected',out.stat().st_size,m['alphaNonzeroPixels'],'/',m['totalPixels'],m['targetSha256'],flush=True)

if args.expected_manifest:
 expected=json.loads(args.expected_manifest.read_text(encoding='utf-8-sig'));assert json.loads(json.dumps(m))==expected,'AGEA source imagery or visual image output changed; re-review before use'
