"""Download selected IGN BD ORTHO tiles at 0.5 m, preserving provenance."""
import argparse
import hashlib
import io
import json
import time
import urllib.request
from http.client import HTTPException
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from PIL import Image


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def hd_url(url,bounds):
    parts=urlsplit(url)
    if parts.hostname!='data.geopf.fr':
        raise ValueError('Expected the IGN WMS endpoint')
    query=dict(parse_qsl(parts.query,keep_blank_values=True))
    query.update(WIDTH='1000',HEIGHT='1000',BBOX=','.join(str(v) for v in bounds))
    return urlunsplit(parts._replace(query=urlencode(query)))


def download(url):
    request=urllib.request.Request(url,headers={'User-Agent':'vRide-terrain-study/1.0'})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request,timeout=60) as response:raw=response.read(25000000)
            with Image.open(io.BytesIO(raw)) as image:
                if image.size!=(1000,1000):raise ValueError('Invalid IGN image dimensions')
                return image.convert('RGB'),sha256(raw)
        except (OSError,ValueError,HTTPException):
            if attempt==4:raise
            time.sleep(min(20,2**(attempt+1)))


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
    index=output/'index.json'
    records=json.loads(index.read_text(encoding='utf-8'))['tiles'] if index.exists() else []
    done={t['id']:t for t in records}
    for i,ident in enumerate(plan['tileIds']):
        file=output/(ident+'.webp')
        if ident in done and file.exists() and sha256(file.read_bytes())==done[ident]['sha256']:continue
        tile=tiles[ident];x0,y0,x1,y1=tile['bounds'];xm=(x0+x1)//2;ym=(y0+y1)//2
        image=Image.new('RGB',(2000,2000));parts=[]
        for row,(bottom,top) in enumerate(((ym,y1),(y0,ym))):
            for col,(left,right) in enumerate(((x0,xm),(xm,x1))):
                url=hd_url(tile['url'],[left,bottom,right,top]);part,source_hash=download(url)
                image.paste(part,(col*1000,row*1000));parts.append({'url':url,'sha256':source_hash})
                time.sleep(1)
        buffer=io.BytesIO();image.save(buffer,'WEBP',quality=88,method=6);packed=buffer.getvalue()
        (output/(ident+'.webp')).write_bytes(packed)
        done[ident]={'id':ident,'bounds':tile['bounds'],'pixelMeters':.5,'sourceParts':parts,
                     'sha256':sha256(packed),'bytes':len(packed),
                     'source':'IGN BD ORTHO','license':'Licence Ouverte 2.0'}
        records=[done[id] for id in plan['tileIds'] if id in done]
        index.write_text(json.dumps({'schema':'vride.ventoux.ortho-hd.v1',
            'pixelMeters':.5,'tiles':records},separators=(',',':')),encoding='utf-8')
        print('Saved',ident,flush=True)
        time.sleep(1)
        if (i+1)%5==0:time.sleep(5)
    index.write_text(json.dumps({'schema':'vride.ventoux.ortho-hd.v1',
        'pixelMeters':.5,'tiles':records},separators=(',',':')),encoding='utf-8')


if __name__=='__main__':main()
