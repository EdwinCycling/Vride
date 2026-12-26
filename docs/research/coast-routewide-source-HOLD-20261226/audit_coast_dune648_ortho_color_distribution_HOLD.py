import json,pathlib,numpy as np
from shapely.geometry import shape
from shapely.ops import unary_union
from shapely import contains_xy
r=pathlib.Path('.');q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');a=np.load(r/'coast-dune648-ortho-semantic-source-local-HOLD.npz');B=json.load(open(r/'coast-routewide-context-32512-80m-BGT-HOLD.json'));X,Y=np.meshgrid(q['X'],q['Y']);R=a['meanRGB'].astype(float);lum=.2126*R[:,:,0]+.7152*R[:,:,1]+.0722*R[:,:,2];D=q['DSM']-q['DTM'];M=q['roiMask'];by={}
for f in B['features']:by.setdefault(f['label'],[]).append(shape(f['geometry']))
for k,v in by.items():
 m=M&contains_xy(unary_union(v),X,Y);print(k,int(m.sum()),'RGB median',np.median(R[m],axis=0),'luma quantiles',np.percentile(lum[m],[0,10,25,50,75,90,95,100]),'chroma median',np.median((R.max(axis=2)-R.min(axis=2))[m]),flush=True)
 if k.endswith(':duin'):
  for lo,hi in [(0,70),(70,90),(90,110),(110,130),(130,150),(150,170),(170,190),(190,210),(210,256)]:
   t=m&(lum>=lo)&(lum<hi);f=t&np.isfinite(D)
   print('  ',lo,hi,int(t.sum()),np.median(R[t],axis=0)if t.any()else None,'DSM-DTM',np.percentile(D[f],[25,50,75,95])if f.any()else None)
