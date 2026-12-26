"""Local direct LiDAR full-source-width screen, no acquisition or route writes."""
import argparse,pathlib,json,numpy as np,hashlib
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path); root=p.parse_args().source
a=np.load(root/'glandon-source-crown-profile-audit.npz'); q=np.load(root/'glandon-complaint-crown-173084.npz'); m=q['classification']==2; x=np.column_stack([q['x'][m],q['y'][m]]); z=q['z'][m]
meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json')); assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256']
rs=json.load(open(root/'glandon-complaint-crown-direct-samples.json'))['rows']; ids=np.array([np.argmin(abs(a['station']-r['station']))for r in rs]); features={r['cleabs']:r for r in json.load(open(root/'glandon-bdtopo-feature-match.json'))['matched']}; results=[]
for i,r in zip(ids,rs):
 n=a['source_normals'][i];xy=x-a['source_coords'][i];c=xy@n;l=xy@np.array([n[1],-n[0]]); feature=features[r['roadFeature']]; half=feature['widthM']/2; out={'station':float(a['source_station'][i]),'widthM':feature['widthM'],'onGround':feature['onGround'],'planes':{}}
 for h in (1.5,2.2,half,half+.4):
  k=(abs(c)<h)&(abs(l)<1.5); A=np.column_stack([np.ones(sum(k)),l[k],c[k]]);v=z[k];sol=np.linalg.lstsq(A,v,rcond=None)[0]; residual=v-A@sol; bins=np.histogram(c[k],bins=np.linspace(-h,h,int(np.ceil(2*h/.5))+1))[0]; spread=np.percentile(residual,90)-np.percentile(residual,10); mx=np.max(abs(residual)); out['planes'][str(h)]={'points':int(sum(k)),'minBinCount':int(min(bins)),'spreadP80M':float(spread),'maxAbsM':float(mx),'centerZ':float(sol[0]),'crossfall':float(sol[2]),'screenPass':bool(spread<=.1 and min(bins)>=4)}
 # A flat-strip displacement screen is NOT road identification. It only
 # prioritizes exact orthophoto/direct survey evidence if available.
 candidates=[]
 for off in np.linspace(-1.0,1.0,21):
  k=(abs(c-off)<half)&(abs(l)<1.5); A=np.column_stack([np.ones(sum(k)),l[k],c[k]-off]); v=z[k]; sol=np.linalg.lstsq(A,v,rcond=None)[0]; residual=v-A@sol; bins=np.histogram(c[k]-off,bins=np.linspace(-half,half,int(np.ceil(2*half/.5))+1))[0]; spread=np.percentile(residual,90)-np.percentile(residual,10)
  if spread<=.1 and min(bins)>=4: candidates.append((float(abs(off)),float(off),float(spread)))
 out['flatWidthOffsetCandidates']={'count':len(candidates),'nearestOffsetM':min(candidates)[1] if candidates else None,'nearestResidualP80M':min(candidates)[2] if candidates else None,'roadIdentityEstablished':False}
 # A continuous crowned road can have opposed cambers; test two planes
 # constrained to a shared center Z and longitudinal grade.
 k=(abs(c)<half)&(abs(l)<1.5); A=np.column_stack([np.ones(sum(k)),l[k],np.minimum(0,c[k]),np.maximum(0,c[k])]);v=z[k]; sol=np.linalg.lstsq(A,v,rcond=None)[0];res=v-A@sol; bins=np.histogram(c[k],bins=np.linspace(-half,half,int(np.ceil(2*half/.5))+1))[0]; spread=np.percentile(res,90)-np.percentile(res,10)
 out['sharedCrownTwoPlane']={'spreadP80M':float(spread),'leftCrossfall':float(sol[2]),'rightCrossfall':float(sol[3]),'screenPass':bool(spread<=.1 and min(bins)>=4 and max(abs(sol[2:]))<=.12)}
 results.append(out)
print(json.dumps({'status':'HOLD; plane alone does not establish road identity or continuous sweep','rows':results},indent=2))


