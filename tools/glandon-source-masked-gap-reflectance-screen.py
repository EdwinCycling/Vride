"""Reflectance discriminator screen on direct official source only; never pavement certification."""
import argparse,pathlib,json,numpy as np,hashlib
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('intensity',type=pathlib.Path);args=p.parse_args();a=np.load(args.source/'glandon-source-crown-profile-audit.npz');j=json.load(open(args.intensity/'glandon-complaint-crown-173084-job.json'));f=args.intensity/j['snapshot'];assert j['status']=='success' and hashlib.sha256(f.read_bytes()).hexdigest()==j['snapshotSha256'];q=np.load(f);m=q['classification']==2;x=np.column_stack([q['x'][m],q['y'][m]]);Y=np.log1p(q['intensity'][m].astype(float));pid=q['point_source_id'][m];ret=q['return_number'][m];nret=q['number_of_returns'][m];angle=q['scan_angle'][m].astype(float)
# Remove per-flight-strip and return-group median, optionally linear scan angle
# trend. This is diagnostic only: intensity is not calibrated material class.
Ynorm=Y.copy();Yangle=Y.copy()
for strip in np.unique(pid):
 for group in (False,True):
  sel=(pid==strip)&((ret==1)&(nret==1) if group else ~((ret==1)&(nret==1)))
  if sum(sel)<20:continue
  yy=Y[sel]; aa=angle[sel]/10000.;A=np.column_stack([np.ones(len(aa)),aa,aa**2]);fit=np.linalg.lstsq(A,yy,rcond=None)[0];Ynorm[sel]=yy-np.median(yy);Yangle[sel]=yy-A@fit

def roc(ins,out):
 if len(ins)<8 or len(out)<8:return None
 # Probability of inside having lower intensity than outside (0.5 chance).
 return float(np.mean(ins[:,None]<out[None,:])+.5*np.mean(ins[:,None]==out[None,:]))
def cross(st,off):
 i=np.argmin(abs(a['source_station']-st));n=a['source_normals'][i];xy=x-a['source_coords'][i];c=xy@n-off;l=xy@np.array([n[1],-n[0]]);near=abs(l)<1.5;return c,near
refs=[(6527.36,-2.2),(6535.54,-.5),(6543.60,-1.2)]; rows=[]
for st,off in refs:
 c,near=cross(st,off);inside=near&(abs(c)<=2.2);outside=near&(abs(c)>=3.4)&(abs(c)<=4.6);r={'station':st,'insideCount':int(sum(inside)),'outsideCount':int(sum(outside)),'rawAUCInsideLow':roc(Y[inside],Y[outside]),'perStripReturnNormalizedAUC':roc(Ynorm[inside],Ynorm[outside]),'scanAngleResidualAUC':roc(Yangle[inside],Yangle[outside]),'perStripAUC':[]}
 for strip in np.unique(pid):
  I=inside&(pid==strip);O=outside&(pid==strip);v=roc(Y[I],Y[O]);
  if v is not None:r['perStripAUC'].append({'strip':int(strip),'auc':v,'inside':int(sum(I)),'outside':int(sum(O))})
 rows.append(r)
# The ambiguous sections are screened only if reference validation supports
# consistent direction and separation; otherwise report non-identifiability.
passed=all((v['perStripReturnNormalizedAUC'] is not None and v['perStripReturnNormalizedAUC']>=.9 and v['scanAngleResidualAUC']>=.9)for v in rows)
print(json.dumps({'status':'HOLD; intensity is not calibrated material classifier and reference separation must be independently reliable','snapshotSHA256':j['snapshotSha256'],'referenceRows':rows,'referenceSeparatesPavementGate':passed,'ambiguousOffsetSelectionAttempted':False},indent=2))
