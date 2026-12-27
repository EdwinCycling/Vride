"""Bounded public IGN BD TOPO mapped Glandon/Croix/Huez/Bourg building massing.
Footprint identities and measured relative height preserved. No raw XYZ or
invented precision for roofs/materials. Near route source footprints all;
context buildings deterministic subset; source roads remain authoritative.
"""
import argparse,base64,hashlib,json,pathlib,math,collections
import numpy as np
from shapely import make_valid,STRtree
from shapely.geometry import shape,LineString
p=argparse.ArgumentParser();p.add_argument('--source-root',type=pathlib.Path,required=True);p.add_argument('--existing-root',type=pathlib.Path,required=True);p.add_argument('--route',type=pathlib.Path,default=pathlib.Path('assets/simulated-routes/france.json'));p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();origin=(954495.8,6459032.305)
roots=[a.source_root,a.existing_root/'glandon-full-protection',a.existing_root/'huez-far-context-protection'];jobs=[];unique={}
for root in roots:
 m=json.loads((root/'manifest.json').read_bytes())
 for j in m['jobs']:
  if j.get('feature')!='batiment':continue
  b=(root/j['file']).read_bytes();assert hashlib.sha256(b).hexdigest()==j['sha256'];v=json.loads(b);assert v['numberMatched']==v['numberReturned']==len(v['features'])==j['numberMatched'];jobs.append(dict(j,region=root.name))
  for x in v['features']:unique.setdefault(x['properties']['cleabs'],x)
existingText=pathlib.Path('assets/simulated-galibier-village-source.mjs').read_text(encoding='utf-8');existing=json.loads(existingText.split(' = ',1)[1].strip().rstrip(';'));protected={m['id'] for m in existing['models']}|{'BATIMENT0000000301376433'}
route=json.loads(a.route.read_bytes());ids=[k for k in route['axes'] if any(s in k for s in ['glandon','croix','huez','summit-connector']) and k.startswith('sim-')];axes=[]
for k in ids:
 q=np.frombuffer(base64.b64decode(route['axes'][k]),dtype='<i4').reshape(-1,2)/10
 if k=='sim-marmotte-glandon':q=q[:4595]
 if k=='sim-marmotte-croix':q=q[:4901]
 axes.append(LineString(np.column_stack([origin[0]+q[:,0],origin[1]-q[:,1]])))
chunks=[LineString(list(a.coords)[i:i+100]) for a in axes for i in range(0,len(a.coords)-1,99) if len(a.coords)-i>=2];tree=STRtree(chunks);rows=[];counts=collections.Counter();uses=collections.Counter();known=0;roofKnown=0
for id,f in sorted(unique.items()):
 if id in protected:counts['existing_source_protected']+=1;continue
 pr=f['properties'];h=pr.get('hauteur');g=make_valid(shape(f['geometry']))
 if g.is_empty or g.area<12 or pr.get('etat_de_l_objet')!='En service' or not isinstance(h,(float,int)) or not 1.8<=h<=28:counts['invalid_or_height_missing']+=1;continue
 d=g.distance(chunks[tree.nearest(g)])
 if d<5.2:counts['source_road_conflict']+=1;continue
 if d>160:counts['outside_bounded_corridor']+=1;continue
 # Retain ALL vetted near <=80m, stable quarter of context 80..160m.
 if d>80 and int(hashlib.sha256(id.encode()).hexdigest()[:8],16)%4!=0:counts['context_thinned']+=1;continue
 if g.geom_type not in ['Polygon','MultiPolygon']:counts['unsupported_polygon']+=1;continue
 gp=list(g.geoms) if g.geom_type=='MultiPolygon' else [g];parts=[];area0=g.area;c=g.centroid;x0=round(c.x-origin[0],2);z0=round(origin[1]-c.y,2)
 for q in gp:
  if q.area<4:continue
  q=q.simplify(.08,preserve_topology=True)
  if q.geom_type!='Polygon' or q.is_empty:continue
  def ring(seq):return [[round((x-origin[0]-x0)*100),round((origin[1]-y-z0)*100)] for x,y,*_ in list(seq)[:-1]]
  rings=[ring(q.exterior.coords)]+[ring(r.coords) for r in q.interiors if shape({'type':'Polygon','coordinates':[list(r.coords)]}).area>2]
  if len(rings[0])<3:continue
  mrr=q.minimum_rotated_rectangle;pts=list(mrr.exterior.coords);a0,b0=max(zip(pts,pts[1:]),key=lambda v:math.hypot(v[1][0]-v[0][0],v[1][1]-v[0][1]));ang=math.atan2(-(b0[1]-a0[1]),b0[0]-a0[0]);rect=q.area/max(mrr.area,.001);parts.append(dict(rings=rings,angle=round(ang,5),rectangularity=round(rect,4)))
 if not parts:counts['empty_reduced']+=1;continue
 lo=pr.get('altitude_minimale_toit');hi=pr.get('altitude_maximale_toit');rise=round(hi-lo,2) if isinstance(lo,(float,int)) and isinstance(hi,(float,int)) and .6<=hi-lo<=min(6,h-1.6) else None
 if rise is not None:roofKnown+=1
 floors=pr.get('nombre_d_etages');floors=int(floors) if isinstance(floors,(float,int)) and 1<=floors<=10 else None
 use=pr.get('usage_1') or 'Indiff\u00e9renci\u00e9';nature=pr.get('nature') or 'Indiff\u00e9renci\u00e9e';uses[use]+=1;known+=d<=80
 rows.append(dict(id=id,center=[x0,z0],height=round(h,2),roofRange=rise,floors=floors,usage=use,nature=nature,wallMaterialCode=pr.get('materiaux_des_murs'),roofMaterialCode=pr.get('materiaux_de_la_toiture'),light=bool(pr.get('construction_legere')),distanceToSourceAxis=round(d,3),areaM2=round(area0,2),parts=parts))
packet=dict(schema='vride-france-west-villages-v1',sourceProduct='IGN BD TOPO V3 batiment',sourceCatalog='https://geoservices.ign.fr/bdtopo',sourceLicense='Licence Ouverte v2.0',sourceLicenseUrl='https://www.etalab.gouv.fr/licence-ouverte-open-licence/',sourceJobs=jobs,originEPSG2154=origin,routeFilterIds=ids,routeSourceSHA256=hashlib.sha256(a.route.read_bytes()).hexdigest(),sourceAbsoluteElevationImported=False,sourceFootprintIdentity=True,sourceHeightRelative=True,roofShapeMeasured=False,selection=dict(rawUnique=len(unique),nearM=80,contextM=160,nearAll=known,roofRangeKnown=roofKnown,selected=len(rows),excluded=dict(counts),usages=dict(uses)),models=rows)
a.out.write_text('// IGN Licence Ouverte v2.0, mapped footprint identities and relative source heights only.\nexport const FRANCE_WEST_VILLAGE_SOURCE = '+json.dumps(packet,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8');print(json.dumps(packet['selection'],ensure_ascii=False));print('bytes',a.out.stat().st_size,hashlib.sha256(a.out.read_bytes()).hexdigest())
