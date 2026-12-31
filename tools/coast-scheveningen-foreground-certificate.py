"""Read-only exact source foreground study; neither result nor geometry enters runtime.
First: ... extract <urban source archive> <source JSON>; then run JS CPU probe;
then ... compare <physical JSONL> <archived BGT context directory>.
"""
import argparse,hashlib,json,pathlib,zipfile,math
import numpy as np
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
TARGET={'NL.IMBAG.Pand.0518100001630695-0','NL.IMBAG.Pand.0518100001630546-0'}
P=argparse.ArgumentParser();sub=P.add_subparsers(dest='mode',required=True);p=sub.add_parser('extract');p.add_argument('archive',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);p=sub.add_parser('compare');p.add_argument('physical',type=pathlib.Path);p.add_argument('bgt',type=pathlib.Path);a=P.parse_args()
if a.mode=='extract':
 U=a.archive/'urban-pdok-source';m=json.loads((U/'manifest-HOLD.json').read_text());tile=next(t for t in m['tiles'] if t['tile']=='76000_456000');f=U/'76000_456000.zip';assert hashlib.sha256(f.read_bytes()).hexdigest()==tile['sha256']
 with zipfile.ZipFile(f) as z:j=json.loads(z.read(z.namelist()[0]))
 verts=np.array(j['vertices'])*np.array(j['transform']['scale'])+np.array(j['transform']['translate']);objects=j['CityObjects'];out=[]
 for id in sorted(TARGET):
  o=objects[id];g=next(g for g in o['geometry'] if g.get('lod')=='2.2' and g.get('type')=='Solid');inds=[i for shell in g['boundaries'] for face in shell for ring in face for i in ring];vv=verts[inds];feet=[]
  for si,shell in enumerate(g['boundaries']):
   for fi,face in enumerate(shell):
    sem=g['semantics']['values'][si][fi];stype=g['semantics']['surfaces'][sem]['type'] if sem is not None else 'WallSurface'
    if stype=='GroundSurface':
     p=Polygon(verts[face[0]][:,:2],[verts[x][:,:2] for x in face[1:]]);assert p.is_valid and p.area>1e-6;feet.append(p)
  fp=unary_union(feet);assert fp.geom_type=='Polygon' and fp.is_valid;attr=objects[o['parents'][0]]['attributes'];out.append({'id':id,'center':list(fp.centroid.coords[0]),'area':fp.area,'bbox':list(fp.bounds),'rmse':attr.get('rf_rmse_lod22'),'relativeHeight':float(vv[:,2].max()-vv[:,2].min()),'rings':list(fp.exterior.coords)})
 a.out.write_text(json.dumps(out),encoding='utf-8');print('exact target source footprints',len(out),'tile sha',tile['sha256'])
else:
 rows=[json.loads(s) for s in a.physical.read_text(encoding='utf-8-sig').splitlines()];assert len(rows)==4;t='77000_456000';m=json.loads((a.bgt/'manifest.json').read_text());raw=(a.bgt/(t+'.json')).read_bytes();assert hashlib.sha256(raw).hexdigest()==m['tiles'][t]['contextSHA256'];j=json.loads(raw);E,N=j['originRD'];summary=[]
 for q in rows:
  edge=lambda a,side:(a['e']+side*a['rx']*a['r' if side>0 else 'l'],a['n']+side*a['rn']*a['r' if side>0 else 'l']);ps=[Polygon([edge(a,-1),edge(a,1),edge(b,1),edge(b,-1)]) for a,b in zip(q['roadRows'],q['roadRows'][1:]) if b['i']==a['i']+1];cut=unary_union([x for x in ps if x.is_valid and x.area>1e-8]);guard=cut.buffer(2);report=[]
  for b in q['sourceRings']:
   fp=Polygon(b['rings']);matches=[]
   for bb in j['buildingFootprintsBGT_DSMStatisticalRoof']:
    rings=[[(E+x,N-z) for x,z in v] for v in bb['rings']];bf=Polygon(rings[0],rings[1:]);overlap=fp.intersection(bf).area
    if overlap>1:matches.append((bb['id'],overlap,bf,bb['roofP90NAP']-bb['rawGroundMedianNAP']))
   c={'id':b['id'],'rmse':b['rmse'],'gapM':cut.distance(fp),'guardOverlapM2':guard.intersection(fp).area,'directIntrusionM2':cut.intersection(fp).area,'bgtMatches':[{'id':i,'overlapM2':v,'areaM2':f.area,'relativeRoofM':h}for i,v,f,h in matches]}
   if matches:
    B=unary_union([f for _,_,f,_ in matches]);c.update(bgtGapM=cut.distance(B),bgtGuardOverlapM2=guard.intersection(B).area)
   assert c['gapM']<2 and c['guardOverlapM2']>0 and b['rmse']>.6
   if matches:assert c['bgtGapM']<2 and c['bgtGuardOverlapM2']>0
   report.append(c)
  summary.append({'id':q['id'],'results':report})
 print(json.dumps(summary,indent=2));print('HOLD all four directions; no valid 2m geometry certificate')
