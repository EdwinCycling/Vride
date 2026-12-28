import gzip
import hashlib
import json
import math
import re
import tempfile
import time
import urllib.error
import urllib.request
import zlib
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling

root = Path('.ventoux-horizon')
out = root / 'out'
out.mkdir(parents=True, exist_ok=True)
source = json.loads(zlib.decompress(Path('.ventoux-survey/source.zlib').read_bytes()))
ox, oy = source['origin']
points = [p for edge in source['edges'] for p in edge['points']]
buffer, step = 95000, 200
west = math.floor((ox + min(p[0] for p in points) - buffer) / 1000) * 1000
east = math.ceil((ox + max(p[0] for p in points) + buffer) / 1000) * 1000
north = math.ceil((oy - min(p[1] for p in points) + buffer) / 1000) * 1000
south = math.floor((oy - max(p[1] for p in points) - buffer) / 1000) * 1000
width, height = (east-west)//step+1, (north-south)//step+1
lon0, lat0, lon1, lat1 = Transformer.from_crs(2154, 4326, always_xy=True).transform_bounds(
    west, south, east, north, densify_pts=21)
transform = from_origin(west-step/2, north+step/2, step, step)
grid = np.full((height, width), np.nan, dtype='float32')
records, missing = [], []
with tempfile.TemporaryDirectory() as tmp:
    for lat in range(math.floor(lat0), math.ceil(lat1)):
        for lon in range(math.floor(lon0), math.ceil(lon1)):
            name = f'N{lat:02d}E{lon:03d}'
            url = f'https://elevation-tiles-prod.s3.amazonaws.com/skadi/{name[:3]}/{name}.hgt.gz'
            try:
                req = urllib.request.Request(url, headers={'User-Agent':'vRide-terrain-study/1.0'})
                with urllib.request.urlopen(req, timeout=90) as response:
                    packed = response.read(30_000_001)
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    missing.append(name)
                    continue
                raise
            if len(packed)>30_000_000:
                raise ValueError('Oversized tile')
            raw = gzip.decompress(packed)
            if len(raw) not in (1201*1201*2, 3601*3601*2):
                raise ValueError('Unexpected tile size: '+name)
            path = Path(tmp) / (name+'.hgt')
            path.write_bytes(raw)
            with rasterio.open(path) as ds:
                temp = np.full_like(grid, np.nan)
                reproject(rasterio.band(ds,1), temp, src_transform=ds.transform, src_crs=ds.crs,
                    src_nodata=ds.nodata, dst_transform=transform, dst_crs='EPSG:2154',
                    dst_nodata=np.nan, resampling=Resampling.bilinear)
                ok = np.isfinite(temp) & ~np.isfinite(grid)
                grid[ok] = temp[ok]
                records.append({'file':name+'.hgt.gz','url':url,
                    'sha256':hashlib.sha256(packed).hexdigest(),'arcSeconds':3600/(ds.width-1)})
            path.unlink()
            time.sleep(1)
valid = np.isfinite(grid) & (grid>=-30) & (grid<=5500)
if valid.mean() < .80:
    raise ValueError(f'Insufficient horizon coverage {valid.mean()}')
values = np.full(grid.shape, 65535, dtype='<u2')
values[valid] = np.rint(np.maximum(0,grid[valid])*10).astype('<u2')
payload = values.tobytes()
metadata = {'schema':'vride.ventoux.context.v1','projection':'EPSG:2154',
    'bounds':[west,south,east,north],'width':width,'height':height,'stepMeters':step,
    'encoding':'uint16-le-decimetres','noData':65535,'sha256':hashlib.sha256(payload).hexdigest(),
    'source':'Mapzen Terrain Tiles via AWS','sourceFiles':records,
    'sourceUrl':'https://registry.opendata.aws/terrain-tiles/',
    'citationUrl':'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
    'verticalDatum':'EGM96','use':'distant horizon only; not road elevation',
    'validFraction':round(float(valid.mean()),4),'missingTiles':missing}
(out/'terrain.u16.gz').write_bytes(gzip.compress(payload,mtime=0))
(out/'terrain.json').write_text(json.dumps(metadata,indent=2),encoding='utf-8')
print('Horizon',width,height,'coverage',valid.mean(),'tiles',len(records),'missing',missing)
