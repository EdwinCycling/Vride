import json,numpy as np,pathlib,math
class CubicHermiteSpline:
 def __init__(self,x,y,d):self.x=x;self.y=y;self.d=d
 def __call__(self,t):
  x=self.x;y=self.y;d=self.d;i=np.clip(np.searchsorted(x,t)-1,0,len(x)-2);h=x[i+1]-x[i];q=(t-x[i])/h;return (2*q**3-3*q**2+1)*y[i]+(q**3-2*q**2+q)*h*d[i]+(-2*q**3+3*q**2)*y[i+1]+(q**3-q**2)*h*d[i+1]
 def derivative(self):return lambda t:(self(t+.001)-self(t-.001))/.002
from shapely.geometry import LineString
root=pathlib.Path('.');a=np.load(root/'glandon-source-crown-profile-audit.npz');data=json.load(open(root/'glandon-expanded-alignment-plane-audit-v2.json'))['rows'];prior={r['row']:r['centreCandidate'][0] for r in json.load(open(root/'glandon-horizontal-alignment-candidates.json'))['rows']};out=[]
for win in sorted({r['window'] for r in data}):
 Q=[r for r in data if r['window']==win]; cs=[r['candidates'] for r in Q]; ids=np.array([r['row']for r in Q]);ds=a['source_station'][ids];
 if any(not c for c in cs): print(win,'HOLD missing broad plane');continue
 cs[0]=[c for c in cs[0]if c['offset']==0];cs[-1]=[c for c in cs[-1]if c['offset']==0]
 if not cs[0] or not cs[-1]:print(win,'HOLD no measured zero endpoints');continue
 def cost(c,i):return 2*c['p80']+.012*abs(c['CrossPct'])+.012*abs(c['offset']) + (.15*(c['offset']-prior[ids[i]])**2 if ids[i] in prior else 0)
 states={(0,): (cost(cs[0][0],0),[cs[0][0]])}
 for k in range(1,len(cs)):
  new={}
  for _,(v,path) in states.items():
   p=path[-1]['offset'];pp=path[-2]['offset'] if len(path)>1 else p
   for c in cs[k]:
    z=c['offset'];step=z-p;prev=p-pp
    if abs(step)>1.25 or abs(step-prev)>1.2:continue
    val=v+cost(c,k)+.12*step**2+.4*(step-prev)**2;key=(p,z)
    if key not in new or val<new[key][0]:new[key]=(val,path+[c])
  states=new
  if not states:break
 if not states:print(win,'HOLD no continuity path');continue
 val,best=min(states.values(),key=lambda x:x[0]);offset=np.array([c['offset']for c in best]);ders=np.gradient(offset,ds);ders[[0,-1]]=0;ss=np.linspace(ds[0],ds[-1],math.ceil((ds[-1]-ds[0])/1)+1);offset_s=CubicHermiteSpline(ds,offset,ders)(ss);offder=CubicHermiteSpline(ds,offset,ders).derivative()(ss);chain=a['source_chain'];st=a['source_chain_station'];xy=np.column_stack([np.interp(ss,st,chain[:,i])for i in [0,1]]);N=np.column_stack([np.interp(ss,ds,a['source_normals'][ids,i])for i in [0,1]]);N/=np.linalg.norm(N,axis=1)[:,None];newxy=xy+N*offset_s[:,None];orig=LineString(xy);new=LineString(newxy);assert np.linalg.norm(newxy[[0,-1]]-xy[[0,-1]],axis=1).max()<1e-8
 zz=np.interp(ss,ds,np.array([c['z']for c in best])+a['datum_shift'][ids]);np.savez_compressed(root/(win+'-source-axis-geometric-candidate.npz'),original_station=ss,oldxyz=np.column_stack([xy[:,0],np.interp(ss,ds,a['source_road_egm2008'][ids]),xy[:,1]]),candidate_xyz=np.column_stack([newxy[:,0],zz,newxy[:,1]]),offset=offset_s)
 row=dict(window=win,sourceRows=ids.tolist(),offsets=offset.tolist(),directPlaneZNGF=[c['z']for c in best],directPlaneP80=[c['p80']for c in best],originalM=orig.length,candidateM=new.length,deltaM=new.length-orig.length,maximumOffsetM=float(max(abs(offset_s))),maximumLateralDerivative=float(max(abs(offder))),simple=new.is_simple,endpointOffsets=[float(offset_s[0]),float(offset_s[-1])],status='HOLD non-riding geometric candidate; require visual pavement evidence and canonical profile/terrain sync')
 out.append(row);print(win,'candidate',row['originalM'],row['deltaM'],row['maximumOffsetM'],row['simple'],offset.tolist())
(root/'glandon-continuous-axis-candidate-v2.json').write_text(json.dumps(out,indent=2))
