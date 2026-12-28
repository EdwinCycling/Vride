"""Build a directed Ventoux study from an OSM extract. No network access."""
import argparse, collections, heapq, json, math
from pathlib import Path
from pyproj import Transformer
from shapely import STRtree, make_valid
from shapely.geometry import LineString, Point, Polygon


def build(raw):
    project = Transformer.from_crs(4326, 2154, always_xy=True).transform
    origin = project(5.180825, 44.124012)
    coords, adj, refs = {}, collections.defaultdict(list), collections.defaultdict(set)
    allowed = {'primary','secondary','tertiary','unclassified','residential','living_street'}
    for way in raw['ways']:
        t = way['tags']; typ = t.get('highway')
        if typ not in allowed or t.get('access') in {'no','private','customers'} or t.get('bicycle') == 'no':
            continue
        if t.get('surface') in {'gravel','fine_gravel','dirt','earth','ground','unpaved','sand','mud','grass','compacted'}:
            continue
        direction = t.get('oneway:bicycle', t.get('oneway', 'yes' if t.get('junction') == 'roundabout' else 'no'))
        for node, ll in zip(way['nodes'], way['coordinates']):
            coords.setdefault(node, project(*ll)); refs[node].add(t.get('ref',''))
        for a,b in zip(way['nodes'], way['nodes'][1:]):
            length = math.dist(coords[a], coords[b])
            if not length: continue
            if direction not in {'-1','reverse'}: adj[a].append((b,length,way))
            if direction not in {'yes','true','1'}: adj[b].append((a,length,way))

    def snap(ll, ref):
        p = project(*ll)
        return min((n for n in coords if ref in refs[n]), key=lambda n: math.dist(coords[n],p))

    anchors = {
        'bedoin': snap((5.1806559,44.1240383),'D 974'),
        'malaucene': snap((5.1321258,44.1732744),'D 974'),
        'sault': snap((5.4087581,44.0918084),'D 164'),
        'summit': snap((5.2783976,44.1739649),'D 974'),
    }
    common = [n for n in coords if {'D 974','D 164'} <= refs[n]]
    if not common: raise ValueError('Missing D974/D164 junction')
    anchors['reynard'] = min(common,key=lambda n: math.dist(coords[n],project(5.31899,44.15234)))

    def route(a,b,preferred=None,exclude=()):
        dist={a:0}; prev={}; queue=[(0,a)]
        while queue:
            d,n=heapq.heappop(queue)
            if d!=dist[n]: continue
            if n==b: break
            for m,length,way in adj[n]:
                t=way['tags']; ref=t.get('ref','')
                if ref in exclude and min(math.dist(coords[n],coords[a]),math.dist(coords[m],coords[b])) > 450: continue
                penalty=1 if t['highway'] in {'primary','secondary','tertiary'} else 1.16 if t['highway']=='unclassified' else 1.7
                if preferred and ref not in preferred: penalty+=30
                nd=d+length*penalty
                if nd<dist.get(m,math.inf): dist[m]=nd; prev[m]=(n,way); heapq.heappush(queue,(nd,m))
        if b not in dist: raise ValueError('No legal path: '+a+' '+b)
        path=[b]; ways=[]
        while path[-1]!=a:
            p,w=prev[path[-1]]; ways.append(w['id']); path.append(p)
        return path[::-1],ways[::-1]

    exclusions=('D 974','D 164','D 164 A','D 164TER')
    definitions={
      'bedoin-reynard':('bedoin','reynard',{'D 974'},()),
      'reynard-summit':('reynard','summit',{'D 974'},()),
      'malaucene-summit':('malaucene','summit',{'D 974'},()),
      'sault-reynard':('sault','reynard',{'D 164','D 164 A','D 164TER'},()),
      'bedoin-malaucene':('bedoin','malaucene',None,exclusions),
      'bedoin-sault':('bedoin','sault',None,exclusions),
    }
    paths={}; pairways={}; neighbors=collections.defaultdict(set)
    for name,(a,b,preferred,exclude) in definitions.items():
        for label,start,end in [(name,a,b),(name+'-back',b,a)]:
            ns,ways=route(anchors[start],anchors[end],preferred,exclude)
            paths[label]=(ns,ways)
            for x,y,w in zip(ns,ns[1:],ways):
                key=tuple(sorted((x,y))); pairways.setdefault(key,set()).add(w)
                neighbors[x].add(y); neighbors[y].add(x)
    # Keep route endpoints and physical intersections. A single road is drawn once
    # even when used by several itineraries or ridden in the opposite direction.
    breaks=set(anchors.values()) | {n for n,nb in neighbors.items() if len(nb)!=2}
    legal={(a,b) for a,items in adj.items() for b,_,_ in items}
    chain_for={}; edges=[]
    for start in sorted(breaks):
        for second in sorted(neighbors[start]):
            if (start,second) in chain_for: continue
            nodes=[start,second]; previous,current=start,second
            while current not in breaks:
                nxt=next(n for n in neighbors[current] if n!=previous)
                nodes.append(nxt); previous,current=current,nxt
            edge_id='ventoux-road-'+str(len(edges)+1)
            pts=[[round(coords[n][0]-origin[0],2),round(origin[1]-coords[n][1],2)] for n in nodes]
            distances=[0]
            for a,b in zip(pts,pts[1:]): distances.append(round(distances[-1]+math.dist(a,b),2))
            wayids=sorted({w for a,b in zip(nodes,nodes[1:]) for w in pairways[tuple(sorted((a,b)))]})
            edges.append({'id':edge_id,'from':nodes[0],'to':nodes[-1],'points':pts,'stations':distances,
                          'lengthMeters':distances[-1],'osmWayIds':wayids,
                          'allowedDirections':{'forward':all((a,b) in legal for a,b in zip(nodes,nodes[1:])),
                                               'reverse':all((b,a) in legal for a,b in zip(nodes,nodes[1:]))}})
            for a,b in zip(nodes,nodes[1:]): chain_for[a,b]=edge_id; chain_for[b,a]='-'+edge_id
    by_id={e['id']:e for e in edges}
    itineraries={}
    for name,(ns,_) in paths.items():
        tokens=[]
        for a,b in zip(ns,ns[1:]):
            token=chain_for[a,b]
            if not tokens or tokens[-1]!=token: tokens.append(token)
        itineraries[name]=tokens
    # Keep buildings within 200 m and habitat polygons within 600 m of roads.
    lines=[LineString([(p[0],p[1]) for p in edge['points']]) for edge in edges]
    tree=STRtree(lines)
    def local(ll):
        x,y=project(*ll); return (x-origin[0],origin[1]-y)
    def close(geom, distance):
        return len(tree.query(geom,predicate='dwithin',distance=distance))>0
    features=[]
    def add_feature(ident,t,poly):
        kind=None
        if 'building' in t and t['building']!='no': kind='building'
        elif t.get('natural') in {'wood','scrub','bare_rock','scree'}: kind=t['natural']
        elif t.get('landuse') in {'forest','vineyard','orchard','farmland','meadow'}: kind=t['landuse']
        # The mapped DGAC radome is a distinctive summit landmark outside the
        # ordinary roadside building buffer. Its actual OSM footprint is kept.
        if not kind or poly.is_empty or (ident!='308901454' and not close(poly,600 if kind!='building' else 200)): return
        if not poly.is_valid: poly=make_valid(poly)
        def polygons(g):
            if g.geom_type=='Polygon': yield g
            elif hasattr(g,'geoms'):
                for part in g.geoms: yield from polygons(part)
        for p in polygons(poly):
            if p.area<4: continue
            tags={k:t[k] for k in ('name','building','building:levels','height','amenity','tourism','landuse','natural','ele') if k in t}
            ring=lambda coords:[[round(x,1),round(z,1)] for x,z in coords]
            features.append({'osmId':ident,'kind':kind,'ring':ring(p.exterior.coords),
                             'holes':[ring(h.coords) for h in p.interiors],'tags':tags})
    for w in raw['ways']:
        if len(w['coordinates'])<4 or w['nodes'][0]!=w['nodes'][-1]: continue
        t=w['tags']
        if not ('building' in t or t.get('natural') in {'wood','scrub','bare_rock','scree'} or
                t.get('landuse') in {'forest','vineyard','orchard','farmland','meadow'}): continue
        add_feature(w['id'],t,Polygon([local(ll) for ll in w['coordinates']]))
    for rel in raw.get('relations',[]):
        outers=[Polygon([local(ll) for ll in r]) for r in rel['rings']['outer'] if len(r)>=4]
        inners=[Polygon([local(ll) for ll in r]) for r in rel['rings']['inner'] if len(r)>=4]
        for outer in outers:
            holes=[list(h.exterior.coords) for h in inners if outer.covers(h.representative_point())]
            add_feature(rel['id'],rel['tags'],Polygon(outer.exterior.coords,holes))
    pois=[]
    for n in raw['nodes']:
        t=n['tags']; name=t.get('name')
        if not name or not (t.get('place') in {'town','village','hamlet'} or t.get('tourism') in {'hotel','guest_house','viewpoint'} or t.get('amenity') in {'restaurant','cafe','bar'} or t.get('natural')=='peak'): continue
        x,z=local(n['coordinates'])
        if close(Point(x,z),300):
            pois.append({'osmId':n['id'],'point':[round(x,1),round(z,1)],'tags':{k:t[k] for k in ('name','place','tourism','amenity','natural','ele') if k in t}})
    # Named establishments mapped as polygons use a point inside their actual
    # footprint. Prefer an existing named OSM node when both describe one place.
    def add_place(ident,t,polygon):
        name=t.get('name')
        if not name or not (t.get('tourism') in {'hotel','guest_house','viewpoint'} or
                            t.get('amenity') in {'restaurant','cafe','bar'}): return
        if not polygon.is_valid: polygon=make_valid(polygon)
        if polygon.is_empty or not close(polygon,300): return
        p=polygon.representative_point(); point=[round(p.x,1),round(p.y,1)]
        if any(q['tags'].get('name')==name and math.dist(q['point'],point)<100 for q in pois): return
        pois.append({'osmId':ident,'point':point,'sourceType':'area-interior',
                     'tags':{k:t[k] for k in ('name','tourism','amenity') if k in t}})
    for w in raw['ways']:
        if len(w['nodes'])>=4 and w['nodes'][0]==w['nodes'][-1] and (
            w['tags'].get('tourism') in {'hotel','guest_house','viewpoint'} or
            w['tags'].get('amenity') in {'restaurant','cafe','bar'}):
            add_place(w['id'],w['tags'],Polygon([local(ll) for ll in w['coordinates']]))
    for rel in raw.get('relations',[]):
        for outer in rel['rings']['outer']:
            if len(outer)>=4:
                add_place(rel['id'],rel['tags'],Polygon([local(ll) for ll in outer]))
    nodes={n:{'point':[round(coords[n][0]-origin[0],2),round(origin[1]-coords[n][1],2)]} for n in breaks}
    for name,n in anchors.items(): nodes[n]['name']=name
    return {'schema':'vride.ventoux.study.v1','projection':'EPSG:2154','origin':list(origin),
      'source':{'name':'OpenStreetMap contributors','license':'ODbL-1.0','url':'https://www.openstreetmap.org/copyright','extract':'Geofabrik Provence-Alpes-Côte d’Azur'},
      'anchors':anchors,'nodes':nodes,'edges':edges,'itineraries':itineraries,'features':features,'pois':pois}

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--input',required=True); p.add_argument('--output',required=True)
    args=p.parse_args()
    result=build(json.loads(Path(args.input).read_text(encoding='utf-8-sig')))
    Path(args.output).write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
    print(len(result['edges']),'roads,',len(result['features']),'area features,',len(result['pois']),'places')
