import json,pathlib,numpy as np
from shapely.geometry import shape,Point,Polygon
from shapely.ops import unary_union
from shapely import contains_xy
from pyproj import CRS,network
from pyproj.transformer import TransformerGroup,AreaOfInterest
r=pathlib.Path('.').resolve();q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');x,y=q['X'],q['Y'];terrain=q['DTM'];surface=q['DSM'];D=surface-terrain;X,Y=np.meshgrid(x,y)
source=json.load(open(r/'coast-source-ribbon-north-segment32512-HOLD.json'));o=source['originRD'];rows=np.asarray(source['sections'][0]['rows'])[:,5:].reshape(-1,5,3);coords=rows[:,:,[0,2]].copy();coords[:,:,0]+=o[0];coords[:,:,1]=o[1]-coords[:,:,1]
guard=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(coords[:-1],coords[1:])]);B=json.load(open(r/'coast-routewide-context-32512-80m-BGT-HOLD.json'));G=unary_union([shape(f['geometry'])for f in B['features']if f['label']=='begroeidterreindeel:duin'])
M=q['roiMask']&np.isfinite(terrain)&np.isfinite(D)&contains_xy(G,X,Y)&(D>=.18)&(D<=.65);valid=q['roiMask']&np.isfinite(terrain);pad=np.pad(valid,1,constant_values=False);support=np.ones_like(valid);
for jj in range(3):
 for ii in range(3):support&=pad[jj:jj+valid.shape[0],ii:ii+valid.shape[1]]
M&=support
network.set_network_enabled(True);g=TransformerGroup(CRS.from_user_input('EPSG:28992+5709'),CRS.from_user_input('EPSG:4326+3855'),always_xy=True,area_of_interest=AreaOfInterest(3.9,51.9,4.6,52.4),allow_ballpark=False);assert g.best_available and g.transformers;t=g.transformers[0]
seeds=[]
# Deterministic 2 m cell selects one real valid low-vegetation maximum, not
# artificial density or height. Extent from contiguous local observed returns.
for j in range(0,len(y)-3,4):
 for i in range(0,len(x)-3,4):
  mask=M[j:j+4,i:i+4]
  if not mask.any():continue
  k=np.argmax(np.where(mask,D[j:j+4,i:i+4],-1));dy,dx=np.unravel_index(k,(4,4));jj=j+dy;ii=i+dx
  px,py=float(x[ii]),float(y[jj]);h=float(D[jj,ii]);p=Point(px,py)
  j0=max(0,jj-2);j1=min(len(y),jj+3);i0=max(0,ii-2);i1=min(len(x),ii+3);local=M[j0:j1,i0:i1]; yy,xx=np.where(local);dist=np.hypot((xx+i0-ii)*.5,(yy+j0-jj)*.5)
  rad=float(min(.70,max(.23,np.percentile(dist,50)*.5 if len(dist)>1 else .23)))
  clearance=p.distance(guard)
  if clearance<rad+.30:continue
  # Deterministic thinning of distant representative vegetation: one of four 2m source blocks beyond 30m.
  if clearance>30 and ((j//4)%2 or (i//4)%2):continue
  _,_,base=t.transform(px,py,float(terrain[jj,ii]),errcheck=True)
  seeds.append({'x':px-o[0],'z':o[1]-py,'y':float(base),'observedHeightM':h,'representativeRadiusM':rad,'shoulderClearanceM':clearance,'sourceClass':'duin','sourceCellRD':[px,py]})
out={'schema':'vride.coastal-source-scrub-review.v1','section':source['sections'][0]['key'],'reviewOnly':True,'seeds':seeds,'limitations':'Low representative scrub/tuft silhouette anchored to actual AHN6 DSM-DTM valid cells in active BGT duin. No species or individual count claim; approximate radius bounded by local measured returns; no placement near physical shoulder.'}
(r/'coast-source-low-scrub-648-HOLD.json').write_text(json.dumps(out,separators=(',',':')));print('actual measured seeds',len(seeds),'height min/med/max',np.percentile([s['observedHeightM']for s in seeds],[0,50,100]),'clearance min',min(s['shoulderClearanceM']-s['representativeRadiusM']for s in seeds))
p=r/'coast-source-context-648-80m-HOLD.json';ctx=json.load(open(p))
for section in ctx['sections']:
 if section['key']==out['section']:section['lowScrub']=out
p.write_text(json.dumps(ctx,separators=(',',':')))


