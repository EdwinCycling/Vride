import json,pathlib,numpy as np,math
from shapely.geometry import shape,Point,Polygon
from shapely.ops import unary_union
from shapely import contains_xy
from pyproj import CRS,network
from pyproj.transformer import TransformerGroup,AreaOfInterest
r=pathlib.Path('.').resolve();q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');x,y=q['X'],q['Y'];terrain=q['DTM'];surface=q['DSM'];D=surface-terrain;X,Y=np.meshgrid(x,y);C=np.load(r/'coast-dune648-ortho-semantic-classes-r2-local-HOLD.npz')['classIDs'];source=json.load(open(r/'coast-source-ribbon-north-segment32512-HOLD.json'));o=source['originRD'];rows=np.asarray(source['sections'][0]['rows'])[:,5:].reshape(-1,5,3);coords=rows[:,:,[0,2]].copy();coords[:,:,0]+=o[0];coords[:,:,1]=o[1]-coords[:,:,1];guard=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(coords[:-1],coords[1:])]);B=json.load(open(r/'coast-routewide-context-32512-80m-BGT-HOLD.json'));G=unary_union([shape(f['geometry'])for f in B['features']if f['label']=='begroeidterreindeel:duin']);valid=q['roiMask']&np.isfinite(terrain)&np.isfinite(D);M=valid&contains_xy(G,X,Y)&(C>=1)&(C<=3)&(D>=.65)&(D<=2.5);pad=np.pad(valid,1,constant_values=False);support=np.ones_like(valid)
for jj in range(3):
 for ii in range(3):support&=pad[jj:jj+valid.shape[0],ii:ii+valid.shape[1]]
M&=support
network.set_network_enabled(True);g=TransformerGroup(CRS.from_user_input('EPSG:28992+5709'),CRS.from_user_input('EPSG:4326+3855'),always_xy=True,area_of_interest=AreaOfInterest(3.9,51.9,4.6,52.4),allow_ballpark=False);assert g.best_available and g.transformers;t=g.transformers[0]
# one observed canopy maximum per 3m source cell, local contiguous measured returns bound radius; source shade/low-cover label not species
candidates=[];near=0;far=0
for j in range(0,len(y)-5,6):
 for i in range(0,len(x)-5,6):
  m=M[j:j+6,i:i+6]
  if not m.any():continue
  k=np.argmax(np.where(m,D[j:j+6,i:i+6],-1));dy,dx=np.unravel_index(k,(6,6));jj=j+dy;ii=i+dx;px,py=float(x[ii]),float(y[jj]);h=float(D[jj,ii]);p=Point(px,py)
  j0=max(0,jj-4);j1=min(len(y),jj+5);i0=max(0,ii-4);i1=min(len(x),ii+5);local=M[j0:j1,i0:i1];yy,xx=np.where(local);dist=np.hypot((xx+i0-ii)*.5,(yy+j0-jj)*.5);rad=float(min(1.65,max(.4,np.percentile(dist,65)*.63 if len(dist)>1 else .4)))
  if len(dist)<3:continue
  clearance=p.distance(guard)
  if clearance<rad+.35:continue
  # whole bounding shrub radius remains within actual active BGT dune, no bright sandy trail or other owned surface inside representative footprint
  if not G.covers(p.buffer(rad)):continue
  gx0=max(0,ii-math.ceil(rad/.5));gx1=min(len(x),ii+math.ceil(rad/.5)+1);gy0=max(0,jj-math.ceil(rad/.5));gy1=min(len(y),jj+math.ceil(rad/.5)+1);localD=np.hypot(X[gy0:gy1,gx0:gx1]-px,Y[gy0:gy1,gx0:gx1]-py)<=rad
  if np.any((C[gy0:gy1,gx0:gx1]>=6)&localD):continue
  if clearance-rad>30 and ((j//6)%2 or (i//6)%2):continue
  _,_,base=t.transform(px,py,float(terrain[jj,ii]),errcheck=True);candidates.append(dict(x=px-o[0],z=o[1]-py,y=float(base),observedHeightM=h,representativeRadiusM=rad,shoulderClearanceM=clearance,sourceClass='duin',semanticClass=int(C[jj,ii]),sourceCellRD=[px,py],measuredSupportCells=int(len(dist))))
# Keep distinct separated representative canopy maxima, actual priority higher return, no invented positions.
seeds=[]
for s in sorted(candidates,key=lambda v:v['observedHeightM'],reverse=True):
 if any(math.hypot(s['x']-p['x'],s['z']-p['z'])<.7*(s['representativeRadiusM']+p['representativeRadiusM'])for p in seeds):continue
 seeds.append(s)
out=dict(schema='vride.coastal-source-shrub-review.v1',reviewOnly=True,section=source['sections'][0]['key'],seeds=seeds,limitations='Representative measured dune shrub canopy envelope from direct AHN6 DSM-DTM .65..2.5m plus active BGT native dune + source olive-cover semantic range; no individual shrub identity/species, no invented roots or heights.')
(r/'coast-dune648-measured-shrub-seeds-local-HOLD.json').write_text(json.dumps(out,separators=(',',':')));report=dict(status='HOLD_SOURCE_SHRUB_CANDIDATE',actualMeasuredCanopyCells=int(M.sum()),candidateSourceRoots=len(candidates),representativeDistinctRoots=len(seeds),nearRoots=sum(v['shoulderClearanceM']-v['representativeRadiusM']<=30 for v in seeds),heightMinMedMax=np.percentile([v['observedHeightM']for v in seeds],[0,50,100]).tolist()if seeds else None,radiusMinMedMax=np.percentile([v['representativeRadiusM']for v in seeds],[0,50,100]).tolist()if seeds else None,fullShoulderClearanceMinM=min((v['shoulderClearanceM']-v['representativeRadiusM']for v in seeds),default=None),limitations=out['limitations']);(r/'coast-dune648-measured-shrub-report-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))

