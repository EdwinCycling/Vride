"""Pack IGN height candidates into independently streamed five-byte records."""
import argparse
import hashlib
import json
import struct
from pathlib import Path


def pack_peak(peak):
    x,z,height,width=peak
    h,w=round(height*10),round(width*10)
    if not (isinstance(x,int) and isinstance(z,int) and 0<=x<500 and 0<=z<500
            and 30<=h<=511 and 24<=w<=140):
        raise ValueError('Invalid canopy candidate')
    cell=z*500+x
    low=cell | (h<<18) | ((w&31)<<27)
    return struct.pack('<IB',low,w>>5)


def pack_canopy(source, output):
    source,output=Path(source),Path(output)
    data=json.loads(source.read_text(encoding='utf-8'))
    if data.get('schema')!='vride.ventoux.canopy.v1' or data.get('sampleMeters')!=2:
        raise ValueError('Invalid canopy source')
    folder=output/'canopy'
    folder.mkdir(parents=True,exist_ok=True)
    tiles=[];seen=set()
    for tile in data['tiles']:
        ident=tile['id']
        if ident in seen or len(ident)!=9 or ident[4]!='_' or not (ident[:4]+ident[5:]).isdigit():
            raise ValueError('Invalid canopy tile ID')
        seen.add(ident)
        raw=b''.join(pack_peak(p) for p in tile['peaks'])
        (folder/(ident+'.u40')).write_bytes(raw)
        tiles.append({**{k:v for k,v in tile.items() if k!='peaks'},
                      'count':len(tile['peaks']),'bytes':len(raw),
                      'sha256':hashlib.sha256(raw).hexdigest()})
    index={**{k:v for k,v in data.items() if k!='tiles'},
           'schema':'vride.ventoux.canopy-packed.v1','recordBytes':5,'tiles':tiles}
    (output/'canopy.json').write_text(json.dumps(index,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
    return index


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',required=True)
    parser.add_argument('--output',required=True)
    args=parser.parse_args()
    pack_canopy(args.source,args.output)
