"""Canopy gap source-only road identity screen. No flat-plane promotion."""
import argparse,pathlib,json,numpy as np,hashlib
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('east',type=pathlib.Path);args=p.parse_args();root=args.source
a=np.load(root/'glandon-source-crown-profile-audit.npz'); q=np.load(root/'glandon-complaint-crown-173084.npz');m=q['classification']==2;x=np.column_stack([q['x'][m],q['y'][m]]);z=q['z'][m]
meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json'));assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256'];j=json.load(open(args.east/'glandon-complaint-crown-439838-job.json'));file=args.east/j['snapshot'];assert hashlib.sha256(file.read_bytes()).hexdigest()==j['snapshotSha256'];q=np.load(file);m=q['classification']==2;x=np.r_[x,np.column_stack([q['x'][m],q['y'][m]])];z=np.r_[z,q['z'][m]]
f={int(r['part']):r for r in json.load(open(root/'glandon-bdtopo-feature-match.json'))['matched']};ids=np.flatnonzero((a['source_station']>6543.60)&(a['source_station']<6591.70));results=[]
for i in ids:
 n=a['source_normals'][i];xy=x-a['source_coords'][i];c=xy@n;l=xy@np.array([n[1],-n[0]]);near=(abs(l)<1.5)&(abs(c)<7);c=c[near];l=l[near];zlocal=z[near];feature=f[int(a['source_feature_part'][i])];width=feature['widthM'];precision=feature['sourcePlanPrecisionM'];rows=[]
 def plane(off,half):
  sel=abs(c-off)<half;cc=c[sel]-off;ll=l[sel];yy=zlocal[sel];edges=np.linspace(-half,half,int(np.ceil(2*half/.5))+1);bins=np.histogram(cc,bins=edges)[0]
  if min(bins)<4:return None
  A=np.column_stack([np.ones(len(cc)),ll,np.minimum(0,cc),np.maximum(0,cc)]);w=np.ones(len(cc))
  for _ in range(5):
   fit=np.linalg.lstsq(A*w[:,None]**.5,yy*w**.5,rcond=None)[0];err=yy-A@fit;w=np.minimum(1,.05/np.maximum(abs(err),1e-8))
  spread=np.percentile(err,90)-np.percentile(err,10);perbin=[float(np.percentile(abs(err[(cc>=lo)&(cc<hi)]),90))for lo,hi in zip(edges[:-1],edges[1:])];passed=spread<=.1 and max(abs(fit[2:]))<=.12 and max(perbin)<=.15
  if not passed:return None
  return fit,float(spread),max(perbin),int(min(bins))
 for off in np.linspace(-precision,precision,int(precision*20)+1):
  r=plane(off,width/2);margin=plane(off,width/2+.4)
  if r is None or margin is None:continue
  fit,spread,p90,density=r;delta=c-off;err=zlocal-(fit[0]+fit[1]*l+fit[2]*np.minimum(0,delta)+fit[3]*np.maximum(0,delta));left=(delta>=-4.25)&(delta<=-3.15);right=(delta>=3.15)&(delta<=4.25)
  # Strong exterior departure is evidence of pavement/cut transition, not
  # sufficient by itself to identify exact asphalt edge or current road.
  L=float(np.median(err[left]))if sum(left)>=8 else None;R=float(np.median(err[right]))if sum(right)>=8 else None;both= L is not None and R is not None and abs(L)>=.10 and abs(R)>=.10
  rows.append({'off':float(off),'spreadP80M':spread,'maxPerBinP90M':p90,'minBinCount':density,'crownEGM2008':float(fit[0]+a['datum_shift'][i]),'leftSlope':float(fit[2]),'rightSlope':float(fit[3]),'leftOutsideMedianM':L,'rightOutsideMedianM':R,'leftOutsideCount':int(sum(left)),'rightOutsideCount':int(sum(right)),'bothEdgeSignal':bool(both)})
 both=[r for r in rows if r['bothEdgeSignal']];results.append({'station':float(a['source_station'][i]),'officialWidthM':width,'officialPlanPrecisionM':precision,'officialGround':feature['onGround'],'fullAndMarginCandidates':len(rows),'minOffsetM':min(r['off'] for r in rows)if rows else None,'maxOffsetM':max(r['off'] for r in rows)if rows else None,'bilateralEdgeSignalCandidates':len(both),'bilateralOffsetMinM':min(r['off']for r in both)if both else None,'bilateralOffsetMaxM':max(r['off']for r in both)if both else None,'candidates':rows})
print(json.dumps({'status':'HOLD; direct flat planes and official 2.5m axis precision do not prove current pavement identity','rows':results},indent=2))
