"""Build virtual ride surfaces from the public beta lines and Copernicus GLO-30.

Requires numpy, rasterio and pyproj. No raw tiles are written to the repository.
The output is a simulation. It is not a survey of roads, bridges or access.
"""
import argparse
import base64
import json
import math
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling
from simulated_route_source_repairs import repair_simulated_source, MARMOTTE_GLANDON_ID

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/beta-route-packages"
OUTPUT = ROOT / "assets/simulated-routes"
REGIONS = {
    "coast": (28992, 0, 0),
    "sellaronda": (25832, 716000, 5156000),
    "france": (2154, 938000, 6443000),
}
STEP = 60
SAMPLE = 8
GRADE = .14
NODATA = -32768


def encoded(values, scale=10):
    a = np.rint(np.asarray(values) * scale)
    if not np.all(np.isfinite(a)) or np.min(a) <= -32768 or np.max(a) > 32767:
        raise ValueError("Elevation outside encoded range")
    return base64.b64encode(a.astype("<i2").tobytes()).decode("ascii")


def write_json(path, value):
    path.write_text(json.dumps(value, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")


def tile_name(lat, lon):
    ns = ("N" if lat >= 0 else "S") + f"{abs(lat):02d}"
    ew = ("E" if lon >= 0 else "W") + f"{abs(lon):03d}"
    return f"Copernicus_DSM_COG_10_{ns}_00_{ew}_00_DEM"


def smooth_grid(a):
    for _ in range(2):
        p = np.pad(a, 1, mode="edge")
        a = (p[:-2, :-2] + 2*p[:-2, 1:-1] + p[:-2, 2:]
             + 2*p[1:-1, :-2] + 4*p[1:-1, 1:-1] + 2*p[1:-1, 2:]
             + p[2:, :-2] + 2*p[2:, 1:-1] + p[2:, 2:]) / 16
    return a


def read_terrain(region, routes):
    epsg, ox, on = REGIONS[region]
    points = np.array([p for r in routes for part in r["mapParts"] for p in part])
    center = (points.min(axis=0) + points.max(axis=0)) / 2
    cells = math.ceil((float(np.max(np.ptp(points, axis=0))) + 3200) / STEP)
    if cells % 2:
        cells += 1
    size = cells * STEP
    x0, z0 = center - size/2
    west, north = x0 + ox, on - z0
    # Sample the boundary for the geographic tile search, including curvature.
    transform = Transformer.from_crs(epsg, 4326, always_xy=True)
    lon, lat = transform.transform(
        [west + i*size/4 for i in range(5) for j in range(5)],
        [north - j*size/4 for i in range(5) for j in range(5)])
    target_transform = from_origin(west-15, north+15, 30, 30)
    shape = (cells*2+1, cells*2+1)
    terrain = np.full(shape, NODATA, dtype=np.float32)
    tiles = []
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_TIMEOUT="45"):
        for la in range(math.floor(min(lat)), math.floor(max(lat))+1):
            for lo in range(math.floor(min(lon)), math.floor(max(lon))+1):
                name = tile_name(la, lo)
                url = f"https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif"
                try:
                    with rasterio.open("/vsicurl/" + url) as src:
                        part = np.full(shape, NODATA, dtype=np.float32)
                        reproject(rasterio.band(src, 1), part, src_transform=src.transform,
                                  src_crs=src.crs, src_nodata=src.nodata,
                                  dst_transform=target_transform, dst_crs=f"EPSG:{epsg}",
                                  dst_nodata=NODATA, resampling=Resampling.bilinear)
                        mask = part != NODATA
                        terrain[mask] = part[mask]
                        tiles.append(name)
                except rasterio.errors.RasterioIOError:
                    # The coastal square includes ocean tiles not distributed by GLO-30.
                    if region != "coast":
                        raise
                    print("  no coastal tile", name, flush=True)
    if not tiles or np.count_nonzero(terrain != NODATA) < terrain.size * (.45 if region == "coast" else .99):
        raise ValueError(f"{region}: incomplete elevation coverage")
    terrain[terrain == NODATA] = 0
    return smooth_grid(terrain), center, cells, tiles


def route_line(route):
    line = []
    for part in route["mapParts"]:
        if line:
            gap = math.dist(line[-1], part[0])
            if gap > 3:
                raise ValueError(f"{route['id']}: gap {gap:.2f}m")
            if gap == 0:
                part = part[1:]
        line.extend(part)
    original = np.array(line, dtype=float)
    # Round sharp cartographic corners within 5m. Keep endpoints and the
    # source line intact in the beta package.
    line = [original[0]]
    for i in range(1, len(original)-1):
        a, b, c = original[i-1:i+2]
        incoming, outgoing = b-a, c-b
        before, after = np.linalg.norm(incoming), np.linalg.norm(outgoing)
        if min(before, after) < 1e-6:
            continue
        radius = min(5, before*.25, after*.25)
        start, end = b-incoming/before*radius, b+outgoing/after*radius
        line.append(start)
        for j in range(1, 5):
            t = j/4
            line.append((1-t)**2*start + 2*(1-t)*t*b + t*t*end)
    line.append(original[-1])
    points = np.array(line, dtype=float)
    dist = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
    keep = np.r_[True, np.diff(dist) > 0]
    return points[keep], dist[keep]


def bilinear(grid, x, z, center, cells):
    # Fine grid covers the same square as the exported 60m grid.
    x = np.clip((x-center[0]+cells*STEP/2)/30, 0, cells*2-1e-6)
    z = np.clip((z-center[1]+cells*STEP/2)/30, 0, cells*2-1e-6)
    ix, iz = x.astype(int), z.astype(int)
    fx, fz = x-ix, z-iz
    return ((1-fz)*((1-fx)*grid[iz, ix]+fx*grid[iz, ix+1])
            + fz*((1-fx)*grid[iz+1, ix]+fx*grid[iz+1, ix+1]))


def bounded_profile(raw, spacing, region):
    sigma = 14 if region == "coast" else 5
    radius = min(sigma*3, len(raw)-1)
    weights = np.exp(-.5 * (np.arange(-radius, radius+1)/sigma)**2)
    values = np.convolve(np.pad(raw, radius, mode="edge"), weights/weights.sum(), mode="valid")
    # The midpoint of the upper and lower grade envelopes remains grade bounded.
    low, high = values.copy(), values.copy()
    delta = (.06 if region == "coast" else GRADE) * spacing
    for i in range(1, len(values)):
        low[i] = min(low[i], low[i-1]+delta)
        high[i] = max(high[i], high[i-1]-delta)
    for i in range(len(values)-2, -1, -1):
        low[i] = min(low[i], low[i+1]+delta)
        high[i] = max(high[i], high[i+1]-delta)
    return (low+high)/2


def build_route(source,terrain,center,cells,region,repair=True):
    route = repair_simulated_source(source) if repair else source
    points, distance = route_line(route)
    length = float(distance[-1])
    count = math.ceil(length/SAMPLE)+1
    station = np.linspace(0, length, count)
    x = np.interp(station, distance, points[:, 0])
    z = np.interp(station, distance, points[:, 1])
    raw = bilinear(terrain, x, z, center, cells)
    heights = bounded_profile(raw, length/(count-1), region)
    quantized = np.rint(heights*10)/10
    delta = np.diff(quantized)
    xy = np.column_stack((x-center[0], z-center[1])) * 10
    if np.max(np.abs(xy)) >= 2**31:
        raise ValueError("Route coordinate outside encoded range")
    xy = np.rint(xy).astype("<i4")
    runs = np.linalg.norm(np.diff(xy.astype(float)/10, axis=0), axis=1)
    stats = {"id": "sim-" + route["id"][5:], "sourceId": route["id"], "region": region,
             "name": route["name"] + " · virtueel",
             "distanceMeters": round(length, 2),
             "ascentMeters": round(float(delta[delta > 0].sum()), 1),
             "maxGrade": round(float(np.max(delta/runs)*100), 2),
             "count": count}
    display_count = min(900, max(2, math.ceil(length/100)+1))
    stats["displayProfile"] = encoded(np.interp(np.linspace(0, length, display_count), station, quantized))
    if 'geometryRevision' in route:
        stats['geometryRevision']=route['geometryRevision']
    return stats,encoded(quantized),base64.b64encode(xy.tobytes()).decode('ascii')


def repair_marmotte_only():
    region='france'
    routes=json.loads((SOURCE / region / 'manifest.json').read_text(encoding='utf-8'))['routes']
    source=next(r for r in routes if r['id']==MARMOTTE_GLANDON_ID)
    terrain,center,cells,tiles=read_terrain(region,routes)
    region_path=OUTPUT / 'france.json';index_path=OUTPUT / 'index.json'
    existing=json.loads(region_path.read_text(encoding='utf-8'));index=json.loads(index_path.read_text(encoding='utf-8'))
    if cells!=existing['cells'] or list(center)!=[existing['centerX'],existing['centerZ']] or tiles!=existing['tiles'] or encoded(terrain[::2,::2].ravel(),1)!=existing['terrain']:
        raise ValueError('Original DEM fingerprint changed; no targeted repair written')
    old,oldprofile,oldaxis=build_route(source,terrain,center,cells,region,repair=False)
    stats,profile,axis=build_route(source,terrain,center,cells,region)
    rid=stats['id'];position=next(i for i,row in enumerate(index['routes']) if row['id']==rid)
    entry=index['routes'][position]
    if entry==stats and existing['profiles'][rid]==profile and existing['axes'][rid]==axis:
        print('Marmotte spur correction already exactly generated');return
    if entry!=old or existing['profiles'][rid]!=oldprofile or existing['axes'][rid]!=oldaxis:
        raise ValueError('Original virtual Marmotte geometry/profile fingerprint changed; no targeted repair written')
    existing['profiles'][rid]=profile;existing['axes'][rid]=axis;index['routes'][position]=stats
    write_json(region_path,existing);write_json(index_path,index)
    print('Marmotte virtual revision:',stats['geometryRevision'],'distance',old['distanceMeters'],'->',stats['distanceMeters'],'ascent',old['ascentMeters'],'->',stats['ascentMeters'])


def main():
    OUTPUT.mkdir(exist_ok=True)
    index = []
    for region in REGIONS:
        routes = json.loads((SOURCE / region / "manifest.json").read_text(encoding="utf-8"))["routes"]
        print("Building", region, len(routes), flush=True)
        terrain, center, cells, tiles = read_terrain(region, routes)
        profiles, axes = {}, {}
        for route in routes:
            stats,profile,axis=build_route(route,terrain,center,cells,region)
            index.append(stats)
            profiles[stats['id']]=profile
            axes[stats['id']]=axis
        write_json(OUTPUT / f"{region}.json", {"schema": "vride.simulated-terrain.v1",
                   "centerX": float(center[0]), "centerZ": float(center[1]), "cells": cells,
                   "step": STEP, "terrainScale": 1, "terrain": encoded(terrain[::2, ::2].ravel(), 1),
                   "profiles": profiles, "axes": axes, "tiles": tiles})
    write_json(OUTPUT / "index.json", {"schema": "vride.simulated-routes.v1", "routes": index})
    print("Wrote", len(index), "simulated routes", flush=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--repair-marmotte-only",action="store_true")
    if parser.parse_args().repair_marmotte_only:repair_marmotte_only()
    else:main()
