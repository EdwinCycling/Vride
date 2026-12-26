import json,pathlib,numpy as np
from shapely.geometry import shape,Polygon
from shapely.ops import unary_union
from shapely import contains_xy
r=pathlib.Path('.');q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');a=np.load(r/'coast-dune648-ortho-semantic-source-local-HOLD.npz');b=json.load(open(r/'coast-routewide-context-32512-80m-BGT-HOLD.json'));X,Y=np.meshgrid(q['X'],q['Y']);R=a['meanRGB'].astype(float);lum=.2126*R[:,:,0]+.7152*R[:,:,1]+.0722*R[:,:,2];D=q['DSM']-q['DTM'];roi=q['roiMask'];by={}
for f in b['features']:by.setdefault(f['label'],[]).append(shape(f['geometry']))
# 2m native source aggregation via 4x4 blocks, no direct RGB or aerial image in render.
H,W=lum.shape; ph=(-H)%4;pw=(-W)%4;L=np.where(a['valid']&roi,lum,np.nan);LP=np.pad(L,((0,ph),(0,pw)),constant_values=np.nan);DP=np.pad(D,((0,ph),(0,pw)),constant_values=np.nan);h,w=LP.shape;blockL=LP.reshape(h//4,4,w//4,4);blockD=DP.reshape(h//4,4,w//4,4)
import warnings
with warnings.catch_warnings():
 warnings.simplefilter('ignore'); ml=np.nanmedian(blockL,axis=(1,3));md=np.nanmedian(blockD,axis=(1,3));m90=np.nanpercentile(blockD,90,axis=(1,3))
M=np.repeat(np.repeat(ml,4,0),4,1)[:H,:W];MD=np.repeat(np.repeat(md,4,0),4,1)[:H,:W];M90=np.repeat(np.repeat(m90,4,0),4,1)[:H,:W]
# Non-photographic representative semantic palette from actual source class distributions.
palette={0:[120,118,102],1:[83,87,77],2:[104,105,92],3:[123,124,108],4:[139,139,120],5:[163,157,139],6:[190,181,160],7:[211,204,185],8:[117,121,102],9:[190,181,160],10:[205,202,188],11:[148,150,144]};labels={0:'unclassified-held',1:'dark dense cover or shade',2:'dark olive low cover',3:'predominant low olive-brown cover',4:'dry sparse low cover',5:'sand and low cover mix',6:'pale exposed sandy cover',7:'bright sandy cover',8:'BGT grassland',9:'BGT unpaved',10:'BGT semi-paved footpath',11:'BGT closed cycleway'}
C=np.zeros((H,W),dtype='u1')
for k,v in by.items():
 g=unary_union(v);m=contains_xy(g,X,Y)&roi
 if k.endswith(':duin'):
  cls=np.digitize(M,[95,115,137,160,185,210])+1;cls=np.where(~np.isfinite(M),0,cls);cls=np.where((cls>=6)&np.isfinite(M90)&(M90>.22),5,cls);C[m]=cls[m]
 elif 'grasland' in k:C[m]=8
 elif k.startswith('onbegroeid'):C[m]=9
 elif 'half verhard' in k:C[m]=10
 elif 'gesloten verharding' in k:C[m]=11
counts={}; used=np.isfinite(q['DTM'])&roi
for k,v in labels.items():
 mask=(C==k)&roi; z=mask&np.isfinite(D);counts[k]=dict(label=v,areaM2=float(mask.sum()*.25),nativeCells=int(mask.sum()),finiteTerrainCells=int((mask&used).sum()),rawSourceRGBMedian=np.median(R[mask],axis=0).tolist()if mask.any()else None,DSM_DTMp95=float(np.percentile(D[z],95))if z.any()else None,representativeSRGB=palette[k])
# Source cut-interior color guard: only color of vertices inside exact road+shoulder guard (cut out of terrain) replaced by nearest supported outside source, never change terrain height or outside source material identity.
doc=json.load(open(r/'coast-source-ribbon-north-segment32512-HOLD.json'));o=doc['originRD'];rows=np.asarray(doc['sections'][0]['rows'])[:,5:].reshape(-1,5,3);P=rows[:,:,[0,2]].copy();P[:,:,0]+=o[0];P[:,:,1]=o[1]-P[:,:,1];guard=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(P[:-1],P[1:])]);inside=contains_xy(guard,X,Y)&used;Q=C.copy();changed=0;unknown=0;candidate=np.argwhere(inside)
for j,i in candidate:
 best=None
 for k in range(1,7):
  a0=max(0,j-k);a1=min(H,j+k+1);b0=max(0,i-k);b1=min(W,i+k+1);good=used[a0:a1,b0:b1]&~inside[a0:a1,b0:b1]&(C[a0:a1,b0:b1]>0);jj,ii=np.where(good)
  if len(jj):
   dist=(jj+a0-j)**2+(ii+b0-i)**2;idx=np.argmin(dist);best=int(C[jj[idx]+a0,ii[idx]+b0]);break
 if best is None:unknown+=1;continue
 changed+=int(Q[j,i]!=best);Q[j,i]=best
np.savez_compressed(r/'coast-dune648-ortho-semantic-classes-local-HOLD.npz',classIDs=C,terrainColorClassIDs=Q,rawSourceROI=roi,insideCutColorGuard=inside)
report=dict(status='HOLD_SOURCE_CLASSIFIER_NO_RUNTIME',sourceResolutionM=.5,semanticBlockM=2.,classification='Coarse non-photographic brightness band + direct DSM-DTM source height constraints within active BGT; representative palette not aerial texture and no species/access claim',classCounts=counts,sourceRoiCells=int(roi.sum()),terrainFiniteCells=int(used.sum()),unknownFiniteCells=int(((C==0)&used).sum()),cutInteriorVertices=int(inside.sum()),cutInteriorChangedColor=int(changed),cutInteriorMissingExternalColor=unknown,terrainOutsideGuardClassChanged=int(((Q!=C)&~inside).sum()),palette=palette);(r/'coast-dune648-ortho-semantic-classes-report-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
