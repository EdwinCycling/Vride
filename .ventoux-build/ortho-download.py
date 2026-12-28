"""Download IGN open orthophotos as small, resumable terrain colour tiles."""
import argparse
import hashlib
import io
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image

LAYER = 'ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO'
ENDPOINT = 'https://data.geopf.fr/wms-r'


def request_url(tile, size=500):
    query = {'SERVICE':'WMS', 'VERSION':'1.3.0', 'REQUEST':'GetMap', 'LAYERS':LAYER,
             'STYLES':'', 'CRS':'EPSG:2154', 'BBOX':','.join(map(str,tile['bounds'])),
             'WIDTH':str(size), 'HEIGHT':str(size), 'FORMAT':'image/jpeg', 'EXCEPTIONS':'text/xml'}
    return ENDPOINT + '?' + urllib.parse.urlencode(query, safe=':,')


def download(tiles, dest, batch=5, pause=10, delay=1, limit=None):
    if batch < 1 or pause < 0 or delay < 0 or (limit is not None and limit < 1):
        raise ValueError('Invalid batch settings')
    dest=Path(dest);dest.mkdir(parents=True,exist_ok=True)
    records=[];count=0
    for tile in tiles:
        target=dest/(tile['id']+'.webp');sidecar=dest/(tile['id']+'.json')
        if target.is_file() and sidecar.is_file():
            record=json.loads(sidecar.read_text(encoding='utf-8'))
            if hashlib.sha256(target.read_bytes()).hexdigest()!=record['sha256']:
                raise ValueError('Tile checksum mismatch: '+tile['id'])
            records.append(record);continue
        if target.exists() or sidecar.exists(): raise ValueError('Incomplete tile: '+tile['id'])
        if limit is not None and count>=limit: break
        if count and count%batch==0: time.sleep(pause)
        url=request_url(tile);request=urllib.request.Request(url,headers={'User-Agent':'vRide-terrain-study/1.0'})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(request,timeout=90) as response:
                    raw=response.read(12_000_001)
                if len(raw)>12_000_000: raise ValueError('Oversized orthophoto')
                with Image.open(io.BytesIO(raw)) as im:
                    if im.size!=(500,500) or im.format not in ('JPEG','PNG','TIFF'):
                        raise ValueError('Unexpected orthophoto response')
                    encoded=io.BytesIO();im.convert('RGB').save(encoded,'WEBP',quality=82,method=6)
                break
            except (OSError,ValueError,urllib.error.URLError) as exc:
                if isinstance(exc,urllib.error.HTTPError) and exc.code not in (408,429,500,502,503,504): raise
                if attempt==3: raise
                time.sleep(2**(attempt+1))
        payload=encoded.getvalue()
        record={'id':tile['id'],'bounds':tile['bounds'],'url':url,'source':'IGN BD ORTHO',
                'license':'Licence Ouverte 2.0','sourceSha256':hashlib.sha256(raw).hexdigest(),
                'sha256':hashlib.sha256(payload).hexdigest(),'pixelMeters':2,'size':500}
        with target.open('xb') as f:f.write(payload)
        with sidecar.open('x',encoding='utf-8') as f:json.dump(record,f,separators=(',',':'))
        records.append(record);count+=1
        print(tile['id'],len(payload),flush=True);time.sleep(delay)
    (dest/'manifest.json').write_text(json.dumps({'schema':'vride.ventoux.ortho.v1',
        'source':'IGN BD ORTHO, Licence Ouverte 2.0','tiles':records},separators=(',',':')),encoding='utf-8')
    return records


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--plan',required=True);p.add_argument('--destination',required=True)
    p.add_argument('--limit',type=int);a=p.parse_args()
    download(json.loads(Path(a.plan).read_text(encoding='utf-8'))['tiles'],a.destination,limit=a.limit)
