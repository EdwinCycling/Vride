"""Download official swisstopo tiles for an extracted Albula corridor.

Only direct, public swisstopo file URLs are used. Downloads are resumable and
kept outside the repository. No API searches or identify requests are made.
"""
import argparse
import concurrent.futures
import hashlib
import json
import time
import urllib.error
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, box, shape
from shapely.ops import unary_union

LAYERS = {
    "height": ("swissalti3d", "2_2056_5728", (2023, 2019)),
    "image": ("swissimage-dop10", "2_2056", (2019,)),
}


def tile_plan(source, radius=1100):
    data = json.loads(Path(source).read_text())
    paths = []
    for leg in data["legs"]:
        forward = [leg["forward"][0]["xy"][0]] + [s["xy"][1] for s in leg["forward"]]
        reverse = [leg["reverse"][0]["xy"][0]] + [s["xy"][1] for s in leg["reverse"]]
        paths.append(forward)
        if forward != list(reversed(reverse)):
            paths.append(reverse)
    # Buffer complete routes before unioning. Noding every road segment is expensive.
    corridor = unary_union([LineString(p).buffer(radius) for p in paths])
    west, south, east, north = corridor.bounds
    tiles = []
    for x in range(int(west)//1000, int(east)//1000 + 1):
        for y in range(int(south)//1000, int(north)//1000 + 1):
            if corridor.intersects(box(x*1000, y*1000, (x+1)*1000, (y+1)*1000)):
                # Swisstopo names use the southwest kilometre coordinate.
                tiles.append(f"{x}-{y}")
    return tiles


def download(layer, tile, directory):
    name, suffix, years = LAYERS[layer]
    target = directory / layer / (tile + ".tif")
    meta = target.with_suffix(".json")
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and meta.exists():
        record = json.loads(meta.read_text())
        if hashlib.sha256(target.read_bytes()).hexdigest() == record["sha256"]:
            return record
    for year in years:
        stem = f"{name}_{year}_{tile}"
        url = f"https://data.geo.admin.ch/ch.swisstopo.{name}/{stem}/{stem}_{suffix}.tif"
        for attempt in range(4):
            try:
                request = urllib.request.Request(url, headers={"User-Agent": "Vride landscape compiler/1.0"})
                with urllib.request.urlopen(request, timeout=60) as response:
                    raw = response.read()
                if raw[:4] not in (b"II*\x00", b"MM\x00*"):
                    raise ValueError(f"Not a TIFF: {url}")
                record = {"tile": tile, "layer": layer, "year": year, "url": url,
                          "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
                temp = target.with_suffix(".part")
                temp.write_bytes(raw)
                temp.replace(target)
                meta.write_text(json.dumps(record, indent=2) + "\n")
                return record
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    break
                if attempt == 3:
                    raise
            except (OSError, ValueError):
                if attempt == 3:
                    raise
            time.sleep(2**attempt)
    raise FileNotFoundError(f"No official {layer} tile {tile}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--radius", type=int, default=1100)
    parser.add_argument("--rail-only", action="store_true",
                        help="Download height tiles needed to profile the full railway")
    args = parser.parse_args()
    if args.rail_only:
        source = json.loads(args.source.read_text())
        import math
        covered = set()
        for segment in source["rail"]:
            (x0,y0),(x1,y1) = segment["xy"]
            steps = max(1, math.ceil(math.hypot(x1-x0,y1-y0)/5))
            for i in range(steps+1):
                x,y = x0+(x1-x0)*i/steps, y0+(y1-y0)*i/steps
                covered.add(f"{int(x)//1000}-{int(y)//1000}")
        tiles = sorted(covered)
        layers = ("height",)
    else:
        tiles = tile_plan(args.source, args.radius)
        layers = tuple(LAYERS)
    print(f"{len(tiles)} tiles, {len(tiles)*len(layers)} downloads", flush=True)
    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(download, layer, tile, args.cache): (layer, tile)
                   for tile in tiles for layer in layers}
        for i, future in enumerate(concurrent.futures.as_completed(futures), 1):
            try:
                future.result()
            except Exception as error:
                failures.append((futures[future], str(error)))
            if i % 20 == 0 or i == len(futures):
                print(f"{i}/{len(futures)} processed, {len(failures)} failed", flush=True)
    if failures:
        print(json.dumps(failures, indent=2), flush=True)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
