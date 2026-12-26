import json,pathlib,numpy as np,collections
from shapely.geometry import shape,Polygon
from shapely.ops import unary_union
from shapely import contains_xy
from PIL import Image,ImageDraw
r=pathlib.Path('.');q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');a=np.load(r/'coast-dune648-ortho-semantic-source-local-HOLD.npz');c=np.load(r/'coast-dune648-ortho-semantic-classes-local-HOLD.npz');b=json.load(open(r/'coast-routewide-context-32512-80m-BGT-HOLD.json'));X,Y=np.meshgrid(q['X'],q['Y']);R=a['meanRGB'].astype(float);lum=.2126*R[:,:,0]+.7152*R[:,:,1]+.0722*R[:,:,2];D=q['DSM']-q['DTM'];roi=q['roiMask'];C=c['classIDs'].copy();Old=C.copy();valid=roi&np.isfinite(q['DTM']);G=unary_union([shape(f['geometry'])for f in b['features']if f['label']=='begroeidterreindeel:duin']);dune=contains_xy(G,X,Y)&roi
pale=(lum>=185)&a['valid']&valid&np.isfinite(D)&(D>=-.03)&(D<=.18)&dune
# Require neighboring measured pale ground, then connected components with
# coherent local extents. Do not recover particular paths/access from imagery.
near=np.pad(pale,1,constant_values=False);count=np.zeros_like(C,dtype='u1')
for j in range(3):
 for i in range(3):count+=near[j:j+C.shape[0],i:i+C.shape[1]]
mask=pale&(count>=3);seen=np.zeros_like(mask);accepted=np.zeros_like(mask);comps=[]
# Existing broad pale classes count as support too, so narrow extensions
# of measured pale patches survive the coarse 2m aggregation.
for j,i in zip(*np.where(mask)):
 if seen[j,i]:continue
 Q=collections.deque([(j,i)]);seen[j,i]=True;cells=[]
 while Q:
  y,x=Q.popleft();cells.append((y,x))
  for dy,dx in [(-1,0),(1,0),(0,-1),(0,1)]:
   yy,xx=y+dy,x+dx
   if 0<=yy<mask.shape[0] and 0<=xx<mask.shape[1] and mask[yy,xx] and not seen[yy,xx]:seen[yy,xx]=True;Q.append((yy,xx))
 ys,xs=np.array(cells).T
 if len(cells)<8:continue
 pts=np.c_[X[ys,xs],Y[ys,xs]];a0=np.linalg.eigvalsh(np.cov(pts.T));ratio=float(np.sqrt(a0[-1]/max(.0625,a0[0])));length=float(np.sqrt(a0[-1])*3.464)
 # Real sand traces include elongated paths and confirmed open sand patches.
 # Keep components elongated or at least 4m² with consistent measured pale support.
 if ratio<2 and len(cells)<16:continue
 accepted[ys,xs]=True;changed=int(np.sum(C[ys,xs]<=5));comps.append(dict(cells=len(cells),areaM2=len(cells)*.25,roughAxisRatio=ratio,roughLengthM=length,newPaleSemanticCells=changed,actualSourceOnly=True))
new=accepted&(C<=5);C[new]=np.where(lum[new]>=210,7,6).astype('u1')
# Rebuild the same cut interior color guard by nearest actual outside class only;
# no class override outside guard beyond physical semantic refinement above.
inside=c['insideCutColorGuard'];Q=C.copy();H,W=C.shape;changed=0;unknown=0
for j,i in np.argwhere(inside):
 best=None
 for k in range(1,7):
  a0=max(0,j-k);a1=min(H,j+k+1);b0=max(0,i-k);b1=min(W,i+k+1);good=valid[a0:a1,b0:b1]&~inside[a0:a1,b0:b1]&(C[a0:a1,b0:b1]>0);jj,ii=np.where(good)
  if len(jj):
   dist=(jj+a0-j)**2+(ii+b0-i)**2;idx=np.argmin(dist);best=int(C[jj[idx]+a0,ii[idx]+b0]);break
 if best is None:unknown+=1;continue
 changed+=int(Q[j,i]!=best);Q[j,i]=best
np.savez_compressed(r/'coast-dune648-ortho-semantic-classes-r2-local-HOLD.npz',classIDs=C,terrainColorClassIDs=Q,rawSourceROI=roi,insideCutColorGuard=inside)
report=dict(status='HOLD_DERIVED_PALE_SAND_COVER_ONLY',classification='Native .5m direct photo reflectance >=185 and 2026 measured above-ground -.03..+.18m, active BGT dune and direct current finite terrain; connected supported pale cells, no road/network/permission inference',nativePaleSupportCells=int(pale.sum()),neighborSupportedCells=int(mask.sum()),acceptedCoverCells=int(accepted.sum()),newPaleRefinementCells=int(new.sum()),newPaleRefinementAreaM2=float(new.sum()*.25),componentCount=len(comps),longestComponents=sorted(comps,key=lambda x:x['roughLengthM'],reverse=True)[:12],cutInteriorChangedColor=changed,cutInteriorMissingExternalColor=unknown,outsideGuardOverrideCount=int(((Q!=C)&~inside).sum()),rawPhotoNotPublic=True);print(json.dumps(report,indent=2));(r/'coast-dune648-pale-sand-cover-r2-report-HOLD.json').write_text(json.dumps(report,indent=2))
# Semantic color plan crop, no aerial photo/raw RGB. Exact source field shows where
# newly recognized pale traces refine prior broad 2m bands.
palette=np.array([json.load(open(r/'coast-dune648-ortho-semantic-classes-report-HOLD.json'))['palette'][str(i)]for i in range(12)],dtype='u1')
by={x['s']:x for x in json.load(open(r/'northbound-coast-native-1m-top12-pavement-rows-HOLD.json'))}
p=r/'coast-dune648-semantic-side-trail-plans-HOLD.jpg';canvas=Image.new('RGB',(960,1600),'white');dr=ImageDraw.Draw(canvas)
for idx,s in enumerate([32680.,32994.,33060.]):
 pos=by[s]['xy'];i=int(np.argmin(abs(q['X']-pos[0])));j=int(np.argmin(abs(q['Y']-pos[1])));rad=140
 for column,V in enumerate([Old,C]):
  crop=palette[V[max(0,j-rad):j+rad,max(0,i-rad):i+rad]];im=Image.fromarray(crop).resize((480,480),Image.Resampling.NEAREST);canvas.paste(im,(column*480,idx*530+30));dr.text((column*480+8,idx*530+8),f'{"2m base" if column==0 else "source pale trace refinement"} {int(s)}m',fill='black')
canvas.save(p,quality=90)
