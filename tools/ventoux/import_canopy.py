"""Extract candidate treetops from IGN LiDAR HD height tiles.

The height model includes buildings and other elevated objects. The renderer
filters the candidates against mapped habitats, roads and building footprints.
Species and crown widths remain estimates.
"""
import argparse
import hashlib
import io
import json
import time
import urllib.parse
import urllib.request
from http.client import HTTPException
from pathlib import Path

import numpy as np
import rasterio
from import_lidar import is_lambert93

LAYER = 'IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'
SCHEMA = 'vride.ventoux.canopy.v1'


def source_url(bounds):
    x0, y0, x1, y1 = bounds
    params = {'SERVICE': 'WMS', 'VERSION': '1.3.0', 'REQUEST': 'GetMap',
              'LAYERS': LAYER, 'FORMAT': 'image/geotiff', 'STYLES': '',
              'CRS': 'EPSG:2154', 'BBOX': f'{x0-1},{y0+1},{x1-1},{y1+1}',
              'WIDTH': '500', 'HEIGHT': '500'}
    return 'https://data.geopf.fr/wms-r?' + urllib.parse.urlencode(params)


def extract_peaks(values):
    """Local maxima on the 2 m grid, with height-dependent suppression."""
    a = np.asarray(values, dtype=np.float32)
    if a.ndim != 2:
        raise ValueError('Expected a two-dimensional height grid')
    a = np.where(np.isfinite(a) & (a >= -2) & (a <= 100), np.maximum(a, 0), -np.inf)
    pad = np.pad(a, 2, constant_values=-np.inf)
    mask = (a >= 3) & (a <= 45)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            if not dx and not dy:
                continue
            other = pad[2+dy:2+dy+a.shape[0], 2+dx:2+dx+a.shape[1]]
            # A consistent tie break prevents many candidates on flat roofs.
            mask &= a > other if (dy < 0 or (dy == 0 and dx < 0)) else a >= other
    rows, cols = np.nonzero(mask)
    order = np.argsort(-a[rows, cols], kind='stable')
    occupied = np.zeros(a.shape, dtype=bool)
    peaks = []
    for k in order:
        r, c = int(rows[k]), int(cols[k])
        if occupied[r, c]:
            continue
        h = float(a[r, c])
        radius = max(2.6, min(5.2, 1 + .26*h))
        rr = int(np.ceil(radius/2))
        for dy in range(-rr, rr+1):
            for dx in range(-rr, rr+1):
                if 0 <= r+dy < a.shape[0] and 0 <= c+dx < a.shape[1] and np.hypot(dx, dy)*2 < radius:
                    occupied[r+dy, c+dx] = True
        spans = []
        for dr, dc in ((1, 0), (0, 1)):
            reach = 0
            for sign in (-1, 1):
                for step in range(1, 5):
                    yy, xx = r+dr*step*sign, c+dc*step*sign
                    if not (0 <= yy < a.shape[0] and 0 <= xx < a.shape[1]) or a[yy, xx] < h*.58:
                        break
                    reach += 1
            spans.append(2 + 2*reach)
        measured = sum(spans)/2
        width = max(2.4, min(14, h*1.1, .66*h*.55 + measured*.45))
        peaks.append([c, r, round(h, 1), round(width, 1)])
    return peaks


def download(tile):
    url = source_url(tile['bounds'])
    req = urllib.request.Request(url, headers={'User-Agent': 'Vride-terrain-study/1.0'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as response:
                raw = response.read(2000000)
            if raw[:4] not in (b'II*\x00', b'MM\x00*'):
                raise ValueError('IGN response is not a TIFF')
            with rasterio.open(io.BytesIO(raw)) as ds:
                x0, y0, x1, y1 = tile['bounds']
                expected = (x0-1, y0+1, x1-1, y1+1)
                if (ds.width != 500 or ds.height != 500 or ds.count != 1 or
                    not is_lambert93(ds.crs) or
                    max(abs(a-b) for a,b in zip(ds.bounds, expected)) > .01):
                    raise ValueError('Unexpected IGN height grid')
                grid = ds.read(1, masked=True).filled(-9999)
            valid = np.isfinite(grid) & (grid >= -2) & (grid <= 100)
            if not np.any(valid):
                raise ValueError('Empty IGN height grid')
            return {'id': tile['id'], 'bounds': tile['bounds'], 'url': url,
                    'sourceSha256': hashlib.sha256(raw).hexdigest(),
                    'validFraction': round(float(valid.mean()), 6),
                    'peaks': extract_peaks(grid)}
        except (OSError, ValueError, HTTPException, rasterio.errors.RasterioError):
            if attempt == 3:
                raise
            time.sleep(2**(attempt+1))


def write(path, value):
    path.write_text(json.dumps(value, separators=(',', ':'), ensure_ascii=False), encoding='utf8')


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--compiled', required=True)
    p.add_argument('--output', required=True)
    p.add_argument('--start', type=int, default=0)
    p.add_argument('--limit', type=int)
    p.add_argument('--parts')
    args = p.parse_args()
    tiles = json.loads(Path(args.compiled).read_text(encoding='utf8'))['terrain']['tiles']
    if args.parts:
        records = {}
        for f in sorted(Path(args.parts).glob('*/index.json')):
            for t in json.loads(f.read_text(encoding='utf8'))['tiles']:
                if t['id'] in records:
                    raise ValueError('Duplicate tile ' + t['id'])
                records[t['id']] = t
        if set(records) != {t['id'] for t in tiles}:
            raise ValueError('Incomplete canopy batches')
        for t in tiles:
            r = records[t['id']]
            if r['bounds'] != t['bounds'] or r['url'] != source_url(t['bounds']) or len(r['sourceSha256']) != 64:
                raise ValueError('Invalid canopy provenance ' + t['id'])
        write(Path(args.output), {'schema': SCHEMA, 'source': 'IGN LiDAR HD MNH',
              'license': 'Licence Ouverte 2.0', 'sampleMeters': 2,
              'method': 'Local height maxima with suppression; crown widths are estimates',
              'tiles': [records[t['id']] for t in tiles]})
        return
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    selection = tiles[args.start:args.start+args.limit] if args.limit else tiles[args.start:]
    records = []
    for tile in selection:
        records.append(download(tile))
        write(output/'index.json', {'tiles': records})
        time.sleep(.3)
    print('Processed', len(records), 'IGN height tiles', flush=True)


if __name__ == '__main__':
    main()
