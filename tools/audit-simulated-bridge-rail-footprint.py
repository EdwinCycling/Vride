"""Independent 2-D swept box footprint check on exported rail audit data.
Requires numpy and shapely; it does not call the JS clearance planner.
"""
import json,sys,numpy as np
from shapely.geometry import Polygon,LineString,Point
from shapely.strtree import STRtree
raw=json.load(open(sys.argv[1]))
for ident,obj in raw.items():
 p=np.array([(a['x'],a['z']) for a in obj['points']]);y=np.array([a['y'] for a in obj['points']]);rights=np.array([(a['x'],a['z']) for a in obj['rights']]);a=p-rights*3.5;b=p+rights*3.5;tris=[Polygon([a[i],b[i],a[i+1]]) for i in range(len(p)-1)]+[Polygon([b[i],a[i+1],b[i+1]]) for i in range(len(p)-1)];tree=STRtree(tris);lengths=[];hits=[]
 for rail in obj['rails']['panels']:
  A,B=rail['a'],rail['b'];x=np.array([A['x'],A['z']]);z=np.array([B['x'],B['z']]);l=np.linalg.norm(z-x);lengths.append(l);direction=(z-x)/l;poly=LineString([x-direction*.04,z+direction*.04]).buffer(.05,cap_style=2)
  for k in tree.query(poly,predicate='intersects'):
   j=k%(len(p)-1)
   if max(y[j:j+2]) < min(A['y'],B['y'])-.44 or min(y[j:j+2])>max(A['y'],B['y'])+1.16:continue
   if poly.intersection(tris[k]).area>1e-6:hits.append(('rail',j))
 for post in obj['rails']['posts']:
  assert post['baseY']<post['y'] and post['baseY']>post['y']-.36,post
  poly=Point(post['x'],post['z']).buffer(.061)
  for k in tree.query(poly,predicate='intersects'):
   j=k%(len(p)-1)
   if max(y[j:j+2])<post['baseY']-.08 or min(y[j:j+2])>post['y']+1.16:continue
   if poly.intersection(tris[k]).area>1e-6:hits.append(('post',j))
 print(ident,'rail_length_m',round(sum(lengths),1),'min/avg/max_panel',round(min(lengths),2),round(sum(lengths)/len(lengths),2),round(max(lengths),2),'independent intersections',len(hits),hits[:5],flush=True)
 assert not hits,ident
