"""Estimate tree crowns from swissSURFACE3D Raster minus swissALTI3D.

Raw surface models stay outside the repository. Packed results are derived
candidates, filtered against mapped habitats and buildings by the renderer.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import io
import json
from pathlib import Path
import struct
import time
import urllib.error
import urllib.request

import numpy as np
import rasterio
from scipy.ndimage import maximum_filter
from tools.albula.compile import Heights


def pack_peak(col, row, height, width):
    h = max(30, min(320, round(height * 10)))
    w = max(24, min(140, round(width * 10)))
    return struct.pack('<IB', row * 500 + col | (h << 18) | ((w & 31) << 27), w >> 5)


def source(tile, cache):
    target = cache / (tile + '.tif')
    meta = cache / (tile + '.json')
    if target.exists() and meta.exists():
        record = json.loads(meta.read_text())
        if hashlib.sha256(target.read_bytes()).hexdigest() == record['sha256']:
            return target, record
    cache.mkdir(parents=True, exist_ok=True)
    for year in (2020, 2021, 2019, 2022, 2018, 2023, 2017, 2024):
        stem = f'swisssurface3d-raster_{year}_{tile}'
        url = f'https://data.geo.admin.ch/ch.swisstopo.swisssurface3d-raster/{stem}/{stem}_0.5_2056_5728.tif'
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={
                    'User-Agent': 'Vride landscape compiler/1.0'}), timeout=90) as response:
                    raw = response.read()
                if raw[:4] not in (b'II*\x00', b'MM\x00*'):
                    raise ValueError('Geen TIFF: ' + url)
                record = {'tile': tile, 'year': year, 'url': url, 'bytes': len(raw),
                          'sha256': hashlib.sha256(raw).hexdigest()}
                target.write_bytes(raw)
                meta.write_text(json.dumps(record))
                return target, record
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    break
                if attempt == 2:
                    raise
            except (OSError, ValueError):
                if attempt == 2:
                    raise
            time.sleep(2 ** attempt)
    raise FileNotFoundError('Geen swissSURFACE3D-tegel ' + tile)


def candidates(tile, surface_cache, height_cache):
    filename, record = source(tile, surface_cache)
    tx, ty = map(int, tile.split('-'))
    with rasterio.open(filename) as ds:
        if ds.shape != (2000, 2000) or ds.crs.to_epsg() != 2056 or tuple(ds.bounds) != (
                tx*1000, ty*1000, (tx+1)*1000, (ty+1)*1000):
            raise ValueError('Onverwacht oppervlak ' + tile)
        surface = ds.read(1)
    ground = Heights(height_cache).array(tile).astype(np.float32)
    # Interpolate cell-centred 2 m terrain to the 0.5 m surface cells.
    coords = np.clip(np.arange(2000, dtype=np.float32) * .25 - .375, 0, 499)
    lo = coords.astype(np.int32)
    hi = np.minimum(lo + 1, 499)
    f = coords - lo
    rows = ground[lo, :] * (1-f[:, None]) + ground[hi, :] * f[:, None]
    terrain = rows[:, lo] * (1-f[None, :]) + rows[:, hi] * f[None, :]
    height = surface - terrain
    valid = np.isfinite(height) & (surface > 0) & (height >= -3) & (height <= 100)
    height = np.where(valid, height, -np.inf)
    # Retain the highest object within each 2 m cell.
    grid = height.reshape(500, 4, 500, 4).max(axis=(1, 3))
    mask = (grid >= 3) & (grid <= 32) & (grid == maximum_filter(grid, size=5, mode='constant', cval=-np.inf))
    rr, cc = np.nonzero(mask)
    order = np.argsort(-grid[rr, cc], kind='stable')
    occupied = np.zeros((500, 500), dtype=bool)
    peaks = []
    for k in order:
        r, c = int(rr[k]), int(cc[k])
        if occupied[r, c]:
            continue
        h = float(grid[r, c])
        radius = max(2.6, min(5.2, 1 + .26*h))
        reach = int(np.ceil(radius/2))
        for dr in range(-reach, reach+1):
            for dc in range(-reach, reach+1):
                if (dr*dr + dc*dc)*4 < radius*radius and 0 <= r+dr < 500 and 0 <= c+dc < 500:
                    occupied[r+dr, c+dc] = True
        # Crown size is estimated from the observed height, not measured species.
        width = max(2.4, min(14, h*.66))
        peaks.append(pack_peak(c, r, h, width))
    return {'id': f'{tx}_{ty+1}', 'tile': tile, 'source': record,
            'validFraction': round(float(valid.mean()), 6),
            'count': len(peaks)}, b''.join(peaks)


def main():
    parser = argparse.ArgumentParser()
    for arg in ('compiled', 'height-cache', 'surface-cache', 'output'):
        parser.add_argument('--'+arg, required=True, type=Path)
    parser.add_argument('--workers', type=int, default=3)
    args = parser.parse_args()
    tiles = json.loads(args.compiled.read_text())['terrain']['tiles']
    folder = args.output / 'canopy'
    folder.mkdir(parents=True, exist_ok=True)
    results = {}
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(candidates, '-'.join(map(str, (int(t['id'][:4]), int(t['id'][5:])-1))),
                               args.surface_cache, args.height_cache): t['id'] for t in tiles}
        for i, future in enumerate(as_completed(futures), 1):
            meta, raw = future.result()
            results[meta['id']] = (meta, raw)
            if i % 10 == 0 or i == len(tiles):
                print(f'{i}/{len(tiles)} oppervlaktetegels verwerkt', flush=True)
    index, sources, packs = [], [], []
    for start in range(0, len(tiles), 12):
        name = f'compiled/canopy/pack-{start//12:02d}.u40'
        content = bytearray()
        for tile in tiles[start:start+12]:
            meta, raw = results[tile['id']]
            sources.append(meta['source'])
            index.append({k: v for k, v in meta.items() if k != 'source'} |
                         {'pack': name, 'offset': len(content), 'bytes': len(raw)})
            content.extend(raw)
        (args.output.parent / name).write_bytes(content)
        packs.append({'file': name, 'bytes': len(content), 'sha256': hashlib.sha256(content).hexdigest()})
    result = {'schema': 'vride.albula.canopy.v1', 'source': 'swissSURFACE3D Raster © swisstopo',
              'sampleMeters': 2, 'method': 'Surface minus terrain, local maxima; crown widths are estimates',
              'tiles': index, 'packs': packs, 'sources': sources}
    (args.output/'canopy.json').write_text(json.dumps(result, separators=(',', ':'), ensure_ascii=False)+'\n')


if __name__ == '__main__':
    main()
