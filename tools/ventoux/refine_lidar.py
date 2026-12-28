"""Derive 2 m terrain grids from the attributed IGN LiDAR HD source tiles.

The original TIFFs are temporary. Existing locally downloaded tiles may be
supplied. Remote requests are sequential and paused between small batches.
"""
import argparse
import gzip
import hashlib
import json
import tempfile
import time
import urllib.request
from http.client import HTTPException
from pathlib import Path

import numpy as np
import rasterio

from import_lidar import is_lambert93


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def derive(path, tile):
    if digest(path) != tile['sourceSha256']:
        raise ValueError('IGN source checksum mismatch: ' + tile['id'])
    with rasterio.open(path) as ds:
        if not is_lambert93(ds.crs) or ds.count != 1 or abs(ds.res[0] - .5) > .001:
            raise ValueError('Unexpected IGN raster: ' + tile['id'])
        x0, y0, x1, y1 = tile['bounds']
        if max(abs(ds.bounds.left-x0), abs(ds.bounds.right-x1),
               abs(ds.bounds.bottom-y0), abs(ds.bounds.top-y1)) > .26:
            raise ValueError('Unexpected IGN bounds: ' + tile['id'])
        xs = np.clip(x0 + np.arange(501)*2, x0+.001, x1-.001)
        ys = np.clip(y1 - np.arange(501)*2, y0+.001, y1-.001)
        cols = np.clip(np.floor((xs-ds.transform.c)/ds.transform.a).astype(int), 0, ds.width-1)
        rows = np.clip(np.floor((ys-ds.transform.f)/ds.transform.e).astype(int), 0, ds.height-1)
        raster = ds.read(1, masked=True)
        grid = raster[np.ix_(rows, cols)]
        if np.ma.getmaskarray(grid).any() or not np.isfinite(grid).all() or grid.min()<0 or grid.max()>4000:
            raise ValueError('Invalid IGN heights: ' + tile['id'])
        return np.rint(np.asarray(grid)*10).astype('<u2').tobytes()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--compiled', required=True)
    parser.add_argument('--output', required=True)
    parser.add_argument('--local')
    parser.add_argument('--local-only', action='store_true')
    parser.add_argument('--limit', type=int)
    parser.add_argument('--start', type=int, default=0)
    parser.add_argument('--cache')
    args = parser.parse_args()
    tiles = json.loads(Path(args.compiled).read_text(encoding='utf-8'))['terrain']['tiles']
    if args.start<0:raise ValueError('Invalid start')
    tiles=tiles[args.start:args.start+args.limit] if args.limit else tiles[args.start:]
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    records = []
    cache=Path(args.cache) if args.cache else None
    cached={t['id']:t for t in json.loads((cache/'index.json').read_text(encoding='utf-8'))['tiles']} if cache else {}
    with tempfile.TemporaryDirectory() as temp:
        for i, tile in enumerate(tiles):
            if tile['id'] in cached:
                entry=cached[tile['id']];packed=(cache/(tile['id']+'.u16z')).read_bytes()
                if entry['sourceSha256']!=tile['sourceSha256'] or hashlib.sha256(packed).hexdigest()!=entry['sha256']:
                    raise ValueError('Invalid cached tile: '+tile['id'])
                (output/(tile['id']+'.u16z')).write_bytes(packed);records.append(entry);continue
            local = Path(args.local) if args.local else Path(temp)
            path = next((p for p in (local/tile['filename'],
                local/tile['filename'].replace('_MNT_O_', '_MNT_')) if p.is_file()), None)
            downloaded = path is None
            if downloaded and args.local_only:
                continue
            if downloaded:
                url = tile['downloadMetadata']['url']
                path = Path(temp)/(tile['id']+'.tif')
                request = urllib.request.Request(url, headers={'User-Agent':'vRide-terrain-study/1.0'})
                for attempt in range(4):
                    try:
                        with urllib.request.urlopen(request, timeout=120) as response:
                            body = response.read(20000000)
                        if body[:4] not in (b'II*\x00', b'MM\x00*'):
                            raise ValueError('IGN response is not a TIFF')
                        path.write_bytes(body)
                        break
                    except (OSError, ValueError, HTTPException):
                        if attempt == 3:
                            raise
                        time.sleep(2**(attempt+1))
            raw = derive(path, tile)
            packed = gzip.compress(raw, compresslevel=6, mtime=0)
            (output/(tile['id']+'.u16z')).write_bytes(packed)
            records.append({'id':tile['id'], 'sha256':hashlib.sha256(packed).hexdigest(),
                'sourceSha256':tile['sourceSha256'], 'bytes':len(packed)})
            if downloaded:
                path.unlink()
                time.sleep(1)
                if (i+1)%5==0:
                    print('Batch complete', i+1, flush=True)
                    time.sleep(8)
    metadata={'schema':'vride.ventoux.refined.v1','stepMeters':2,'samples':501,
        'encoding':'gzip-uint16-le-decimetres','source':'IGN LiDAR HD MNT, Licence Ouverte 2.0',
        'tiles':records}
    (output/'index.json').write_text(json.dumps(metadata,separators=(',',':')),encoding='utf-8')
    print('Derived', len(records), 'tiles', flush=True)


if __name__ == '__main__':
    main()
