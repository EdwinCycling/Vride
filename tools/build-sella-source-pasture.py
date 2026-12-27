"""Representative small grazing flocks on official mapped BZ mixed meadow/pasture and open grassland areas.
Source geometry confirms land-cover only, not current livestock, species or individual positions.
"""
import argparse,hashlib,json,math,pathlib,random
import numpy as np
from shapely.geometry import shape,Point,LineString,MultiLineString,box
A=argparse.ArgumentParser();A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--poses',type=pathlib.Path,required=True);A.add_argument('--road-axes',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();O=[716527.4756763623,5155429.7860590685];ext=box(O[0]-6660,O[1]-6660,O[0]+6660,O[1]+6660);roads=MultiLineString([LineString([(x+O[0],O[1]-z) for x,z in v]).simplify(.8,preserve_topology=False) for v in json.loads(a.road_axes.read_text())]);corridor=roads.buffer(160,quad_segs=4);p=json.loads(a.poses.read_text());f=p['sim-sellaronda-forward'];g=f['cells'];H=np.array(f['h']).reshape(g+1,g+1);step=f['size']/g;poses=[]
for d,r in p.items():
 for st,x,y in r['poses']:
  q=np.array([y[0]-x[0],y[2]-x[2]]);q/=np.linalg.norm(q);poses.append((d,st,x[0],x[2],q[0],q[1]))
P=np.array([v[2:] for v in poses]);
def ground(x,z):
 u=(x+6660)/step;v=(z+6660)/step;i=int(u);j=int(v);b=u-i;c=v-j;return H[j,i]*(1-b)*(1-c)+H[j,i+1]*b*(1-c)+H[j+1,i]*(1-b)*c+H[j+1,i+1]*b*c
features={};codes={};files=[]
for path in sorted((a.source_dir/'bz-ring-20km-official-land-buildings').glob('landcover-*.json')):
 raw=path.read_bytes();ids=[]
 for q in json.loads(raw)['features']:
  prop=q['properties'];c=prop['CODE'];i=prop['ID'];
  if c not in (32300,32400):continue
  g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if g.area<5000 or not g.intersects(corridor) or not g.intersects(ext):continue
  if i not in features or features[i].area<g.area:features[i]=g;codes[i]=c
  ids.append(i)
 if ids:files.append({'file':path.name,'sha256':hashlib.sha256(raw).hexdigest(),'sourceIDs':ids})
candidates=[];stage=[0,0,0,0]
for i,g in features.items():
 q=g.buffer(-12).intersection(corridor).intersection(ext);E,N,e,n=q.bounds if not q.is_empty else (0,0,0,0)
 for ni in range(int(N//24),int(n//24)+1):
  for ei in range(int(E//24),int(e//24)+1):
   x=ei*24-O[0];z=O[1]-ni*24;pt=Point(ei*24,ni*24)
   if not q.contains(pt):continue
   stage[0]+=1
   if not 38<=roads.distance(pt)<=125:continue
   stage[1]+=1
   h=ground(x,z);s=max(abs(ground(x+9,z)-h),abs(ground(x-9,z)-h),abs(ground(x,z+9)-h),abs(ground(x,z-9)-h))
   if h>2050 or s>1.8:continue
   stage[2]+=1
   v=np.array([x,z])-P[:,:2];dist=np.linalg.norm(v,axis=1);dot=(v*P[:,2:]).sum(axis=1)/np.maximum(dist,1e-8);visible=(dot>.82)&(dist>35)&(dist<230);score=np.where(visible,dot/np.maximum(dist,20),0);best=int(np.argmax(score));
   if score[best]>.003:candidates.append((float(score[best]),i,x,z,best))
print('stages',stage,'candidate pasture centers',len(candidates),'mapped features',len(features),flush=True);selected=[];sites=[]
for s,i,x,z,best in sorted(candidates,reverse=True):
 if any(j==i or math.hypot(X-x,Z-z)<600 for j,X,Z in selected):continue
 g=features[i].buffer(-2);rng=random.Random(i*6007);anchors=[]
 for _ in range(250):
  angle=rng.random()*math.tau;r=4+9*math.sqrt(rng.random());X=x+r*math.cos(angle);Z=z+r*math.sin(angle);pt=Point(X+O[0],O[1]-Z);h=ground(X,Z)
  if not g.contains(pt) or roads.distance(pt)<36 or any(math.hypot(X-v[0],Z-v[1])<2.8 for v in anchors) or max(abs(ground(X+.8,Z)-h),abs(ground(X-.8,Z)-h),abs(ground(X,Z+.8)-h),abs(ground(X,Z-.8)-h))>.22:continue
  anchors.append([round(X,2),round(Z,2),round(rng.random()*math.tau,3),rng.randrange(1,2**30)])
  if len(anchors)>=8:break
 if len(anchors)<5:continue
 selected.append((i,x,z));sites.append({'sourceID':i,'sourceLanduseCode':codes[i],'center':[round(x,2),round(z,2)],'representativeRoots':anchors,'suggestedPose':list(poses[best][:2]),'sourceAreaM2':round(features[i].area,2)});print('site',i,sites[-1]['center'],len(anchors),sites[-1]['suggestedPose'],flush=True)
 if len(sites)>=4:break
out={'schema':'vride.sella-bz-representative-pasture.v1','originEPSG25832':O,'sourceLanduseCodes':[32300,32400],'sourceFiles':files,'sites':sites,'representativeOnly':True,'currentAnimalsSurveyed':False,'visualOnly':True};a.out.write_text('// Official BZ mixed meadow/pasture and open grassland areas, representative original staging; no surveyed animals.\nexport const SELLA_PASTURE_SOURCE=Object.freeze('+json.dumps(out,separators=(',',':'))+');\n',encoding='utf-8');print('sites',len(sites),'animals',sum(len(q['representativeRoots']) for q in sites),'packet',a.out.stat().st_size)
