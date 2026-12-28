"""Download official IGN MNT LiDAR HD tiles in resumable, bounded batches."""
import argparse
import hashlib
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ENDPOINT = 'https://data.geopf.fr/wms-r'
LAYER = 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'
TIFF_MAGIC = (b'II*\x00', b'MM\x00*')


def request_url(tile):
    x, y = map(int, tile['id'].split('_'))
    bounds = f'{x*1000-.25},{(y-1)*1000+.25},{(x+1)*1000-.25},{y*1000+.25}'
    query = {
        'SERVICE': 'WMS', 'VERSION': '1.3.0', 'EXCEPTIONS': 'text/xml',
        'REQUEST': 'GetMap', 'LAYERS': LAYER, 'FORMAT': 'image/geotiff',
        'STYLES': '', 'CRS': 'EPSG:2154', 'BBOX': bounds,
        'WIDTH': '2000', 'HEIGHT': '2000', 'FILENAME': tile['filename'],
    }
    # This is the URL shape exposed by the official cartes.gouv.fr tile links.
    return ENDPOINT + '?' + urllib.parse.urlencode(query, safe=':,')


def sha256(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def existing_tile(dest, tile):
    filename = tile['filename']
    for name in (filename, filename.replace('_MNT_O_', '_MNT_')):
        path = dest / name
        if not path.is_file():
            continue
        with path.open('rb') as f:
            if f.read(4) not in TIFF_MAGIC:
                raise ValueError('Existing file is not a TIFF: ' + str(path))
        sidecar = path.with_suffix('.request.json')
        if sidecar.is_file():
            record = json.loads(sidecar.read_text(encoding='utf-8-sig'))
            if record.get('sha256') and sha256(path) != record['sha256']:
                raise ValueError('Existing tile checksum mismatch: ' + str(path))
        return path
    return None


def fetch_tile(tile, dest, opener=urllib.request.urlopen):
    target = dest / tile['filename']
    partial = target.with_suffix('.tif.part')
    if partial.exists():
        raise ValueError('Partial file exists, inspect it first: ' + str(partial))
    url = request_url(tile)
    request = urllib.request.Request(url, headers={'User-Agent': 'vRide-terrain-study/1.0'})
    digest = hashlib.sha256()
    with opener(request, timeout=120) as response:
        first = response.read(4)
        if first not in TIFF_MAGIC:
            raise ValueError('IGN response is not a TIFF: ' + tile['id'])
        expected = response.headers.get('Content-Length')
        count = 0
        try:
            with partial.open('xb') as f:
                f.write(first)
                digest.update(first)
                count += len(first)
                while chunk := response.read(1024 * 1024):
                    f.write(chunk)
                    digest.update(chunk)
                    count += len(chunk)
            if expected is not None and count != int(expected):
                raise OSError(f'Incomplete IGN response: {count} of {expected} bytes')
            if target.exists():
                raise FileExistsError(target)
            os.replace(partial, target)
        except Exception:
            if partial.exists():
                partial.unlink()
            raise
    record = {'url': url, 'sha256': digest.hexdigest(), 'byteLength': count,
              'source': 'IGN LiDAR HD MNT', 'license': 'Licence Ouverte 2.0'}
    with target.with_suffix('.request.json').open('x', encoding='utf-8') as f:
        json.dump(record, f, indent=2)
    return record


def download(tiles, destination, limit=None, batch_size=5, pause=15, delay=1,
             retries=3, continue_on_error=False, sleep=time.sleep, fetch=fetch_tile):
    if batch_size < 1 or retries < 0 or pause < 0 or delay < 0:
        raise ValueError('Invalid batch or retry settings')
    if limit is not None and limit < 1:
        raise ValueError('Limit must be positive')
    dest = Path(destination)
    dest.mkdir(parents=True, exist_ok=True)
    done, failures = 0, []
    for tile in tiles:
        if existing_tile(dest, tile):
            continue
        if limit is not None and done >= limit:
            break
        if done and done % batch_size == 0:
            print(f'Batch complete: {done} tiles', flush=True)
            sleep(pause)
        error = None
        for attempt in range(retries + 1):
            try:
                record = fetch(tile, dest)
                done += 1
                print(tile['id'], record['sha256'], flush=True)
                sleep(delay)
                error = None
                break
            except (OSError, ValueError, urllib.error.URLError) as exc:
                error = exc
                permanent = isinstance(exc, urllib.error.HTTPError) and exc.code not in (408, 429, 500, 502, 503, 504)
                if permanent or attempt == retries:
                    break
                sleep(min(60, 2 ** (attempt + 1)))
        if error is not None:
            failures.append({'id': tile['id'], 'error': str(error)})
            if not continue_on_error:
                raise RuntimeError(f"Download failed for {tile['id']}: {error}") from error
    return {'downloaded': done, 'failures': failures}


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--plan', required=True)
    p.add_argument('--destination', required=True)
    p.add_argument('--limit', type=int)
    p.add_argument('--batch-size', type=int, default=5)
    p.add_argument('--pause', type=float, default=15)
    p.add_argument('--delay', type=float, default=1)
    p.add_argument('--retries', type=int, default=3)
    p.add_argument('--continue-on-error', action='store_true')
    a = p.parse_args()
    tiles = json.loads(Path(a.plan).read_text(encoding='utf-8-sig'))['tiles']
    result = download(tiles, a.destination, a.limit, a.batch_size, a.pause,
                      a.delay, a.retries, a.continue_on_error)
    print(json.dumps(result, indent=2))
    raise SystemExit(1 if result['failures'] else 0)
