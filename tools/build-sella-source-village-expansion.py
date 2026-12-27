import argparse,base64,hashlib,json,pathlib,math,collections
import numpy as np
import shapely
from shapely.geometry import shape,LineString
from shapely.geometry.polygon import orient
from shapely.ops import split
A=argparse.ArgumentParser();A.add_argument('--eligible',type=pathlib.Path,required=True);A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();a.out.mkdir(parents=True,exist_ok=True)
O=[716527.4756763623,5155429.7860590685];anchors={'Gardena':(715291.547,5158971.074),'Colfosco':(718834.358,5159606.211),'Corvara':(720324.64,5159125.19)};rows=json.loads(a.eligible.read_text());selected=[];geometry=[];reasons=collections.Counter();
for q in sorted(rows,key=lambda q:(q['use']=='residential',q['centerDistance'],q['id'])):
 g=shape(q['geometry']);cap=min(3.2,max(1.2,math.sqrt(q['area'])*.27));
 if q['groundSpread']>cap-.10:reasons['conservativeFoundation']+=1;continue
 if any(g.distance(b)<.15 for b in geometry):reasons['adjacentFootprint']+=1;continue
 q['foundationCapM']=round(cap,3);selected.append(q);geometry.append(g)
 if len(selected)>=160:break
# Stable near ranking for detailed regional facade subset; no more than 35 atlases.
richEligible=[q for i,q in enumerate(selected) if q['use']=='residential' and all(i==j or geometry[i].distance(b)>.8 for j,b in enumerate(geometry))];rich={q['id'] for q in sorted(richEligible,key=lambda q:q['centerDistance'])[:35]}
def random(k,s):return int(hashlib.sha256(f'{k}:{s}'.encode()).hexdigest()[:8],16)/0xffffffff
buildings=[];uses=collections.Counter();zones=collections.Counter();roofTypes=collections.Counter();triangles=0
for q,g in zip(selected,geometry):
 g=orient(g,sign=1.);cent=g.centroid;cx,cy=cent.x,cent.y;zone=min(anchors,key=lambda s:math.hypot(cx-anchors[s][0],cy-anchors[s][1]));zone=zone if math.hypot(cx-anchors[zone][0],cy-anchors[zone][1])<1900 else 'Regional';rr=list(g.minimum_rotated_rectangle.exterior.coords);a0,b0=max(zip(rr[:-1],rr[1:]),key=lambda v:math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1]));dx,dy=b0[0]-a0[0],b0[1]-a0[1];L=math.hypot(dx,dy);u=np.array([dx/L,dy/L]);n=np.array([-u[1],u[0]]);p0=np.array([cx,cy]);coords=np.array(g.exterior.coords);side=(coords-p0)@n;halfWidth=max(abs(side.min()),abs(side.max()),1.);width=2*halfWidth;area=q['area'];r=random(q['id'],'height');use=q['use'];flat=use=='industrial' or use=='commerceAndServices' and area>450 and random(q['id'],'roof')>.5
 if use=='industrial':eave=4.8+2.6*r;rise=.10 if flat else min(2.4,width*.15)
 elif use=='agriculture':eave=3.6+1.9*r;rise=min(3.0,max(1.2,width*.24))
 elif use=='commerceAndServices':eave=6.2+min(3.5,area/200)*.72+1.2*r;rise=.12 if flat else min(3.3,max(1.3,width*.24))
 else:eave=4.6+min(2.7,area/95)*.70+1.25*r;rise=min(3.1,max(1.1,width*.25))
 def roofY(p):return eave+rise if flat else eave+rise*(1-min(1,abs((np.array(p)-p0)@n)/halfWidth))
 def pt(p,y):return [p[0]-O[0],y,O[1]-p[1]]
 wall=[];roof=[]
 for A,B in zip(coords[:-1],coords[1:]):
  da=(A-p0)@n;db=(B-p0)@n;edge=[A]
  if not flat and da*db<0:edge.append(A+(B-A)*(da/(da-db)))
  edge.append(B)
  for X,Y in zip(edge[:-1],edge[1:]):
   x0,y0=pt(X,0),pt(Y,0);x1,y1=pt(X,roofY(X)),pt(Y,roofY(Y));wall.extend([*x0,*y0,*y1,*x0,*y1,*x1])
 line=LineString([p0-u*300,p0+u*300]);parts=[g] if flat else [q for q in split(g,line).geoms if q.geom_type=='Polygon'];roofArea=0.
 for part in parts:
  for tri in shapely.constrained_delaunay_triangles(part).geoms:
   tri=orient(tri,sign=1.);c=list(tri.exterior.coords)[:3];roof.extend([v for p in c for v in pt(p,roofY(p))]);roofArea+=tri.area
 assert abs(roofArea-area)<max(.001,area*.00001),(q['id'],roofArea,area)
 # BZ measured source polygon + original representative roof/wall geometry; not a measured height.
 make=lambda arr:base64.b64encode(np.array(arr,dtype='<f4').tobytes()).decode();tag=hashlib.sha256(('BZ-ring-'+str(q['id'])).encode()).hexdigest()[:12];buildings.append({'id':'bz-'+tag,'sourceId':q['id'],'sourceZone':zone,'zone':zone if q['id'] in rich else 'Regional','use':use,'packet':q['tile'],'sourceAreaM2':area,'sourceFootprint':[[round(x-O[0],5),round(O[1]-y,5)]for x,y in g.exterior.coords[:-1]],'representativeEaveM':round(eave,3),'representativeRoofRiseM':round(rise,3),'roofType':'flat' if flat else 'gable','foundationCapM':q['foundationCapM'],'wall':make(wall),'roof':make(roof)});uses[use]+=1;zones[zone]+=1;roofTypes['flat' if flat else 'gable']+=1;triangles+=(len(wall)+len(roof))//9
meta=[{'file':f.name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}for f in sorted((a.source_dir/'bz-ring-20km-official-land-buildings').glob('building-*.json')) if f.name in {q['tile']for q in selected}]
source={'originEPSG25832':O,'sourceBuildings':len(buildings),'sourceFiles':meta,'detailedFacadeBudget':len(rich),'useCounts':dict(uses),'zoneCounts':dict(zones),'roofCounts':dict(roofTypes),'triangles':triangles,'reasons':dict(reasons),'representativeHeights':True,'visualOnly':True,'buildings':buildings};print({k:v for k,v in source.items() if k not in ['buildings','sourceFiles']});(a.out/'simulated-sella-village-expansion-source.mjs').write_text('// BZ mapped exact footprint with original representative building shape.\nexport const SELLA_VILLAGE_EXPANSION_SOURCE='+json.dumps(source,separators=(',',':'))+';\n',encoding='utf-8')
