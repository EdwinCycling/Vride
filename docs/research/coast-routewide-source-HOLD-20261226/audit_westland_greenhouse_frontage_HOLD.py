import json,pathlib,numpy as np
from shapely.geometry import shape, Point,Polygon,LineString
from shapely.ops import unary_union
r=pathlib.Path('.');d=json.load(open(r/'coast-source-ribbon-window-r2-HOLD.json'));rows=np.array(d['sections'][0]['rows']);origin=np.array(d['originRD']);L=np.c_[rows[:,5],-rows[:,7]]+origin;R=np.c_[rows[:,17],-rows[:,19]]+origin;guard=Polygon(np.r_[L,R[::-1]])
out=[]
for f in json.load(open(r/'westland-greenhouse-source-fit-HOLD.json')):
 id=f['BAG'];G=shape(json.load(open(r/f'westland-roof-{id}-geometry-HOLD.json'))['footprint']);a=np.load(r/f'westland-roof-{id}-HOLD.npz');x=a['X'];y=a['Y']; D=a['DTM']; perimeter=G.exterior; st=np.arange(.5,perimeter.length,1);outrows=[]
 for m in st:
  p=perimeter.interpolate(m);aa=perimeter.interpolate(max(0,m-.1));bb=perimeter.interpolate(min(perimeter.length,m+.1));u=np.array([bb.x-aa.x,bb.y-aa.y]);u/=np.linalg.norm(u);n=u[::-1]*[-1,1];p0=np.array([p.x,p.y]); n=n if not G.covers(Point(p0+n*.1)) else -n
  values=[]
  for offset in [.55,1,1.5,2]:
   q=p0+n*offset;j=np.argmin(abs(x-q[0]));k=np.argmin(abs(y-q[1]));z=D[k,j];
   if np.isfinite(z) and np.linalg.norm(q-np.array([x[j],y[k]]))<=.36: values.append(float(z))
  support=bool(len(values)>=2 and abs(np.median(values)-f['baseNAP'])<=.5);outrows.append([round(float(m),3),p.x,p.y,float(guard.distance(p)),support,values])
 rr=[v for v in outrows if v[3]<=40]; fin=[v for v in rr if v[4]]; allfin=[v for v in outrows if v[4]];out.append(dict(BAG=id,frontageCount=len(rr),frontageSupported=len(fin),perimeter=len(outrows),supported=len(allfin),rows=outrows));print(id,len(fin),len(rr),len(allfin),len(outrows),flush=True)
(r/'westland-greenhouse-frontage-ground-HOLD.json').write_text(json.dumps(out,indent=2))
