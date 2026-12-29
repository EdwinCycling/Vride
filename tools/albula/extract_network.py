"""Extract and route the road and metre-gauge railway from the Swiss OSM PBF."""
import argparse
import hashlib
import json
from pathlib import Path
import math
import osmium
from shapely.geometry import LineString, mapping
from shapely.ops import unary_union
from tools.albula.osm_common import ANCHORS, BBOX, TO_LV95, closest, road_allowed, shortest

RAIL_STOPS = [('surava',9.595,46.659),('filisur',9.683,46.675),
              ('bergun',9.747,46.623),('preda',9.775,46.588),('la-punt',9.929,46.575)]


def extract(path):
    nodes,roads,rails={},[],[]
    west,south,east,north=BBOX
    reader=(osmium.FileProcessor(str(path)).with_locations('flex_mem')
            .with_filter(osmium.filter.KeyFilter('highway','railway')))
    count=0
    for obj in reader:
        if not obj.is_way():
            continue
        tags=dict(obj.tags)
        road=road_allowed(tags)
        rail=tags.get('railway') in {'rail','narrow_gauge'}
        if not (road or rail) or tags.get('service') in {'siding','spur','yard'} or tags.get('disused')=='yes':
            continue
        refs=list(obj.nodes)
        if not refs or not all(n.location.valid() for n in refs):
            continue
        if not any(west<=n.location.lon<=east and south<=n.location.lat<=north for n in refs):
            continue
        ids=[]
        for n in refs:
            if n.ref not in nodes:
                nodes[n.ref]=TO_LV95.transform(n.location.lon,n.location.lat)
            ids.append(n.ref)
        (roads if road else rails).append({'id':obj.id,'nodes':ids,'tags':tags})
        count+=1
        if count%10000==0:
            print('Network ways',count,flush=True)
    print('Network read',len(roads),len(rails),flush=True)
    anchor_nodes={k:closest(nodes,roads,v[1],v[2]) for k,v in ANCHORS.items()}
    rail_nodes={k:closest(nodes,rails,x,y) for k,x,y in RAIL_STOPS}
    ways={w['id']:w for w in [*roads,*rails]}
    def records(path):
        return [{'xy':[[round(v,2) for v in nodes[n]] for n in [u,v]],
                 'way':wid,'tags':{k:v for k,v in ways[wid]['tags'].items()
                   if k in {'highway','name','ref','bridge','tunnel','layer','railway','service'}}}
                for u,v,wid in path]
    legs=[]
    for a,b in zip(ANCHORS,list(ANCHORS)[1:]):
        legs.append({'from':a,'to':b,
                     'forward':records(shortest(nodes,roads,anchor_nodes[a],anchor_nodes[b])),
                     'reverse':records(shortest(nodes,roads,anchor_nodes[b],anchor_nodes[a]))})
    rail=[]
    for (a,_,_),(b,_,_) in zip(RAIL_STOPS,RAIL_STOPS[1:]):
        rail.extend(records(shortest(nodes,rails,rail_nodes[a],rail_nodes[b],rail=True)))
    return {'schema':'vride.albula.network-source.v1','projection':'EPSG:2056',
            'anchors':{k:{'name':v[0],'xy':[round(n,2) for n in nodes[anchor_nodes[k]]]}
                       for k,v in ANCHORS.items()},'legs':legs,'rail':rail}


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--pbf',type=Path,required=True)
    p.add_argument('--output',type=Path,required=True)
    a=p.parse_args()
    result=extract(a.pbf)
    with a.pbf.open('rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
    result['source']={'url':'https://download.geofabrik.de/europe/switzerland-latest.osm.pbf',
      'license':'ODbL-1.0','sha256':digest,'attribution':'© OpenStreetMap contributors'}
    a.output.write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False))
    print('Roads',[(l['from'],l['to'],len(l['forward']),len(l['reverse'])) for l in result['legs']],
          'rail',len(result['rail']),flush=True)
