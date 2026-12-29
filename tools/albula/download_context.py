"""Download the twelve public Mapzen HGT tiles used for the Albula horizon."""
import argparse
import concurrent.futures
import gzip
import time
import urllib.request
from pathlib import Path

def get(name,folder):
    target=folder/name
    if target.exists():
        with gzip.open(target,'rb') as f:
            if len(f.read(26_000_000)) in (1201*1201*2,3601*3601*2):
                return name
    url=f'https://elevation-tiles-prod.s3.amazonaws.com/skadi/{name[:3]}/{name}'
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url,timeout=90) as r:
                body=r.read()
            if len(gzip.decompress(body)) not in (1201*1201*2,3601*3601*2):
                raise ValueError('Invalid HGT tile '+name)
            temp=target.with_suffix('.part');temp.write_bytes(body);temp.replace(target)
            return name
        except (OSError,ValueError):
            if attempt==3: raise
            time.sleep(2**attempt)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--output',type=Path,required=True)
    a=p.parse_args();a.output.mkdir(parents=True,exist_ok=True)
    names=[f'N{lat}E{lon:03d}.hgt.gz' for lat in range(45,48) for lon in range(8,12)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for name in pool.map(lambda n:get(n,a.output),names): print(name,flush=True)
