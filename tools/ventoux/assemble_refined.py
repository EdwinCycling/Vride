"""Validate and assemble independent IGN terrain batches for packaging."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path


def main():
    p=argparse.ArgumentParser()
    for arg in ('compiled','parts','output'):p.add_argument('--'+arg,required=True)
    args=p.parse_args()
    tiles=json.loads(Path(args.compiled).read_text(encoding='utf-8'))['terrain']['tiles']
    sources={t['id']:t['sourceSha256'] for t in tiles}
    output=Path(args.output);output.mkdir(parents=True,exist_ok=True);records={}
    for index in sorted(Path(args.parts).glob('*/index.json')):
        batch=json.loads(index.read_text(encoding='utf-8'))
        if batch['schema']!='vride.ventoux.refined.v1':raise ValueError('Invalid batch schema')
        for tile in batch['tiles']:
            ident=tile['id'];payload=(index.parent/(ident+'.u16z')).read_bytes()
            if (ident in records or sources.get(ident)!=tile['sourceSha256'] or
                hashlib.sha256(payload).hexdigest()!=tile['sha256'] or len(gzip.decompress(payload))!=501*501*2):
                raise ValueError('Invalid batch tile: '+ident)
            (output/(ident+'.u16z')).write_bytes(payload);records[ident]=tile
    if set(records)!=set(sources):raise ValueError('Incomplete terrain batches')
    meta={'schema':'vride.ventoux.refined.v1','stepMeters':2,'samples':501,
          'encoding':'gzip-uint16-le-decimetres','source':'IGN LiDAR HD MNT, Licence Ouverte 2.0',
          'tiles':[records[t['id']] for t in tiles]}
    (output/'index.json').write_text(json.dumps(meta,separators=(',',':')),encoding='utf-8')
    print('Validated',len(records),'IGN tiles')


if __name__=='__main__':main()
