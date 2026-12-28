"""Build exact four BGT/3DBAG keeper homes, preserving only relative modeled geometry."""
from pathlib import Path
import argparse,hashlib,json,numpy as np
from shapely.geometry import shape,Polygon,MultiPoint
from shapely.ops import unary_union
from shapely import transform,constrained_delaunay_triangles
from pyproj import Transformer
A=argparse.ArgumentParser();A.add_argument('--bgt',type=Path,required=True);A.add_argument('--bag',type=Path,required=True);a=A.parse_args()
root=Path(__file__).resolve().parents[1]
ids=['0518100000337805','0518100000280494','0518100000221076','0518100000214886']
F=Transformer.from_crs(4326,28992,always_xy=True).transform
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
def triangulate(rings):
 # Source CityJSON face lies in one plane; preserve its original 3D vertices.
 rr=[np.asarray(r) for r in rings];origin=rr[0][0];u=None;n=None
 for i in range(1,len(rr[0])):
  if n is not None:break
  for j in range(i+1,len(rr[0])):
   t=rr[0][i]-origin;cross=np.cross(t,rr[0][j]-origin)
   if np.linalg.norm(cross)>1e-8:u=t/np.linalg.norm(t);n=cross/np.linalg.norm(cross);break
 assert n is not None
 v=np.cross(n,u);allp=np.concatenate(rr);project=lambda p:(float((p-origin)@u),float((p-origin)@v))
 projected=[list(map(project,r)) for r in rr];poly=Polygon(projected[0],projected[1:]);assert poly.is_valid and poly.area>0
 faces=constrained_delaunay_triangles(poly);assert abs(sum(t.area for t in faces.geoms)-poly.area)<1e-6
 look={project(p):p for p in allp};out=[]
 for tri in faces.geoms:
  p=[look[xy] for xy in list(tri.exterior.coords)[:-1]]
  # Preserve original orientation by comparing local source plane.
  if np.dot(np.cross(p[1]-p[0],p[2]-p[0]),n)<0:p[1],p[2]=p[2],p[1]
  out += list(p)
 return out
light=json.loads((root/'assets/simulated-coast-scheveningen-lighthouse-source.mjs').read_text(encoding='utf-8').split('export const SCHEVENINGEN_LIGHTHOUSE_SOURCE=')[1].strip().rstrip(';'));E,N=light['regionOriginRD'];lightFootprint=Polygon([(E+x,N-z) for x,z in light['ringXZ']]);objects=[];bgtfiles={}
for id in ids:
 hits=[(j,f) for f in a.bgt.glob('78000_457000-pand-*.json') for j in json.loads(f.read_bytes())['features'] if j['properties'].get('bag_pnd')==id and not j['properties'].get('eind_registratie') and j['properties'].get('status')=='bestaand' and not j['properties'].get('termination_date')];assert len(hits)==1
 j,f=hits[0];b=transform(shape(j['geometry']),F,interleaved=False);bgtfiles[f.name]=sha(f)
 p=a.bag/('qa-keeper-'+id+'.json');q=json.loads(p.read_bytes());assert q['metadata']['metadata']['referenceSystem'].endswith('/7415')
 c=q['feature']['CityObjects']['NL.IMBAG.Pand.'+id];at=c['attributes'];assert at['status']=='Pand in gebruik' and at['oorspronkelijkbouwjaar']==1875 and at['b3_kwaliteitsindicator'] and at['b3_rmse_lod22']<.2
 t=q['metadata']['transform'];v=np.asarray(q['feature']['vertices'])*t['scale']+t['translate'];assert len(c['children'])==1;c=q['feature']['CityObjects'][c['children'][0]];g=next(k for k in c['geometry'] if k['lod']=='2.2');surfaces=g['semantics']['surfaces'];fcs=[];groups={'GroundSurface':[],'RoofSurface':[],'WallSurface':[]}
 for shell,vals in zip(g['boundaries'],g['semantics']['values']):
  for rings,k in zip(shell,vals):
   typ=surfaces[k]['type'];assert typ in groups;rs=[v[r] for r in rings];groups[typ].append(rs)
   if typ=='GroundSurface':fcs.append(Polygon(rs[0][:,:2],[r[:,:2] for r in rs[1:]]))
 allp=np.concatenate([r for group in groups.values() for rings in group for r in rings]);ground=unary_union(fcs);iou=b.intersection(ground).area/b.union(ground).area;haus=b.hausdorff_distance(ground);assert iou>.99 and haus<.105
 lightClearance=MultiPoint(allp[:,:2]).convex_hull.distance(lightFootprint);assert lightClearance>3.0
 base=min(p[2] for rings in groups['GroundSurface'] for r in rings for p in r);roof=max(p[2] for rings in groups['RoofSurface'] for r in rings for p in r);assert 7.3<roof-base<7.7
 bounds=[float(min(allp[:,0])),float(min(allp[:,1])),float(max(allp[:,0])),float(max(allp[:,1]))];o=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2]
 local=lambda p:[round(float(p[0]-o[0]),3),round(float(p[2]-base),3),round(float(o[1]-p[1]),3)]
 wall=[x for f in groups['WallSurface'] for pt in triangulate(f) for x in local(pt)];roofverts=[x for f in groups['RoofSurface'] for pt in triangulate(f) for x in local(pt)];edges=[[local(p),local(r[(i+1)%len(r)])] for rings in groups['GroundSurface'] for r in rings for i,p in enumerate(r)];assert len(wall)>0 and len(roofverts)>0 and len(edges)>0
 objects.append({'id':id,'originRD':o,'bboxRD':bounds,'foundationEdges':edges,'wall':wall,'roof':roofverts,'roofType':'slanted','sourceGroundIoU':round(iou,6),'minimumLighthouseClearanceM':round(lightClearance,4),'BGTGeometryHausdorffM':round(haus,5),'rmseM':at['b3_rmse_lod22'],'relativeHeightM':round(float(roof-base),3),'temporaryBase':float(base),'bgtId':j['id'],'sourceSHA256':sha(p)})
for group, indices in enumerate([(0,2),(1,3)]):
 datum=min(objects[i]['temporaryBase'] for i in indices)
 for i in indices:
  m=objects[i];m['pair']=group;m['relativePairBaseM']=round(m.pop('temporaryBase')-datum,3)
out={'schema':'vride.simulated-coast-city.v1','name':'Scheveningen lightkeepers homes, Zeekant 7-8 & 10-11 (1875)','regionOriginRD':[78341.80421,457912.54174],'routeIds':['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken','sim-coast-hoeken-scheveningen','sim-coast-scheveningen-hoeken'],'models':objects,'sourceReference':'https://www.monumentenzorgdenhaag.nl/monumenten/zeekant-7-8101112','sourceBGTFilesSHA256':bgtfiles,'attribution':'PDOK BGT CC0; 3DBAG by TU Delft 3D Geoinformation Research Group and 3DGI CC BY 4.0, modified relative geometry; representative finishes informed by Den Haag monument register.'}
(root/'assets/simulated-coast-keeper-homes-source.mjs').write_text('// Exact public source geometry in relative runtime coordinates. No source absolute ground height.\nexport const COAST_KEEPER_HOMES_SOURCE='+json.dumps(out,separators=(',',':'))+';\n',encoding='utf-8')
print([(m['id'],m['sourceGroundIoU'],m['BGTGeometryHausdorffM'],m['relativeHeightM'],(len(m['wall'])+len(m['roof']))//9) for m in objects])
