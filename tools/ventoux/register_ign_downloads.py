"""Register GeoTIFFs downloaded through IGN's portal into a local tile store."""
import argparse, hashlib, json, shutil
from pathlib import Path
import rasterio
from import_lidar import is_lambert93
from download_lidar import request_url
from unpack_ign import NAME

def register(plan, downloads, destination):
    dest=Path(destination);dest.mkdir(parents=True,exist_ok=True)
    planned={t['id']:t for t in plan['tiles']};added=identical=ignored=0
    for path in sorted(Path(downloads).glob('LHD_FXX_*.tif')):
        if not NAME.fullmatch(path.name): ignored+=1;continue
        tile_id='_'.join(path.name.split('_')[2:4]);tile=planned.get(tile_id)
        if tile is None: ignored+=1;continue
        with rasterio.open(path) as ds:
            if not is_lambert93(ds.crs) or ds.count!=1 or any(abs(r-.5)>.001 for r in ds.res):
                raise ValueError('Unexpected raster: '+path.name)
            if max(abs(a-b) for a,b in zip(ds.bounds,tile['bounds']))>.26:
                raise ValueError('Unexpected bounds: '+path.name)
        with path.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
        alternatives=[dest/tile['filename'],dest/tile['filename'].replace('_MNT_O_','_MNT_')]
        existing=next((p for p in alternatives if p.is_file()),None)
        if existing:
            with existing.open('rb') as f: old=hashlib.file_digest(f,'sha256').hexdigest()
            if old!=digest: raise ValueError('Conflicting tile: '+tile_id)
            identical+=1;continue
        target=dest/path.name
        with path.open('rb') as a,target.open('xb') as b: shutil.copyfileobj(a,b)
        # The portal exposes both filename variants. This URL is a reproducible
        # reference, reconstructed from the documented WMS parameters.
        reference=request_url({**tile,'filename':path.name})
        with target.with_suffix('.request.json').open('x',encoding='utf-8') as f:
            json.dump({'source':'IGN LiDAR HD MNT','license':'Licence Ouverte 2.0',
                'method':'IGN portal GeoTIFF download','wmsReferenceUrl':reference,'sha256':digest},f,indent=2)
        added+=1
    return {'added':added,'identical':identical,'ignored':ignored}

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--plan',required=True);p.add_argument('--downloads',required=True)
    p.add_argument('--destination',required=True)
    a=p.parse_args()
    print(register(json.loads(Path(a.plan).read_text(encoding='utf-8-sig')),a.downloads,a.destination))
