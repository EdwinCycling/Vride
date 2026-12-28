from __future__ import annotations
import json, struct, zlib, sys, time
from pathlib import Path

# Read the public OSM PBF wire format without requiring native dependencies.
def varint(buf, pos):
    value = 0
    shift = 0
    while True:
        b = buf[pos]
        pos += 1
        value |= (b & 127) << shift
        if b < 128:
            return value, pos
        shift += 7
        if shift > 70:
            raise ValueError("Invalid varint")

def signed(n):
    return (n >> 1) ^ -(n & 1)

def fields(buf):
    p = 0
    while p < len(buf):
        tag, p = varint(buf, p)
        wire = tag & 7
        if wire == 0:
            val, p = varint(buf, p)
        elif wire == 2:
            size, p = varint(buf, p)
            val = buf[p:p+size]
            p += size
        elif wire == 1:
            val = buf[p:p+8]; p += 8
        elif wire == 5:
            val = buf[p:p+4]; p += 4
        else:
            raise ValueError(f"Unknown wire type {wire}")
        yield tag >> 3, val

def packed(buf, zig=False):
    p = 0
    while p < len(buf):
        n, p = varint(buf, p)
        yield signed(n) if zig else n

def deltas(buf):
    total = 0
    for n in packed(buf, True):
        total += n
        yield total

def int64(n):
    return n - (1 << 64) if n >= (1 << 63) else n

def decode_tags(keys, vals, strings):
    return {strings[k]:strings[v] for k,v in zip(keys, vals) if k < len(strings) and v < len(strings)}

def wanted(tags):
    h = tags.get("highway")
    return (h in {"primary","secondary","tertiary","unclassified","residential","living_street","service"}
        or "building" in tags or tags.get("tourism") in {"hotel","guest_house","alpine_hut","hostel","viewpoint"}
        or tags.get("amenity") in {"restaurant","cafe","bar","fuel","shelter","parking"}
        or tags.get("place") in {"town","village","hamlet","suburb","locality"}
        or tags.get("natural") in {"peak","wood","scrub","bare_rock","scree"}
        or tags.get("landuse") in {"forest","vineyard","orchard","farmland","meadow"})

def assemble_rings(parts):
    """Join OSM multipolygon member ways by node ID, preserving real topology."""
    pending=[list(p) for p in parts if len(p)>1]; rings=[]
    while pending:
        ring=pending.pop()
        while ring[0]!=ring[-1]:
            for i,part in enumerate(pending):
                if ring[-1]==part[0]: ring.extend(part[1:])
                elif ring[-1]==part[-1]: ring.extend(part[-2::-1])
                elif ring[0]==part[-1]: ring=part[:-1]+ring
                elif ring[0]==part[0]: ring=part[:0:-1]+ring
                else: continue
                pending.pop(i);break
            else: return None
        if len(ring)>=4: rings.append(ring)
    return rings

def main(pbf, dest):
    # The extra margin preserves complete ways on the study boundary.
    west,south,east,north = 5.08,44.06,5.48,44.28
    nodes = {}
    pois = []
    ways = []
    way_refs = {}
    relations = []
    skipped_relations = 0
    blocks = 0
    with open(pbf, "rb") as f:
        while True:
            header_len = f.read(4)
            if not header_len: break
            size = struct.unpack(">I", header_len)[0]
            hdr = dict(fields(f.read(size)))
            blob = f.read(hdr[3])
            if hdr[1] != b"OSMData": continue
            b = dict(fields(blob))
            data = zlib.decompress(b[3]) if 3 in b else b.get(1)
            if data is None: raise ValueError("Unsupported PBF compression")
            block = list(fields(data))
            st = next(v for k,v in block if k == 1)
            strings = [v.decode("utf-8", "replace") for k,v in fields(st) if k == 1]
            gran = next((v for k,v in block if k == 17),100)
            lat_off = int64(next((v for k,v in block if k == 19),0))
            lon_off = int64(next((v for k,v in block if k == 20),0))
            def coord(lat,lon):
                return ((lon_off + gran*lon)*1e-9, (lat_off + gran*lat)*1e-9)
            for k, group in block:
                if k != 2: continue
                for kind, raw in fields(group):
                    if kind == 2:
                        dense = dict(fields(raw))
                        ids, lats, lons = deltas(dense[1]), deltas(dense[8]), deltas(dense[9])
                        kv = iter(packed(dense.get(10,b"")))
                        has_tags = bool(dense.get(10))
                        for ident,lat,lon in zip(ids,lats,lons):
                            x,y = coord(lat,lon)
                            tags = {}
                            if has_tags:
                                for key in kv:
                                    if key == 0: break
                                    val = next(kv)
                                    if key < len(strings) and val < len(strings):
                                        tags[strings[key]] = strings[val]
                            if west <= x <= east and south <= y <= north:
                                nodes[ident] = (round(x,7),round(y,7))
                                if tags and wanted(tags):
                                    pois.append({"id":str(ident),"coordinates":nodes[ident],"tags":tags})
                    elif kind == 1:
                        n = dict(fields(raw))
                        x,y = coord(signed(n[8]),signed(n[9]))
                        if west <= x <= east and south <= y <= north:
                            ident = signed(n[1]); nodes[ident] = (round(x,7),round(y,7))
                            tags=decode_tags(packed(n.get(2,b"")),packed(n.get(3,b"")),strings)
                            if tags and wanted(tags):
                                pois.append({"id":str(ident),"coordinates":nodes[ident],"tags":tags})
                    elif kind == 3:
                        w = dict(fields(raw))
                        tags = decode_tags(packed(w.get(2,b"")),packed(w.get(3,b"")),strings)
                        refs = list(deltas(w[8]))
                        if len(refs)<2 or not all(i in nodes for i in refs): continue
                        # Untagged member ways are required for forest multipolygons.
                        way_refs[w[1]]=refs
                        if wanted(tags):
                            ways.append({"id":str(w[1]),"nodes":[str(i) for i in refs],
                                         "coordinates":[nodes[i] for i in refs],"tags":tags})
                    elif kind == 4:
                        rel=dict(fields(raw))
                        tags=decode_tags(packed(rel.get(2,b"")),packed(rel.get(3,b"")),strings)
                        if tags.get("type")!="multipolygon" or not wanted(tags): continue
                        roles=list(packed(rel.get(8,b"")))
                        ids=list(deltas(rel.get(9,b"")))
                        types=list(packed(rel.get(10,b"")))
                        members={"outer":[],"inner":[]}; complete=True
                        for role,ident,typ in zip(roles,ids,types):
                            r=strings[role] if role<len(strings) else ""
                            if r not in {"outer","inner",""}: continue
                            if typ!=1 or ident not in way_refs: complete=False;break
                            members[r or "outer"].append(way_refs[ident])
                        rings={r:assemble_rings(parts) for r,parts in members.items()}
                        if not complete or not rings["outer"] or rings["inner"] is None:
                            skipped_relations+=1;continue
                        relations.append({"id":"r"+str(rel[1]),"tags":tags,
                            "rings":{r:[[nodes[n] for n in ring] for ring in rr] for r,rr in rings.items()}})
            blocks += 1
            if blocks % 2000 == 0: print(f"{blocks} blocks, {len(nodes)} local nodes, {len(ways)} ways",flush=True)
    Path(dest).write_text(json.dumps({"bbox":[west,south,east,north],"ways":ways,"nodes":pois,"relations":relations,"skippedRelations":skipped_relations},separators=(",",":"),ensure_ascii=False),encoding="utf-8")
    print(f"Extracted {len(ways)} ways and {len(pois)} points from {blocks} blocks",flush=True)
if __name__ == "__main__":
    main(sys.argv[1],sys.argv[2])
