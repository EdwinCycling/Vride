import json,pathlib,numpy as np
from shapely.geometry import shape, Point
r=pathlib.Path('.')
fits={x['BAG']:x for x in json.load(open(r/'westland-greenhouse-source-fit-HOLD.json'))}
periods=json.load(open(r/'westland-greenhouse-roof-periodicity-HOLD.json'))
def phasefit(t,z,p,bins=16):
 phase=np.mod(t,p)/p; idx=np.floor(phase*bins).astype(int); v=np.array([np.median(z[idx==i]) for i in range(bins)]); return v

def predict(t,p,v):return np.interp(np.mod(t,p)/p,(np.arange(len(v))+.5)/len(v),v,period=1)
out=[]
for a in periods:
 id=a['BAG']; f=fits[id]; best=min(a['options'],key=lambda x:x['profileMedianAbsErrorM']); q=np.load(r/f'westland-roof-{id}-HOLD.npz'); G=shape(json.load(open(r/f'westland-roof-{id}-geometry-HOLD.json'))['footprint']); x,y=np.meshgrid(q['X'],q['Y']); z=q['DSM']; m=q['roofFinite']&(abs(z-f['roofOfficialNAP'])<1.0); P=np.c_[x[m],y[m]]; Y=z[m]; Q=P-best['sourceOriginRD']; s=Q@best['roofRidgeDirectionRD'];t=Q@best['perpendicularRD']; cuts=np.percentile(s,[0,20,40,60,80,100]); foldres=[]
 for i in range(5):
  M=(s>=cuts[i])&(s<=cuts[i+1]); trains=t[~M]; trainz=Y[~M]; candidates=[]
  # Period selected independently on four longitudinal sectors, using broad physical candidate roof spacing 2.7-4.3m.
  for p in np.arange(2.7,4.301,.025):
   v=phasefit(trains,trainz,p); e=np.median(abs(trainz-predict(trains,p,v))); candidates.append((e,p,v))
  _,pc,_=min(candidates,key=lambda x:x[0]); candidates=[]
  for p in np.linspace(pc-.025,pc+.025,21):
   v=phasefit(trains,trainz,p);e=np.median(abs(trainz-predict(trains,p,v)));candidates.append((e,p,v))
  _,p,v=min(candidates,key=lambda x:x[0]); err=abs(Y[M]-predict(t[M],p,v));flat=abs(Y[M]-f['roofOfficialNAP']); foldres.append(dict(fold=i,count=int(M.sum()),periodM=round(float(p),4),phaseRangeM=float(np.ptp(v)),heldMedianM=float(np.median(err)),heldP95M=float(np.percentile(err,95)),flatMedianM=float(np.median(flat)),flatP95M=float(np.percentile(flat,95))))
 out.append(dict(BAG=id,axis=best['axis'],folds=foldres))
 print(id,[(v['periodM'],round(v['heldMedianM'],3),round(v['heldP95M'],3),round(v['flatP95M'],3)) for v in foldres],flush=True)
(r/'westland-greenhouse-roof-crossvalidation-HOLD.json').write_text(json.dumps(out,indent=2))
