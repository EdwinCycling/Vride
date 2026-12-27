"""Read only bounded ESA public range windows; no credentials or runtime network."""
import argparse,rasterio,numpy as np,pathlib,json,hashlib,time,datetime
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
O=[954495.8,6459032.305];step=30;half=19800;size=1321;transform=from_origin(O[0]-half-step/2,O[1]+half+step/2,step,step);out=np.zeros((size,size),dtype='uint8');meta=[]
for tile in ['N45E006','N45E003','N42E006','N42E003']:
 u=f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif'
 with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MAX_RETRY=2,GDAL_HTTP_TIMEOUT=40,GDAL_HTTP_MULTIRANGE='YES',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
  with rasterio.open(u) as src:
   with WarpedVRT(src,crs='EPSG:2154',transform=transform,width=size,height=size,resampling=Resampling.nearest,nodata=0) as vrt:
    data=vrt.read(1);out[data!=0]=data[data!=0];meta.append({'tile':tile,'url':u,'bounds':list(src.bounds),'crs':str(src.crs),'sourceShape':list(src.shape),'cells':int((data!=0).sum()),'sha256DerivedGrid':hashlib.sha256(data.tobytes()).hexdigest(),'retrievedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat()})
 np.save(a.out/'worldcover30m.npy',out);(a.out/'source-meta.json').write_text(json.dumps({'product':'ESA WorldCover 2021 v200','license':'CC BY 4.0','sourceURL':'https://esa-worldcover.org/en/data-access','originEPSG2154':O,'step':step,'half':half,'size':size,'tiles':meta},indent=2))
