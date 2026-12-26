"""Direct source cross-section piecewise diagnostic; no road identity claim."""
import argparse,pathlib,json,numpy as np,hashlib
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('east',type=pathlib.Path);args=p.parse_args();root=args.source
a=np.load(root/'glandon-source-crown-profile-audit.npz'); q=np.load(root/'glandon-complaint-crown-173084.npz');m=q['classification']==2;x=np.column_stack([q['x'][m],q['y'][m]]);z=q['z'][m]
meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json'));assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256'];j=json.load(open(args.east/'glandon-complaint-crown-439838-job.json'));file=args.east/j['snapshot'];assert hashlib.sha256(file.read_bytes()).hexdigest()==j['snapshotSha256'];q=np.load(file);m=q['classification']==2;x=np.r_[x,np.column_stack([q['x'][m],q['y'][m]])];z=np.r_[z,q['z'][m]]
ids=np.flatnonzero((a['source_station']>=6471.06)&(a['source_station']<=6689.25));results=[]
for i in ids:
 n=a['source_normals'][i];xy=x-a['source_coords'][i];c=xy@n;l=xy@np.array([n[1],-n[0]]);k=(abs(c)<1.5)&(abs(l)<1.5);A=np.column_stack([np.ones(sum(k)),l[k],c[k]]);v=z[k];sol=np.linalg.lstsq(A,v,rcond=None)[0];res=v-A@sol;assert np.percentile(res,90)-np.percentile(res,10)<=.1
 # Per 0.5m cross-section bins, subtract only directly observed local longitudinal grade.
 bins=np.arange(-3.5,3.51,.25);flat=z-sol[0]-sol[1]*l;out=[]
 for lo,hi in zip(bins[:-1],bins[1:]):
  sel=(c>=lo)&(c<hi)&(abs(l)<1.5); yy=flat[sel]; out.append({'mid':float(np.median(c[sel])) if len(yy) else (lo+hi)/2,'count':int(len(yy)),'median':float(np.median(yy)) if len(yy) else None,'spreadP80':float(np.percentile(yy,90)-np.percentile(yy,10)) if len(yy) else None})
 # Fit shared-center continuous hinge surface across exactly 5.5m. Allow
 # center crown and shoulder camber breaks, but inspect all residuals.
 kk=(abs(c)<2.75)&(abs(l)<1.5); cc=c[kk];ff=flat[kk];X=np.column_stack([np.ones(len(cc)),cc,np.maximum(0,cc+1.5),np.maximum(0,cc),np.maximum(0,cc-1.5)])
 w=np.ones(len(cc))
 for _ in range(10):
  fit=np.linalg.lstsq(X*w[:,None]**.5,ff*w**.5,rcond=None)[0];err=ff-X@fit;w=np.minimum(1,.05/np.maximum(abs(err),1e-8))
 slopes=np.r_[fit[1],fit[1]+np.cumsum(fit[2:])];err=ff-X@fit; bin_count=np.histogram(cc,bins=np.linspace(-2.75,2.75,12))[0];spread=np.percentile(err,90)-np.percentile(err,10); worst=[]
 for lo,hi in zip(np.linspace(-2.75,2.75,12)[:-1],np.linspace(-2.75,2.75,12)[1:]):
  rr=err[(cc>=lo)&(cc<hi)];worst.append(float(np.percentile(abs(rr),90)) if len(rr) else 999.)
 results.append({'station':float(a['source_station'][i]),'piecewiseP80M':float(spread),'maxPerBinP90M':max(worst),'maxCrossSlope':float(max(abs(slopes))),'minBinCount':int(min(bin_count)),'gatePass':bool(spread<=.1 and min(bin_count)>=4 and max(abs(slopes))<=.12 and max(worst)<=.15),'bins':out})
print(json.dumps({'status':'HOLD; fitting all observed points does not establish paving identity','rows':results},indent=2))
