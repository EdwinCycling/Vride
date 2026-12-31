"""Build audited UTM32N DTM/DSM tiles from local, licensed LiDAR rasters.

Requires rasterio, numpy and pyproj. No network access is performed.
"""
import argparse
import contextlib
import hashlib
import json
import math
from pathlib import Path
import tempfile
from functools import lru_cache

import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_bounds, Resampling
from pyproj import Transformer

CRS = 'EPSG:32632'
ORIGIN = (11.3316, 43.3186)


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def tile_segments(points, span, radius):
    """Index all tiles touched by the route corridor, including tile edges."""
    tiles = {}
    for a, b in zip(points, points[1:]):
        xmin, xmax = min(a[0], b[0])-radius, max(a[0], b[0])+radius
        ymin, ymax = min(a[1], b[1])-radius, max(a[1], b[1])+radius
        for x in range(math.floor(xmin/span), math.floor(xmax/span)+1):
            for y in range(math.floor(ymin/span), math.floor(ymax/span)+1):
                tiles.setdefault((x, y), []).append((a, b))
    return tiles


def required_cells(x, y, cells, cell_m, segments, radius):
    """Conservative mask of cell centres within the requested corridor."""
    span = cells*cell_m
    xx = x*span+(np.arange(cells)+.5)*cell_m
    yy = (y+1)*span-(np.arange(cells)+.5)*cell_m
    xx, yy = np.meshgrid(xx, yy)
    mask = np.zeros((cells, cells), dtype=bool)
    # Include the cell half-diagonal to cover the full corridor, not just centres.
    limit2 = (radius+cell_m*math.sqrt(.5))**2
    for (ax, ay), (bx, by) in segments:
        dx, dy = bx-ax, by-ay
        d2 = dx*dx+dy*dy
        t = np.clip(((xx-ax)*dx+(yy-ay)*dy)/(d2 or 1), 0, 1)
        mask |= (xx-ax-t*dx)**2+(yy-ay-t*dy)**2 <= limit2
    return mask


def read_tile(sources, bounds, cells, cell_m):
    left, bottom, right, top = bounds
    transform = from_origin(left, top, cell_m, cell_m)
    result = np.full((cells, cells), np.nan, dtype='float32')
    for ds, extent in sources:
        if right <= extent[0] or left >= extent[2] or top <= extent[1] or bottom >= extent[3]:
            continue
        layer = np.full_like(result, np.nan)
        reproject(rasterio.band(ds, 1), layer, src_transform=ds.transform, src_crs=ds.crs,
                  src_nodata=ds.nodata, dst_transform=transform, dst_crs=CRS,
                  dst_nodata=np.nan, resampling=Resampling.bilinear, init_dest_nodata=True)
        take = ~np.isfinite(result) & np.isfinite(layer)
        result[take] = layer[take]
    return result


def build(points, dtm_paths, dsm_paths, metadata, destination, cell_m=2, cells=256, radius=400, audit_only=False, route_sha256=None):
    if cell_m not in (1, 2, 4, 8) or not 16 <= cells <= 512 or not 0 < radius <= 5000:
        raise ValueError('Ongeldige tegelinstellingen')
    if len(points) < 2 or not all(all(math.isfinite(p[k]) for k in ('lat', 'lon')) and
        -90 <= p['lat'] <= 90 and -180 <= p['lon'] <= 180 for p in points):
        raise ValueError('Ongeldige routepunten')
    for layer in ('dtm', 'dsm'):
        record = metadata.get(layer, {})
        if not all(isinstance(record.get(k), str) and record[k].strip()
                   for k in ('url', 'license', 'attribution', 'verticalDatum', 'acquired')):
            raise ValueError('Bronmetadata ontbreekt voor '+layer)
        resolution = record.get('resolutionM')
        if not isinstance(resolution, (int, float)) or not math.isfinite(resolution) or resolution <= 0:
            raise ValueError('Bronresolutie ontbreekt voor '+layer)
    if metadata['dtm']['verticalDatum'] != metadata['dsm']['verticalDatum']:
        raise ValueError('DTM en DSM hebben verschillende hoogtereferenties')
    if not dtm_paths or not dsm_paths:
        raise ValueError('DTM en DSM zijn beide vereist')
    project = Transformer.from_crs('EPSG:4326', CRS, always_xy=True)
    xy = [project.transform(p['lon'], p['lat']) for p in points]
    if any(not all(math.isfinite(v) for v in p) for p in xy):
        raise ValueError('Projectie mislukt')
    span = cells*cell_m
    plan = tile_segments(xy, span, radius+cell_m)
    if len(plan) > 20000:
        raise ValueError('Te groot tegelplan')
    output = Path(destination).resolve() if destination else None
    if not audit_only and (not output or output.exists()):
        raise ValueError('Kies een nieuw uitvoerpad buiten de publieke build')
    with contextlib.ExitStack() as stack:
        layers = {}
        for name, paths in (('dtm', dtm_paths), ('dsm', dsm_paths)):
            layers[name] = []
            for path in paths:
                ds = stack.enter_context(rasterio.open(path))
                if not ds.crs or ds.count < 1:
                    raise ValueError('Raster zonder CRS of hoogteband: '+str(path))
                extent = transform_bounds(ds.crs, CRS, *ds.bounds, densify_pts=21)
                layers[name].append((ds, extent))
        temp = None if audit_only else stack.enter_context(tempfile.TemporaryDirectory(dir=output.parent))
        stage = Path(temp)/'tiles' if temp else None
        if stage:
            stage.mkdir()
        required = missing_dtm = missing_dsm = inverted = 0
        tiles = []
        for (x, y), segments in sorted(plan.items()):
            mask = required_cells(x, y, cells, cell_m, segments, radius)
            count = int(mask.sum())
            if not count:
                continue
            bounds = (x*span, y*span, (x+1)*span, (y+1)*span)
            dtm = read_tile(layers['dtm'], bounds, cells, cell_m)
            dsm = read_tile(layers['dsm'], bounds, cells, cell_m)
            required += count
            missing_dtm += int((mask & ~np.isfinite(dtm)).sum())
            missing_dsm += int((mask & ~np.isfinite(dsm)).sum())
            inverted += int((mask & np.isfinite(dtm) & np.isfinite(dsm) & (dsm < dtm-.25)).sum())
            if stage:
                name = f'{x}_{y}.f32'
                data = np.stack((dtm, dsm)).astype('<f4').tobytes()
                (stage/name).write_bytes(data)
                tiles.append({'x': x, 'y': y, 'file': name, 'sha256': hashlib.sha256(data).hexdigest()})
        report = {'requiredCells': required, 'missingDtm': missing_dtm, 'missingDsm': missing_dsm,
                  'surfaceBelowGround': inverted, 'complete': required > 0 and not (missing_dtm or missing_dsm or inverted)}
        if audit_only:
            return report
        if not report['complete']:
            raise ValueError('LiDAR-dekking afgekeurd: '+json.dumps(report))
        @lru_cache(maxsize=24)
        def tile_data(tx, ty):
            path = stage/f'{tx}_{ty}.f32'
            if not path.exists():
                raise ValueError('Ontbrekende profieltegel')
            return np.fromfile(path, dtype='<f4').reshape(2, cells, cells)

        def at(gx, gy):
            tx, ty = gx//cells, gy//cells
            return float(tile_data(tx, ty)[0, cells-1-gy % cells, gx % cells])

        heights = []
        for east, north in xy:
            gx, gy = east/cell_m-.5, north/cell_m-.5
            ix, iy = math.floor(gx), math.floor(gy)
            u, v = gx-ix, gy-iy
            a, b, c, d = at(ix, iy), at(ix+1, iy), at(ix, iy+1), at(ix+1, iy+1)
            h = (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
            if not math.isfinite(h):
                raise ValueError('LiDAR-rijprofiel heeft een ontbrekende hoogte')
            heights.append(round(h, 3))
        profile = json.dumps({'heights': heights}, separators=(',', ':')).encode()
        (stage/'profile.json').write_bytes(profile)
        e, n = project.transform(*ORIGIN)
        manifest = {'schema': 'vride.strade-lidar.v1', 'crs': CRS, 'cellM': cell_m,
                    'tileCells': cells, 'radiusM': radius, 'origin': {'easting': e, 'northing': n},
                    'verticalDatum': metadata['dtm']['verticalDatum'], 'sources': metadata, 'routeSha256': route_sha256,
                    'inputHashes': {k: [{'file': Path(p).name, 'sha256': sha256(p)} for p in paths]
                                    for k, paths in (('dtm', dtm_paths), ('dsm', dsm_paths))},
                    'coverage': report, 'tiles': tiles,
                    'profile': {'file': 'profile.json', 'sha256': hashlib.sha256(profile).hexdigest(),
                                'count': len(heights)}}
        (stage/'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
        stage.rename(output)
        return report


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--route', required=True, help='Reviewed cropped track JSON with points array')
    p.add_argument('--metadata', required=True, help='Source attribution and vertical datum JSON')
    p.add_argument('--dtm', action='append', required=True)
    p.add_argument('--dsm', action='append', required=True)
    p.add_argument('--output')
    p.add_argument('--cell-m', type=int, default=2)
    p.add_argument('--tile-cells', type=int, default=256)
    p.add_argument('--radius-m', type=float, default=400)
    p.add_argument('--audit-only', action='store_true')
    args = p.parse_args()
    try:
        route_bytes = Path(args.route).read_bytes()
        points = json.loads(route_bytes)['points']
        metadata = json.loads(Path(args.metadata).read_text(encoding='utf-8'))
        print(json.dumps(build(points, args.dtm, args.dsm, metadata, args.output, args.cell_m,
                               args.tile_cells, args.radius_m, args.audit_only, hashlib.sha256(route_bytes).hexdigest()), indent=2))
    except (ValueError, KeyError, OSError, rasterio.errors.RasterioError) as exc:
        p.exit(1, str(exc)+'\n')
