"""Fetch public AWS Terrain Tiles Skadi grids for a Lambert-93 context extent."""
import argparse
import gzip
import hashlib
import json
import math
import time
import urllib.request
from pathlib import Path
from pyproj import Transformer

BASE = 'https://elevation-tiles-prod.s3.amazonaws.com/skadi/'
ATTRIBUTION = 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'


def tile_names(bounds):
    west, south, east, north = Transformer.from_crs(2154, 4326, always_xy=True).transform_bounds(
        *bounds, densify_pts=21)
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ValueError('Invalid geographic extent')
    return [f"{'N' if lat >= 0 else 'S'}{abs(lat):02d}{'E' if lon >= 0 else 'W'}{abs(lon):03d}"
            for lat in range(math.floor(south), math.ceil(north))
            for lon in range(math.floor(west), math.ceil(east))]


def source_bounds(source, buffer_m):
    if buffer_m < 1000:
        raise ValueError('Context buffer must be at least 1000 m')
    ox, oy = source['origin']
    points = [p for e in source['edges'] for p in e['points']]
    return [math.floor((ox + min(p[0] for p in points) - buffer_m) / 1000) * 1000,
            math.floor((oy - max(p[1] for p in points) - buffer_m) / 1000) * 1000,
            math.ceil((ox + max(p[0] for p in points) + buffer_m) / 1000) * 1000,
            math.ceil((oy - min(p[1] for p in points) + buffer_m) / 1000) * 1000]


def tile_url(name):
    if len(name) != 7 or name[0] not in 'NS' or name[3] not in 'EW' or not (name[1:3]+name[4:]).isdigit():
        raise ValueError('Invalid tile name')
    return BASE + name[:3] + '/' + name + '.hgt.gz'


def download(names, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    records = []
    for name in names:
        url, target = tile_url(name), folder / (name + '.hgt.gz')
        if not target.is_file():
            request = urllib.request.Request(url, headers={'User-Agent':'vRide-terrain-study/1.0'})
            with urllib.request.urlopen(request, timeout=60) as response:
                data = response.read(30_000_001)
            if len(data) > 30_000_000 or not data.startswith(bytes.fromhex('1f8b')):
                raise ValueError('Invalid compressed terrain tile: ' + name)
            with target.open('xb') as f:
                f.write(data)
            time.sleep(1)
        with gzip.open(target, 'rb') as f:
            raw = f.read(26_000_000)
        if len(raw) not in (1201*1201*2, 3601*3601*2):
            raise ValueError('Invalid HGT dimensions: ' + name)
        records.append({'file':target.name,'url':url,
                        'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
    return {'attribution':ATTRIBUTION,'tiles':records}


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--source', required=True)
    p.add_argument('--destination', required=True)
    p.add_argument('--buffer', type=int, default=35000)
    p.add_argument('--plan-only', action='store_true')
    a = p.parse_args()
    source = json.loads(Path(a.source).read_text(encoding='utf-8-sig'))
    bounds = source_bounds(source, a.buffer)
    names = tile_names(bounds)
    if a.plan_only:
        print(json.dumps({'bounds':bounds,'urls':[tile_url(n) for n in names]}, indent=2))
    else:
        print(json.dumps(download(names,a.destination), indent=2))
