"""Extract mapped OSM roadside barriers from an authorized local PBF.

The output uses the study's Lambert-93 origin and contains only features within
45 m of its road network. No inferred barriers are included.
"""
import argparse
import hashlib
import json
import struct
import zlib
from pathlib import Path

from pyproj import Transformer
from shapely import STRtree
from shapely.geometry import LineString, Point
from shapely.ops import unary_union

from extract_osm import fields, packed, deltas, signed, int64, decode_tags

BARRIERS = {"guard_rail", "retaining_wall", "wall", "parapet", "handrail", "jersey_barrier"}


def barrier_kind(tags):
    kind = tags.get("barrier")
    if kind in BARRIERS:
        return kind
    if tags.get("retaining_wall") in {"yes", "true"}:
        return "retaining_wall"
    return None


def extract(pbf, source):
    project = Transformer.from_crs(4326, 2154, always_xy=True)
    inverse = Transformer.from_crs(2154, 4326, always_xy=True)
    ox, oy = source["origin"]
    lines = [LineString([(ox+x, oy-z) for x,z in e["points"]]) for e in source["edges"]]
    tree = STRtree(lines)
    corridor = unary_union([line.buffer(45) for line in lines])
    corners = [inverse.transform(ox+x+dx, oy-z+dy)
        for e in source["edges"] for x,z in (e["points"][0],e["points"][-1])
        for dx,dy in ((-100,-100),(100,100))]
    west,east = min(p[0] for p in corners),max(p[0] for p in corners)
    south,north = min(p[1] for p in corners),max(p[1] for p in corners)
    nodes, barriers, ways = {}, [], []

    with open(pbf,"rb") as f:
        while header_len := f.read(4):
            hdr=dict(fields(f.read(struct.unpack(">I",header_len)[0])))
            blob=f.read(hdr[3])
            if hdr[1]!=b"OSMData": continue
            blob=dict(fields(blob))
            block=list(fields(zlib.decompress(blob[3]) if 3 in blob else blob[1]))
            strings=[v.decode("utf-8","replace") for k,v in fields(next(v for k,v in block if k==1)) if k==1]
            gran=next((v for k,v in block if k==17),100)
            lat_off=int64(next((v for k,v in block if k==19),0))
            lon_off=int64(next((v for k,v in block if k==20),0))
            def coord(lat,lon):
                return (lon_off+gran*lon)*1e-9,(lat_off+gran*lat)*1e-9
            for k,group in block:
                if k!=2: continue
                for kind,raw in fields(group):
                    if kind==2:
                        d=dict(fields(raw)); kv=iter(packed(d.get(10,b"")))
                        for ident,lat,lon in zip(deltas(d[1]),deltas(d[8]),deltas(d[9])):
                            tags={}
                            for key in kv:
                                if key==0: break
                                val=next(kv)
                                if key<len(strings) and val<len(strings): tags[strings[key]]=strings[val]
                            x,y=coord(lat,lon)
                            if west<=x<=east and south<=y<=north:
                                nodes[ident]=(x,y)
                                if barrier_kind(tags): barriers.append((str(ident),x,y,tags))
                    elif kind==1:
                        d=dict(fields(raw)); x,y=coord(signed(d[8]),signed(d[9]))
                        if west<=x<=east and south<=y<=north:
                            ident=signed(d[1]); nodes[ident]=(x,y)
                            tags=decode_tags(packed(d.get(2,b"")),packed(d.get(3,b"")),strings)
                            if barrier_kind(tags): barriers.append((str(ident),x,y,tags))
                    elif kind==3:
                        d=dict(fields(raw))
                        tags=decode_tags(packed(d.get(2,b"")),packed(d.get(3,b"")),strings)
                        if not barrier_kind(tags): continue
                        refs=list(deltas(d[8]))
                        if len(refs)>1 and all(n in nodes for n in refs):
                            ways.append((str(d[1]),[nodes[n] for n in refs],tags))
    result=[]
    def coords(geometry):
        if geometry.geom_type=="LineString":
            return [[round(x-ox,2),round(oy-y,2)] for x,y in geometry.coords]
        return []
    for ident,points,tags in ways:
        line=LineString([project.transform(*p) for p in points])
        if not len(tree.query(line,predicate="dwithin",distance=45)): continue
        clipped=line.intersection(corridor)
        parts=list(clipped.geoms) if hasattr(clipped,"geoms") else [clipped]
        for part in parts:
            pts=coords(part)
            if len(pts)>1:
                result.append({"id":"w"+ident,"kind":barrier_kind(tags),"points":pts,
                               "height":tags.get("height"),"material":tags.get("material")})
    for ident,lon,lat,tags in barriers:
        x,y=project.transform(lon,lat); p=Point(x,y)
        if len(tree.query(p,predicate="dwithin",distance=45)):
            result.append({"id":"n"+ident,"kind":barrier_kind(tags),"points":[[round(x-ox,2),round(oy-y,2)]],
                           "height":tags.get("height"),"material":tags.get("material")})
    with open(pbf,"rb") as f: digest=hashlib.file_digest(f,"sha256").hexdigest()
    return {"source":"OpenStreetMap contributors","license":"ODbL-1.0","sourcePbfSha256":digest,"features":result}


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--pbf",required=True);p.add_argument("--source",required=True);p.add_argument("--output",required=True)
    a=p.parse_args()
    result=extract(a.pbf,json.loads(Path(a.source).read_text(encoding="utf-8")))
    Path(a.output).write_text(json.dumps(result,separators=(",",":"),ensure_ascii=False),encoding="utf-8")
    print("Mapped roadside features",len(result["features"]))
