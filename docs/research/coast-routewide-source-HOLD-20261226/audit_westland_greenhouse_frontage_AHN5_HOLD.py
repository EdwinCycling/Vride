import json,pathlib,numpy as np
from shapely.geometry import shape, Point
r=pathlib.Path('.'); F={x['BAG']:x for x in json.load(open(r/'westland-greenhouse-source-fit-HOLD.json'))}; A=np.load(r/'coast-AHN5-alternate-crop-2704-HOLD.npz'); X=A['X'];Y=A['Y']; D=A['direct2026NAP'];O=A['olderNAP'];out=[]
for m in json.load(open(r/'westland-greenhouse-frontage-ground-HOLD.json')):
 id=m['BAG'];f=F[id]; G=shape(json.load(open(r/f'westland-roof-{id}-geometry-HOLD.json'))['footprint']); per=G.exterior; outrows=[]
 for w in m['rows']:
  st,x,y,dist,support,values=w
  if support or dist>40:continue
  aa=per.interpolate(max(0,st-.1));bb=per.interpolate(min(per.length,st+.1));u=np.array([bb.x-aa.x,bb.y-aa.y]);u/=np.linalg.norm(u);n=u[::-1]*[-1,1];p=np.array([x,y]);n=n if not G.covers(Point(p+n*.1)) else -n; old=[]; actual=[];overlap=[]
  for offset in [.55,1,1.5,2]:
   q=p+n*offset;j=np.argmin(abs(X-q[0]));k=np.argmin(abs(Y-q[1]));
   if np.linalg.norm(q-np.array([X[j],Y[k]]))>.36:continue
   if np.isfinite(O[k,j]):old.append(float(O[k,j]))
   if np.isfinite(D[k,j]):actual.append(float(D[k,j]))
   # nearby source overlap along facade, 2m radius, excludes official model interior
   for dk in range(-4,5):
    for dj in range(-4,5):
     kk=k+dk;jj=j+dj
     if 0<=kk<len(Y) and 0<=jj<len(X) and (dk*dk+dj*dj)<=16 and np.isfinite(D[kk,jj]) and np.isfinite(O[kk,jj]) and not G.covers(Point(X[jj],Y[kk])): overlap.append(abs(float(D[kk,jj]-O[kk,jj])))
  valid=bool(len(old)>=2 and len(overlap)>=12 and np.percentile(overlap,95)<=.15 and abs(np.median(old)-f['baseNAP'])<=.5 and (not actual or abs(np.median(actual)-np.median(old))<=.15));outrows.append(dict(station=st,oldFinite=len(old),directFinite=len(actual),localOverlap=len(overlap),localP95=float(np.percentile(overlap,95))if overlap else None,oldMedianNAP=float(np.median(old))if old else None,stableHistoricalCandidate=valid))
 out.append(dict(BAG=id,heldStreet=len(outrows),stableHistoricalCandidates=sum(x['stableHistoricalCandidate'] for x in outrows),rows=outrows));print(id,len(outrows),out[-1]['stableHistoricalCandidates'],flush=True)
(r/'westland-greenhouse-frontage-AHN5-HOLD.json').write_text(json.dumps(out,indent=2))
