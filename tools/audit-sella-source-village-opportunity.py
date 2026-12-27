import argparse,pathlib,json,collections,numpy as np
from shapely.geometry import shape,box,LineString,Point
A=argparse.ArgumentParser();A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--road-axes',type=pathlib.Path,required=True);A.add_argument('--source-poses',type=pathlib.Path,required=True);A.add_argument('--existing',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();src=a.source_dir;O=[716527.4756763623,5155429.7860590685];road=[LineString([(x+O[0],O[1]-z) for x,z in ax]) for ax in json.loads(a.road_axes.read_text())];old=json.loads(a.existing.read_text());oldRects=[box(O[0]+x-2,O[1]-Z-2,O[0]+X+2,O[1]-z+2)for x,z,X,Z in old['buildings']]+[Point(O[0]+x,O[1]-z).buffer(r+3,quad_segs=4)for x,z,r in old['plants']+old['pilot']];v=next(iter(json.loads(a.source_poses.read_text()).values()));N=v['cells'];H=np.array(v['h']).reshape(N+1,N+1);step=v['size']/N;half=v['size']/2


def ground(e,n):
 x=e-O[0];z=O[1]-n;u=np.clip((x+half)/step,0,N-1e-6);v=np.clip((z+half)/step,0,N-1e-6);i,j=int(u),int(v);u-=i;v-=j;return H[j,i]*(1-u)*(1-v)+H[j,i+1]*u*(1-v)+H[j+1,i]*(1-u)*v+H[j+1,i+1]*u*v
source={};reason=collections.Counter();uses=collections.Counter();out=[]
for f in sorted((src/'bz-ring-20km-official-land-buildings').glob('building-*.json')):
 for q in json.loads(f.read_text())['features']:
  k=q['properties']['ID'];g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if g.geom_type!='Polygon' or g.is_empty:continue
  if k not in source or source[k][0].area<g.area:source[k]=(g,q['properties']['CURRENT_USE'],f.name)
for k,(g,use,tile) in source.items():
 if g.area<25 or g.area>1800 or len(g.interiors)>0:reason['shape']+=1;continue
 d=min(l.distance(g) for l in road);cent=g.centroid;dc=min(l.distance(cent) for l in road)
 if d<40 or dc>300:reason['road_distance']+=1;continue
 if any(g.intersects(r) for r in oldRects):reason['existing_source']+=1;continue
 e,n,E,Nn=g.bounds
 if max(E-e,Nn-n)>52:reason['shape']+=1;continue
 y=[ground(X,Z) for X in np.linspace(e,E,5) for Z in np.linspace(n,Nn,5)]
 if max(y)-min(y)>3.2:reason['steep']+=1;continue
 out.append({'id':k,'use':use,'area':g.area,'distance':d,'centerDistance':dc,'center':[cent.x,cent.y],'groundSpread':max(y)-min(y),'tile':tile,'geometry':g.__geo_interface__});uses[use]+=1
print('unique',len(source),'eligible',len(out),'uses',uses,'blocked',reason);print('within 150m',sum(q['centerDistance']<150 for q in out),'within 240m',sum(q['centerDistance']<240 for q in out));print('clusters',collections.Counter((int(q['center'][0]//500),int(q['center'][1]//500))for q in out).most_common(10));a.out.write_text(json.dumps(out),encoding='utf-8')
