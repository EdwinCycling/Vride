"""Download the CC0 Poly Haven materials used in the Ventoux renderer."""
import argparse
import hashlib
import json
import urllib.request
from pathlib import Path

ASSETS=('stadium_limestone_gravel_floor','forrest_ground_01','old_stone_wall_03','asphalt_02')

def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'VrideTerrain/1.0'})
    with urllib.request.urlopen(req,timeout=90) as response: return response.read()

def download(output):
    output=Path(output);output.mkdir(parents=True,exist_ok=True);records=[]
    for asset in ASSETS:
        info=json.loads(get('https://api.polyhaven.com/files/'+asset))
        for channel,key in [('diffuse','Diffuse'),('normal','nor_gl')]:
            data=info[key]['1k'].get('jpg')
            if not data: raise ValueError(f'No 1k JPG: {asset} {key}')
            url=data['url'];raw=get(url);filename=f'{asset}-{channel}.jpg'
            if raw[:2]!=b'\xff\xd8': raise ValueError('Invalid JPEG: '+url)
            (output/filename).write_bytes(raw)
            records.append({'file':filename,'asset':asset,'channel':channel,'url':url,
                            'page':'https://polyhaven.com/a/'+asset,'license':'CC0-1.0',
                            'sha256':hashlib.sha256(raw).hexdigest()})
    (output/'manifest.json').write_text(json.dumps({'schema':'vride.ventoux.materials.v1','files':records},
                                                 separators=(',',':')),encoding='utf-8')

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--output',required=True)
    download(parser.parse_args().output)
