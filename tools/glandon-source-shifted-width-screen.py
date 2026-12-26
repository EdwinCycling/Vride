"""Full-width shifted-crown candidate screen, independent ortho required."""
import argparse,pathlib,json,numpy as np,hashlib
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('east',type=pathlib.Path);args=p.parse_args();root=args.source
a=np.load(root/'glandon-source-crown-profile-audit.npz'); q=np.load(root/'glandon-complaint-crown-173084.npz');m=q['classification']==2;x=np.column_stack([q['x'][m],q['y'][m]]);z=q['z'][m]
meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json'));assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256'];j=json.load(open(args.east/'glandon-complaint-crown-439838-job.json'));file=args.east/j['snapshot'];assert hashlib.sha256(file.read_bytes()).hexdigest()==j['snapshotSha256'];q=np.load(file);m=q['classification']==2;x=np.r_[x,np.column_stack([q['x'][m],q['y'][m]])];z=np.r_[z,q['z'][m]]
ids=np.flatnonzero((a['source_station']>=6471.06)&(a['source_station']<=6689.25));results=[]
for i in ids:
 n=a['source_normals'][i];xy=x-a['source_coords'][i];c=xy@n;l=xy@np.array([n[1],-n[0]]);near=(abs(l)<1.5)&(abs(c)<6.5);c=c[near];l=l[near];zlocal=z[near];candidates=[]
 for off in np.linspace(-3,3,61):
  half=2.75; sel=abs(c-off)<half;cc=c[sel]-off;ll=l[sel];yy=zlocal[sel];bins=np.histogram(cc,bins=np.linspace(-half,half,12))[0]
  if min(bins)<4:continue
  # Full-camber model, robust weighting for fitting only; gate includes all points.
  A=np.column_stack([np.ones(len(cc)),ll,np.minimum(0,cc),np.maximum(0,cc)]);w=np.ones(len(cc))
  for _ in range(5):
   fit=np.linalg.lstsq(A*w[:,None]**.5,yy*w**.5,rcond=None)[0];err=yy-A@fit;w=np.minimum(1,.05/np.maximum(abs(err),1e-8))
  spread=np.percentile(err,90)-np.percentile(err,10);perbin=[]
  for lo,hi in zip(np.linspace(-half,half,12)[:-1],np.linspace(-half,half,12)[1:]):perbin.append(float(np.percentile(abs(err[(cc>=lo)&(cc<hi)]),90)))
  if spread<=.1 and max(abs(fit[2:]))<=.12 and max(perbin)<=.15:
   candidates.append({'off':float(off),'spread':float(spread),'maxPerBin':max(perbin),'crownEGM2008':float(fit[0]+a['datum_shift'][i]),'leftSlope':float(fit[2]),'rightSlope':float(fit[3]),'longitudinalSlope':float(fit[1]),'minBinCount':int(min(bins))})
 results.append({'station':float(a['source_station'][i]),'offsetCount':len(candidates),'offsetMinM':min(r['off'] for r in candidates)if candidates else None,'offsetMaxM':max(r['off'] for r in candidates)if candidates else None,'closestToZero':min(candidates,key=lambda r:abs(r['off']))if candidates else None,'minimumResidual':min(candidates,key=lambda r:r['spread'])if candidates else None,'candidates':candidates})
print(json.dumps({'status':'HOLD; shifted plane candidates require independently visible road boundaries','rows':results},indent=2))
