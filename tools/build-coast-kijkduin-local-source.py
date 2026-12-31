"""Reproducible, source-only local context; input archived BGT/AHN6 tile JSONs."""
import argparse,hashlib,json,math,pathlib,base64,collections
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon,LineString
from shapely.ops import split
P=argparse.ArgumentParser();P.add_argument('archive',type=pathlib.Path);P.add_argument('--area',choices=['kijkduin','scheveningen'],default='kijkduin');P.add_argument('--out',type=pathlib.Path);a=P.parse_args();a.out=a.out or pathlib.Path(f'assets/simulated-coast-{a.area}-local-source.mjs')
CENTER=(74318.30,453060.36) if a.area=='kijkduin' else (78102.62,456824.89);R=150; models=[];trees=[];hashes={};reject={};counts={'buildings':0,'trees':0}
m=json.loads((a.archive/'manifest.json').read_text());tiles={};semanticHashes={};
for tile in (['74000_452000','74000_453000'] if a.area=='kijkduin' else ['77000_456000','78000_456000']):
 raw=(a.archive/(tile+'.json')).read_bytes();j=json.loads(raw);hashes[tile]=hashlib.sha256(raw).hexdigest();E,N=j['originRD'];assert j['schema']=='vride/coast-context-tile-v5' and j['sourceRoadChanged'] is False
 assert hashes[tile]==m['tiles'][tile]['contextSHA256']
 data=(a.archive/(tile+'.semantic.u8')).read_bytes();semanticHashes[tile]=hashlib.sha256(data).hexdigest();assert semanticHashes[tile]==m['tiles'][tile]['semanticSHA256'] and len(data)==1000000;tiles[tile]=data
 for b in j['buildingFootprintsBGT_DSMStatisticalRoof']:
  x,z=b['centroid'];cx,cz=E+x,N-z
  if math.dist((cx,cz),CENTER)>R:continue
  counts['buildings']+=1
  rings=[[(p[0]-x,p[1]-z) for p in ring] for ring in b['rings']];poly=Polygon(rings[0],rings[1:]);eave=b['eaveNAPAuthored']-b['rawGroundMedianNAP'];ridge=b['roofP90NAP']-b['rawGroundMedianNAP'];pitch=b['roofShapeAuthored']=='pitched';
  if not poly.is_valid or poly.area<30 or b['rawRoofValidSamples']<30 or not 2.4<=eave<=10.5 or not eave<=ridge<=13 or (pitch and ridge-eave>4.5):reject[b['id']]='source geometry/roof quality';continue
  # Relative mass from height quantiles, not roof survey; pitched shape follows the
  # archived authored ridge axis, splitting each exact footprint before triangulation.
  ux,uz=b['ridgeAxis'];length=math.hypot(ux,uz);ux/=length;uz/=length;vx,vz=-uz,ux
  project=lambda p:p[0]*vx+p[1]*vz
  ps=list(poly.exterior.coords);lo=min(map(project,ps));hi=max(map(project,ps));mid=(lo+hi)/2
  def top(p):
   if not pitch:return eave
   return ridge-(ridge-eave)*min(1,abs(project(p)-mid)/max(.1,(hi-lo)/2))
  line=LineString([(mid*vx-100*ux,mid*vz-100*uz),(mid*vx+100*ux,mid*vz+100*uz)])
  parts=list(split(poly,line).geoms) if pitch else [poly];roof=[];wall=[];edges=[]
  def vertex(p,h):return [round(p[0],3),round(h,3),round(p[1],3)]
  for piece in parts:
   for tri in constrained_delaunay_triangles(piece).geoms:
    for p in list(tri.exterior.coords)[:3]:roof+=vertex(p,top(p))
  for ring in [poly.exterior,*poly.interiors]:
   for p,q in zip(list(ring.coords),list(ring.coords)[1:]):
    edges.append([vertex(p,0),vertex(q,0)]);u,v=project(p)-mid,project(q)-mid
    r=None
    if pitch and u*v<0:r=(p[0]+(q[0]-p[0])*u/(u-v),p[1]+(q[1]-p[1])*u/(u-v))
    for p1,q1 in ([(p,r),(r,q)] if r else [(p,q)]):
     A,B,C,D=vertex(p1,0),vertex(q1,0),vertex(q1,top(q1)),vertex(p1,top(p1));wall+=A+B+C+A+C+D
  bx,bz,ex,ez=poly.bounds
  models.append({'id':b['id'],'originRD':[round(cx,3),round(cz,3)],'bboxRD':[round(cx+bx,3),round(cz-ez,3),round(cx+ex,3),round(cz-bz,3)],'wall':wall,'roof':roof,'foundationEdges':edges,'roofType':'slanted' if pitch else 'flat','sourceAreaM2':b['areaM2'],'roofRelativeM':[round(eave,3),round(ridge,3)],'sourceRoofSamples':b['rawRoofValidSamples']})
 for x,z,g,h,w,seed,id,d in j['treesBGTExactXY_DSMHeightObserved']:
  p=(E+x,N-z)
  if math.dist(p,CENTER)>R:continue
  counts['trees']+=1
  if 2.5<=h<=20 and 1<=w<=11:trees.append([round(p[0],3),round(p[1],3),h,w,id])
ids=['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken','sim-coast-hoeken-scheveningen','sim-coast-scheveningen-hoeken']
out={'schema':'vride.simulated-coast-city.v1','source':'BGT active footprint and AHN6 DSM roof statistics (representative shapes, not 3DBAG), archive verified 2026-12-25','sourceTileSHA256':hashes,'attribution':'PDOK Kadaster BGT CC0, AHN6 DSM/DTM CC BY4.0 AHN; source-relative representative roof and facade','regionOriginRD':CENTER,'routeIds':ids,'sourceCounts':counts,'reject':reject,'models':sorted(models,key=lambda m:m['id'])}
# Exact 1 m source semantic crop, north-to-south. Keep raw class IDs so the
# source query can guard buildings/urban tree roots independently of shader.
B=(74160,452900,74480,453220) if a.area=='kijkduin' else (77940,456660,78260,456980);W=B[2]-B[0];H=B[3]-B[1]
def sample(e,n):
 E,N=math.floor(e/1000)*1000,math.floor(n/1000)*1000
 return tiles.get(f'{E}_{N}',bytes())[int(999-math.floor(n-N))*1000+math.floor(e-E)]
mask=bytes(sample(e+.5,n+.5) for n in range(B[3]-1,B[1]-1,-1) for e in range(B[0],B[2]));packed=[]
for v in mask:
 if packed and packed[-1]==v and packed[-2]<255:packed[-2]+=1
 else:packed.extend([1,v])
meta={'boundsRD':B,'width':W,'height':H,'stepM':1,'semanticTileSHA256':semanticHashes,'semanticCounts':dict(collections.Counter(mask)),'maskSHA256':hashlib.sha256(mask).hexdigest()}
a.out.write_text(('// Archived public BGT/AHN6 derivative. Relative roofs, not surveyed architecture.\nexport const COAST_KIJKDUIN_LOCAL_SOURCE='+json.dumps(out,separators=(',',':'))+';\nexport const COAST_KIJKDUIN_LOCAL_TREE_ANCHORS='+json.dumps(sorted(trees,key=lambda t:t[4]),separators=(',',':'))+';\nexport const COAST_KIJKDUIN_LOCAL_MASK_META='+json.dumps(meta,separators=(',',':'))+';\nexport const COAST_KIJKDUIN_LOCAL_MASK_RLE='+json.dumps(base64.b64encode(bytes(packed)).decode())+';\n').replace('COAST_KIJKDUIN_LOCAL','COAST_'+a.area.upper()+'_LOCAL'))
print(counts,'models',len(models),'trees',len(trees),'reject',reject)
