import json,pathlib,numpy as np,collections
from shapely.geometry import shape,box
from shapely.ops import unary_union
from shapely import contains_xy
r=pathlib.Path('.').resolve();orth=json.load(open(r/'coast-long-pavement-orthoref-HOLD.json'));out=[]
for core,orthoStations in [(2704,[2850,3150,3450]),(30596,[30790])]:
 q=np.load(r/f'coast-routewide-context-{core}-HOLD.npz');a=np.load(r/f'coast-AHN5-alternate-crop-{core}-HOLD.npz');X,Y=np.meshgrid(q['X'],q['Y']);live=q['DTM'];top=q['DSM'];old=a['olderNAP'];M=q['roiMask'];missing=M&~np.isfinite(live)
 b=json.load(open(r/f'coast-routewide-context-{core}-BGT-HOLD.json'))
 land=unary_union([shape(f['geometry'])for f in b['features']if f['label'].startswith('begroeidterreindeel:') and f['label'].split(':')[-1] in ('duin','grasland overig','grasland agrarisch','groenvoorziening','bouwland','rietland')])
 image=unary_union([box(*f['bbox'])for f in orth if f.get('station')in orthoStations and 'bbox'in f])
 observed=top-old
 eligible=a['olderCandidate']&contains_xy(land,X,Y)&contains_xy(image,X,Y)&np.isfinite(top)&(observed>=-.03)&(observed<=.35)
 # A full enclosed component, all cells eligible, unchanged source vicinity,
 # no source artifact extrapolation into open edge/large missing regions.
 seen=np.zeros_like(missing);accepted=np.zeros_like(missing);components=[];largestRejected=0
 for j,i in zip(*np.where(missing)):
  if seen[j,i]:continue
  Q=collections.deque([(j,i)]);seen[j,i]=True;cells=[];edge=False
  while Q:
   y,x=Q.popleft();cells.append((y,x))
   for dy,dx in [(-1,0),(1,0),(0,-1),(0,1)]:
    yy,xx=y+dy,x+dx
    if not(0<=yy<missing.shape[0]and 0<=xx<missing.shape[1])or not M[yy,xx]:edge=True;continue
    if missing[yy,xx]and not seen[yy,xx]:seen[yy,xx]=True;Q.append((yy,xx))
  ys,xs=np.array(cells).T
  if len(cells)<=32 and not edge and eligible[ys,xs].all():
   accepted[ys,xs]=True;components.append({'cells':len(cells),'boundsRD':[float(X[ys,xs].min()-.25),float(Y[ys,xs].min()-.25),float(X[ys,xs].max()+.25),float(Y[ys,xs].max()+.25)],'currentDSMMinusHistoricalDTMMinMax':[float(observed[ys,xs].min()),float(observed[ys,xs].max())]})
  else:largestRejected=max(largestRejected,len(cells))
 rec={'core':core,'missingCells':int(missing.sum()),'eligibleOlderOffpathCells':int(eligible.sum()),'acceptedEnclosedComponents':len(components),'acceptedHistoricalActualCells':int(accepted.sum()),'acceptedHistoricalAreaM2':float(accepted.sum()*.25),'largestRejectedComponentCells':largestRejected,'components':components,'status':'HOLD review-only source-era bounded patches; 2023 direct heights, 2026 current DSM upper bound and stable reference overlap; not exact 2026 terrain; do not inpaint or change direct source'}
 np.savez_compressed(r/f'coast-AHN5-historical-enclosed-{core}-HOLD.npz',olderNAP=old,acceptedHistoricalMask=accepted,X=q['X'],Y=q['Y'])
 out.append(rec);print(core,'missing',rec['missingCells'],'eligible',rec['eligibleOlderOffpathCells'],'complete enclosed cells',rec['acceptedHistoricalActualCells'],'components',len(components),'area',rec['acceptedHistoricalAreaM2'],flush=True)
(r/'coast-AHN5-historical-enclosed-HOLD.json').write_text(json.dumps(out,indent=2))
