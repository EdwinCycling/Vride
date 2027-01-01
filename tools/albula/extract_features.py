"""Extract mapped land cover and buildings in the road corridor from local OSM."""
import argparse
import json
from pathlib import Path
import osmium
from shapely import wkb
from shapely.geometry import LineString, shape, mapping
from shapely.ops import transform, unary_union
from shapely.prepared import prep
from tools.albula.osm_common import BBOX, TO_LV95, classify

KEEP_TAGS={'name','building','building:levels','height','roof:shape','roof:height',
           'natural','landuse','water','waterway','leaf_type','leaf_cycle','species',
           'wood','tourism','amenity','railway','ele','width'}


def corridor_from_network(network, radius=1100):
    areas=[]
    for leg in network['legs']:
        forward=[leg['forward'][0]['xy'][0]]+[s['xy'][1] for s in leg['forward']]
        reverse=[leg['reverse'][0]['xy'][0]]+[s['xy'][1] for s in leg['reverse']]
        areas.append(LineString(forward).buffer(radius))
        if forward!=list(reversed(reverse)):
            areas.append(LineString(reverse).buffer(radius))
    return unary_union(areas)


def extract(path, network, radius):
    corridor=corridor_from_network(network,radius)
    prepared=prep(corridor)
    west,south,east,north=BBOX
    def in_region(n):
        return west<=n.location.lon<=east and south<=n.location.lat<=north
    factory=osmium.geom.WKBFactory()
    reader=(osmium.FileProcessor(str(path)).with_locations('flex_mem')
            .with_areas(osmium.filter.KeyFilter('building','natural','landuse','water'))
            .with_filter(osmium.filter.KeyFilter('building','natural','landuse','water','waterway')))
    features=[]
    for obj in reader:
        if obj.is_node():
            continue
        tags=dict(obj.tags)
        kind=classify(tags)
        if not kind:
            continue
        try:
            if obj.is_area() and kind!='stream':
                rings=list(obj.outer_rings())
                if not any(in_region(n) for ring in rings for n in ring):
                    continue
                geom=wkb.loads(bytes.fromhex(factory.create_multipolygon(obj)))
                fid=('w' if obj.from_way() else 'r')+str(obj.orig_id())
            elif obj.is_way() and kind=='stream':
                nodes=list(obj.nodes)
                if not nodes or not all(n.location.valid() for n in nodes) or not any(in_region(n) for n in nodes):
                    continue
                geom=LineString([(n.location.lon,n.location.lat) for n in nodes])
                fid='w'+str(obj.id)
            else:
                continue
            geom=transform(TO_LV95.transform,geom)
            if not geom.is_valid:
                geom=geom.buffer(0)
            if not prepared.intersects(geom):
                continue
            if kind!='building':
                geom=geom.intersection(corridor).simplify(.8,preserve_topology=True)
            if geom.is_empty:
                continue
            features.append({'id':fid,'kind':kind,'tags':{k:v for k,v in tags.items() if k in KEEP_TAGS},
                             'geometry':mapping(geom)})
            if len(features)%1000==0:
                print('Mapped features',len(features),flush=True)
        except (ValueError,RuntimeError) as error:
            print('Skipped invalid OSM geometry',obj.id,str(error)[:100],flush=True)
    return {'schema':'vride.albula.features-source.v1','projection':'EPSG:2056',
            'radiusMeters':radius,'features':features}


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--pbf',type=Path,required=True)
    p.add_argument('--network',type=Path,required=True)
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--radius',type=int,default=1100)
    a=p.parse_args()
    result=extract(a.pbf,json.loads(a.network.read_text()),a.radius)
    a.output.write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False))
    print('Features',len(result['features']),flush=True)
