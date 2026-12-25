"""Reproducible, offline four-pass cycling route proof; not runtime route data."""
import argparse, heapq, hashlib, json, math, pathlib
from collections import defaultdict, Counter
from pyproj import Geod, Transformer
from shapely.geometry import LineString
G=Geod(ellps='WGS84')
START=308652921
PASSES=[('Gardena',1623822124),('Sella',272338771),('Pordoi',3564946399),('Campolongo',245803472)]
REFS={'SS242','SS243','SS244','SS48','SR48','SP244'}
EXTRA={1198654845,119032704,468099383,1303306453,1303306454,1303306455}

def distance(a,b): return G.inv(a['lon'],a['lat'],b['lon'],b['lat'])[2]
def allowed(w):
 t=w['tags']; return (t.get('ref','').replace(' ','') in REFS or w['id'] in EXTRA) and t.get('highway') in ('primary','primary_link') and t.get('bicycle') not in ('no','private') and t.get('access') not in ('no','private')
def graph(source):
 nodes={e['id']:e for e in source if e['type']=='node'}; edges=defaultdict(list); ways={e['id']:e for e in source if e['type']=='way' and allowed(e)}
 for w in ways.values():
  t=w['tags']; o=t.get('oneway','yes' if t.get('junction')=='roundabout' else 'no'); bike=t.get('oneway:bicycle',o)
  for a,b in zip(w['nodes'],w['nodes'][1:]):
   d=distance(nodes[a],nodes[b]);
   if bike!='-1': edges[a].append((b,d,w['id']))
   if bike not in ('yes','1','true'): edges[b].append((a,d,w['id']))
 return nodes,edges,ways

def shortest(graph,a,b):
 q=[(0,a)]; dist={a:0}; prev={}
 while q:
  d,u=heapq.heappop(q)
  if d!=dist[u]: continue
  if u==b: break
  for v,c,w in graph[u]:
   n=d+c
   if n<dist.get(v,math.inf): dist[v]=n;prev[v]=(u,w);heapq.heappush(q,(n,v))
 if b not in dist: raise ValueError(f'No path {a} -> {b}')
 out=[]; u=b
 while u!=a:
  v,w=prev[u];out.append((u,w));u=v
 return list(reversed(out))

def candidate(source):
 nodes,edges,ways=graph(source); road_nodes=set(edges)|{b for edge in edges.values() for b,_,_ in edge}
 anchors=[]
 for name,id in PASSES:
  n=nodes[id]; match=id if id in road_nodes else min(road_nodes,key=lambda i:distance(n,nodes[i])); gap=distance(n,nodes[match]); assert gap<80, (name,gap)
  anchors.append({'name':name,'markerId':id,'roadNodeId':match,'gapMeters':round(gap,2),'markerElevationTag':n.get('tags',{}).get('ele')})
 result={}
 for direction in ['counterclockwise','clockwise']:
  ordered=anchors if direction=='counterclockwise' else anchors[::-1]; chain=[START]+[a['roadNodeId'] for a in ordered]+[START]; path=[]
  for a,b in zip(chain,chain[1:]):path.extend(shortest(edges,a,b))
  ids=[START]+[i for i,w in path]; ws=[w for i,w in path]; lens=[distance(nodes[a],nodes[b]) for a,b in zip(ids,ids[1:])]; line=LineString([(nodes[i]['lon'],nodes[i]['lat']) for i in ids]); print(direction,len(ids),sum(lens)/1000,'unique',len(set(ids)), 'simple',line.is_simple, Counter(ways[w]['tags'].get('ref','junction') for w in ws)); assert 45000<sum(lens)<60000
  assert len(set(ids))==len(ids)-1 and line.is_simple
  result[direction]={'nodeIds':ids,'edgeWayIds':ws,'distanceMeters':round(sum(lens),2),'largestNodeGapMeters':round(max(lens),2),'passes':ordered,'rigidStructures':[{'edgeIndex':i,'wayId':w,'bridge':ways[w]['tags'].get('bridge'),'tunnel':ways[w]['tags'].get('tunnel'),'layer':ways[w]['tags'].get('layer')} for i,w in enumerate(ws) if any(k in ways[w]['tags'] for k in ('bridge','tunnel','layer'))]}
 return result

def main():
 p=argparse.ArgumentParser();p.add_argument('--raw',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 files=['osm-roads.json','osm-junctions.json','osm-missing.json']; raw=[json.loads((a.raw/f).read_text(encoding='utf-8-sig')) for f in files]; merged={(e['type'],e['id']):e for r in raw for e in r['elements']}; source=list(merged.values()); result=candidate(source)
 # Preserve full original ways used, plus entire original node geometry for those ways; not mere selected polylines.
 used={w for r in result.values() for w in r['edgeWayIds']}; ways=[e for e in source if e['type']=='way' and e['id'] in used]; ids={i for w in ways for i in w['nodes']}|{i for _,i in PASSES}; ids|={e['id'] for e in source if e['type']=='node' and e.get('tags',{}).get('place') in ('town','village','hamlet')}; items=ways+[e for e in source if e['type']=='node' and e['id'] in ids]; print('source elements',len(items)); assert candidate(items)==result
 def write(name,obj): (a.out/name).write_text(json.dumps(obj,ensure_ascii=True,separators=(',',':'))+'\n',encoding='utf-8')
 write('sellaronda-osm-source.json',{'license':'ODbL-1.0','attribution':'OpenStreetMap contributors','sourceMetadata':[{'file':f,'sha256':hashlib.sha256((a.raw/f).read_bytes()).hexdigest(),'osm3s':r['osm3s']} for f,r in zip(files,raw)],'elements':items})
 write('sellaronda-candidate.json',{'status':'review-only-not-activated','roadElevationStatus':'unavailable; no invented terrain or road Z','startNodeId':START,'directions':result})
if __name__=='__main__':main()
