"""Download selected IGN BD ORTHO tiles at 0.5 m, preserving provenance."""
import argparse
import hashlib
import io
import json
import time
import urllib.request
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from PIL import Image


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def hd_url(url):
    parts=urlsplit(url)
    if parts.hostname!='data.geopf.fr':
        raise ValueError('Expected the IGN WMS endpoint')
    query=dict(parse_qsl(parts.query,keep_blank_values=True))
    query.update(WIDTH='2000',HEIGHT='2000')
    return urlunsplit(parts._replace(query=urlencode(query)))


def main():
    parser=argparse.ArgumentParser()
    for arg in ('compiled','plan','output'):parser.add_argument('--'+arg,required=True)
    args=parser.parse_args()
    data=json.loads(Path(args.compiled).read_text(encoding='utf-8'))
    plan=json.loads(Path(args.plan).read_text(encoding='utf-8'))
    if plan['schema']!='vride.ventoux.ortho-hd-plan.v1' or plan['pixelMeters']!=.5:
        raise ValueError('Invalid HD plan')
    tiles={t['id']:t for t in data['ortho']['tiles']}
    output=Path(args.output);output.mkdir(parents=True,exist_ok=True)
    records=[]
    for i,ident in enumerate(plan['tileIds']):
        tile=tiles[ident];url=hd_url(tile['url'])
        request=urllib.request.Request(url,headers={'User-Agent':'vRide-terrain-study/1.0'})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(request,timeout=90) as response:raw=response.read(25000000)
                with Image.open(io.BytesIO(raw)) as image:
                    if image.size!=(2000,2000):raise ValueError('Invalid IGN image dimensions')
                    buffer=io.BytesIO();image.convert('RGB').save(buffer,'WEBP',quality=88,method=6)
                packed=buffer.getvalue();break
            except (OSError,ValueError):
                if attempt==3:raise
                time.sleep(2**(attempt+1))
        (output/(ident+'.webp')).write_bytes(packed)
        records.append({'id':ident,'bounds':tile['bounds'],'pixelMeters':.5,'url':url,
                        'sourceSha256':sha256(raw),'sha256':sha256(packed),'bytes':len(packed),
                        'source':'IGN BD ORTHO','license':'Licence Ouverte 2.0'})
        print('Saved',ident,flush=True)
        time.sleep(1)
        if (i+1)%5==0:time.sleep(5)
    (output/'index.json').write_text(json.dumps({'schema':'vride.ventoux.ortho-hd.v1',
        'pixelMeters':.5,'tiles':records},separators=(',',':')),encoding='utf-8')


if __name__=='__main__':main()
