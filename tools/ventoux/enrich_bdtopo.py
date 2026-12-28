"""Match mapped buildings to IGN BD TOPO heights using small WFS requests.

Requires shapely 2. Source coordinates are Lambert-93. The result retains IGN
identifiers, match scores and height provenance. Unmatched buildings are left
for the renderer's explicit estimates. No imagery is downloaded here.
"""
import argparse
import concurrent.futures
import json
import math
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path
from shapely.geometry import Polygon, shape
from shapely.strtree import STRtree

ENDPOINT = 'https://data.geopf.fr/wfs/ows'
LAYER = 'BDTOPO_V3:batiment'


def request_tile(tile, retries=4):
    east, north = tile[0] * 1000, tile[1] * 1000
    result, start = [], 0
    while True:
        params = {'SERVICE':'WFS','VERSION':'2.0.0','REQUEST':'GetFeature',
                  'TYPENAMES':LAYER,'SRSNAME':'EPSG:2154',
                  'BBOX':f'{east},{north},{east+1000},{north+1000},EPSG:2154',
                  'OUTPUTFORMAT':'application/json','COUNT':'500','STARTINDEX':str(start)}
        url = ENDPOINT + '?' + urllib.parse.urlencode(params)
        for attempt in range(retries):
            try:
                req = urllib.request.Request(url,headers={'User-Agent':'VrideTerrain/1.0 (open geographic data)'})
                with urllib.request.urlopen(req,timeout=90) as response:
                    page = json.load(response)
                if page.get('type') != 'FeatureCollection':
                    raise ValueError('Unexpected WFS response')
                break
            except Exception:
                if attempt == retries-1:
                    raise
                time.sleep(2**attempt)
        batch = page.get('features',[])
        result.extend(batch)
        start += len(batch)
        matched = page.get('numberMatched')
        if not batch or (isinstance(matched,int) and start >= matched) or len(batch)<500:
            break
        if start > 10000:
            raise ValueError(f'Too many features in tile {tile}')
        time.sleep(.35)
    return tile,result


def polygon(ring, holes, origin):
    convert=lambda p:(origin[0]+p[0],origin[1]-p[1])
    try:
        g=Polygon([convert(p) for p in ring],[[convert(p) for p in h] for h in holes])
        return g if g.is_valid else g.buffer(0)
    except (ValueError,TypeError):
        return None


def number(value):
    try:
        n=float(value)
        return n if math.isfinite(n) else None
    except (TypeError,ValueError):
        return None


def enrich(source, output, workers=3, pause=.3):
    data=json.loads(Path(source).read_text(encoding='utf-8'))
    origin=data['origin']; groups=defaultdict(list)
    for f in data['features']:
        if f['kind']!='building': continue
        g=polygon(f['ring'],f.get('holes',[]),origin)
        if g is None or g.is_empty or g.area<3: continue
        c=g.centroid; groups[(int(c.x//1000),int(c.y//1000))].append((f['osmId'],g))
    matches={}; totals={'mapped':sum(map(len,groups.values())),'matched':0,'measuredHeight':0}
    def fetch(tile):
        value=request_tile(tile)
        time.sleep(pause)
        return value
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        for tile,features in pool.map(fetch,sorted(groups)):
            geoms=[]; props=[]
            for f in features:
                try:
                    g=shape(f['geometry']); g=g if g.is_valid else g.buffer(0)
                    if g.is_empty or g.area<3: continue
                    geoms.append(g); props.append(f['properties'])
                except (KeyError,ValueError,TypeError):
                    continue
            if not geoms: continue
            tree=STRtree(geoms)
            for osm_id,g in groups[tile]:
                best=None
                for idx in tree.query(g):
                    i=int(idx); candidate=geoms[i]
                    overlap=g.intersection(candidate).area
                    if overlap<=0: continue
                    score=overlap/(g.area+candidate.area-overlap)
                    if best is None or score>best[0]: best=(score,props[i])
                if not best or best[0]<.35: continue
                score,p=best; height=number(p.get('hauteur'))
                ground=number(p.get('altitude_minimale_sol')); top=number(p.get('altitude_maximale_toit'))
                if not p.get('cleabs'): continue
                item={'id':p['cleabs'],'match':round(score,3),'usage':p.get('usage_1'),
                      'floors':p.get('nombre_d_etages')}
                if height is not None and 1<height<100:
                    item['eaveHeight']=round(height,2); totals['measuredHeight']+=1
                    if ground is not None and top is not None:
                        item['roofRise']=round(max(0,min(6,top-ground-height)),2)
                matches[osm_id]=item; totals['matched']+=1
            print('tile',tile,'matched',len(matches),flush=True)
    result={'schema':'vride.ventoux.bdtopo.v1','source':'IGN BD TOPO V3, Licence Ouverte 2.0',
            'endpoint':ENDPOINT,'layer':LAYER,'projection':'EPSG:2154','stats':totals,'buildings':matches}
    Path(output).write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',required=True);parser.add_argument('--output',required=True)
    parser.add_argument('--workers',type=int,default=3);parser.add_argument('--pause',type=float,default=.3)
    args=parser.parse_args()
    enrich(args.source,args.output,max(1,min(4,args.workers)),max(.2,args.pause))
