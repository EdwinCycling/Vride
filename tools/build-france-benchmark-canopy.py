"""Derive bounded representative canopy peak placements from official source
vegetation envelopes and complete paired IGN LIDAR HD MNS/MNT. No raw image,
source absolute altitude, exact trunk coordinates or individual-tree assertion."""
import argparse,json,hashlib,pathlib,math,collections
import numpy as np
from shapely import force_2d,make_valid,contains_xy,union_all
from shapely.geometry import shape, Point, box, Polygon
p=argparse.ArgumentParser();p.add_argument('--source-root',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();root=a.source_root;m=json.loads((root/'manifest.json').read_text());origin=(954495.8,6459032.305);b=m['bbox'];w=b[2]-b[0];h=b[3]-b[1];features={};rasters={}
for j in m['jobs']:
 raw=(root/j['file']).read_bytes();assert hashlib.sha256(raw).hexdigest()==j['sha256'];k=j['feature'];
 if k in ['MNT','MNS']:
  arr=np.frombuffer(raw,dtype='<f4').reshape(h,w);assert np.isfinite(arr).all() and (arr>0).all() and (arr<4000).all();rasters[k]=arr
 else:
  d=json.loads(raw);assert d['numberMatched']==d['numberReturned']==len(d['features'])==j['numberMatched'];features[k]=d['features']
height=rasters['MNS']-rasters['MNT'];X,Y=np.meshgrid(np.arange(w)+b[0]+.5, b[3]-.5-np.arange(h));benchmark=Point(957705.44,6476800.88);bound=box(b[0]+8,b[1]+8,b[2]-8,b[3]-8);protected=[]
for typ,pad in [('batiment',2.5),('surface_hydrographique',2.5),('troncon_hydrographique',3),('construction_lineaire',1.5)]:
 for f in features[typ]:protected.append(make_valid(force_2d(shape(f['geometry']))).buffer(pad))
protected=union_all(protected)
# 3x3 robust peak criterion, not a single lidar spike; source relative target
# height is the upper percentile of the local nine valid cells. Crown center
# remains approximate surface canopy peak, never a surveyed trunk.
pad=np.pad(height,1,constant_values=-999);neighbours=np.lib.stride_tricks.sliding_window_view(pad,(3,3));local_max=neighbours.max(axis=(-2,-1));local_med=np.median(neighbours,axis=(-2,-1));peak=(height>=local_max-.001)&(height>=2.8)&(height<=26)&(local_med>=.58*height)&(local_med>=2.2)
def parts(g,kind):return [g] if g.geom_type==kind else [x for q in getattr(g,'geoms',[]) for x in parts(q,kind)]
def polygonRings(g):
 def ring(r):return [[round(x-origin[0],2),round(origin[1]-y,2)] for x,y in list(r.coords)[:-1]]
 return [[ring(p.exterior),*[ring(r) for r in p.interiors]] for p in parts(g,'Polygon') if p.area>1]
selected=[];candidates=[];reject=collections.Counter();accepted_global=[];safeScene=bound.intersection(benchmark.buffer(380))
for f in sorted(features['zone_de_vegetation'],key=lambda x:x['properties']['cleabs']):
 pr=f['properties'];id=pr['cleabs'];nature=pr['nature'];g=make_valid(force_2d(shape(f['geometry'])));acc=pr.get('precision_planimetrique');
 if nature not in ['Bois','Haie'] or not isinstance(acc,(int,float)) or not 0<acc<=5 or not g.intersects(safeScene):continue
 # Exclude buildings, water and linear structures BEFORE canopy candidates.
 g=g.intersection(safeScene).difference(protected)
 if g.area<14:continue
 mask=contains_xy(g,X,Y)&peak;ys,xs=np.where(mask);rows=[];local=[]
 for i,j in sorted(zip(ys,xs),key=lambda q:(-height[q[0],q[1]],q[0],q[1])):
  xx,yy=float(X[i,j]),float(Y[i,j]);point=Point(xx,yy);hh=float(np.percentile(neighbours[i,j],90));
  # Existing broadleaf proxy envelopes max ~3.61m radial at 9.16m height.
  # The source tree peak is not assumed to be a trunk; full representative
  # crown must fit within exact safe polygon around approximate center.
  radius=3.72*hh/9.04+.22;clearance=point.distance(g.boundary)
  if clearance<radius or not 2.8<=hh<=21.5:reject['height_or_source_crown']+=1;continue
  # Modest organic overlap only, no duplicate mature canopy peaks.
  if any(math.hypot(xx-q[0],yy-q[1])<max(2.4,.78*(radius+q[2])) for q in accepted_global):reject['spacing']+=1;continue
  row=dict(sourceId=id,nature=nature,x=round(xx-origin[0],2),z=round(origin[1]-yy,2),heightM=round(hh,2),canopyPeakM=round(float(height[i,j]),2),radiusLimitM=round(clearance,2),nominalRadiusM=round(radius-.22,2),sampleMedianM=round(float(local_med[i,j]),2));rows.append(row);local.append((xx,yy,radius));accepted_global.append((xx,yy,radius))
  if len(rows)>=32:break
 if len(rows)<2:continue
 selected.append(dict(id=id,nature=nature,planAccuracyM=acc,areaM2=round(g.area,2),rings=polygonRings(g),count=len(rows),relativeHeightRange=[min(q['heightM'] for q in rows),max(q['heightM'] for q in rows)]));candidates.extend(rows)
result=dict(schema='vride-france-marmotte-benchmark-canopy-v1',sourceProduct='IGN BD TOPO V3; IGN LiDAR HD MNS/MNT 1m',sourceLicense='IGN Licence Ouverte v2.0',sourceCatalog='https://geoservices.ign.fr/bdtopo',sourceJobs=m['jobs'],sourceAbsoluteElevationImported=False,individualTreesSurveyed=False,placementIsApproximateCanopyPeak=True,sourceHeightRelative=True,originEPSG2154=origin,benchmarkStationM=56550,bboxEPSG2154=b,sourceExtentRadiusM=380,sourcePolygonCount=len(selected),sourceCanopyCount=len(candidates),polygons=selected,candidates=candidates,rejected=dict(reject));assert len(candidates)>=10;a.out.write_text('// IGN Licence Ouverte v2.0. Representative canopy peaks, relative measured heights only.\nexport const FRANCE_BENCHMARK_CANOPY='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8');print('selected source polygons',len(selected),'approx canopy candidates',len(candidates),'by kind',collections.Counter(x['nature'] for x in candidates),'rejected',reject,'bytes',a.out.stat().st_size,hashlib.sha256(a.out.read_bytes()).hexdigest());print([(x['id'],x['nature'],x['count'],x['relativeHeightRange']) for x in selected])
