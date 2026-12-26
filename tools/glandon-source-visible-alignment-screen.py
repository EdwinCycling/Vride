"""Constrained local source alignment feasibility on visible east interval only.
Manually inspected 2021-23 source image paint/edges, approximate +/-0.5m.
Do not treat as proof of unchanged 2024 road under canopy.
"""
import argparse,pathlib,json,numpy as np,hashlib,itertools
from shapely import Polygon
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('east',type=pathlib.Path);p.add_argument('--interval',choices=['east','west','bend'],default='east');p.add_argument('--offsets',nargs='+',type=float);args=p.parse_args();root=args.source
# Only these contiguous five rows show road and paint clearly enough in 2021/23.
obs={'east':[(6641.22,1.,2.),(6649.17,.3,1.3),(6657.22,.4,1.4),(6665.23,.6,1.6),(6673.19,.8,1.8)],'west':[(6511.19,-3.,-1.6),(6519.30,-2.8,-1.7),(6527.36,-2.8,-1.5)],'bend':[(6591.70,.8,1.7),(6599.70,-1.5,-.5),(6607.98,-2.3,-1.3),(6616.98,-2.5,-1.5)]}[args.interval]
a=np.load(root/'glandon-source-crown-profile-audit.npz');q=np.load(root/'glandon-complaint-crown-173084.npz');m=q['classification']==2;x=np.column_stack([q['x'][m],q['y'][m]]);z=q['z'][m]
meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json'));assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256'];j=json.load(open(args.east/'glandon-complaint-crown-439838-job.json'));file=args.east/j['snapshot'];assert hashlib.sha256(file.read_bytes()).hexdigest()==j['snapshotSha256'];q=np.load(file);m=q['classification']==2;x=np.r_[x,np.column_stack([q['x'][m],q['y'][m]])];z=np.r_[z,q['z'][m]]
orthoName='complaint-ortho-2021-2023' if args.interval=='east' else 'complaint-ortho-2016-2020';ortho=json.load(open(args.east/(orthoName+'-job.json')));assert hashlib.sha256((args.east/(orthoName+'.png')).read_bytes()).hexdigest()==ortho['sha256']
r=json.load(open(args.east/'full-width-shifted-report.json',encoding='utf-8-sig'))['rows'];rr=[min(r,key=lambda t:abs(t['station']-st)) for st,_,_ in obs];choices=[[c for c in row['candidates'] if lo-1e-8<=c['off']<=hi+1e-8] for row,(_,lo,hi) in zip(rr,obs)];assert all(choices)
# Select near visible stripe estimates and smoothness, not lowest residual alone.
def cost(combo):
 offsets=np.array([v['off'] for v in combo]); mids=np.array([(lo+hi)/2 for _,lo,hi in obs]); return float(np.sum((offsets-mids)**2)+2*np.sum(np.diff(offsets)**2)+2*np.sum(np.diff(offsets,n=2)**2))
comb=min(itertools.product(*choices),key=cost) if args.offsets is None else [min(c,key=lambda v:abs(v['off']-off))for c,off in zip(choices,args.offsets)];assert args.offsets is None or all(abs(c['off']-off)<1e-8 for c,off in zip(comb,args.offsets));ss=np.array([r0['station']for r0 in rr]);offsets=np.array([c['off']for c in comb]);ids=np.array([np.argmin(abs(a['source_station']-v))for v in ss]);base=a['source_coords'][ids];N=a['source_normals'][ids];center=base+N*offsets[:,None];s=np.unique(np.r_[np.linspace(ss[0],ss[-1],int(np.ceil((ss[-1]-ss[0])/.5))+1),ss]);h=np.diff(ss);d=np.gradient(center,ss,axis=0);i=np.clip(np.searchsorted(ss,s)-1,0,len(ss)-2);u=(s-ss[i])/h[i];curve=(2*u**3-3*u**2+1)[:,None]*center[i]+(u**3-2*u**2+u)[:,None]*h[i,None]*d[i]+(-2*u**3+3*u**2)[:,None]*center[i+1]+(u**3-u**2)[:,None]*h[i,None]*d[i+1];tang=(6*u*u-6*u)[:,None]*center[i]/h[i,None]+(3*u*u-4*u+1)[:,None]*d[i]+(-6*u*u+6*u)[:,None]*center[i+1]/h[i,None]+(3*u*u-2*u)[:,None]*d[i+1];acc=(12*u-6)[:,None]*center[i]/h[i,None]**2+(6*u-4)[:,None]*d[i]/h[i,None]+(-12*u+6)[:,None]*center[i+1]/h[i,None]**2+(6*u-2)[:,None]*d[i+1]/h[i,None];curvature=(tang[:,0]*acc[:,1]-tang[:,1]*acc[:,0])/np.linalg.norm(tang,axis=1)**3;norm=np.column_stack([-tang[:,1],tang[:,0]]);norm/=np.linalg.norm(norm,axis=1)[:,None];oldN=np.column_stack([np.interp(s,ss,N[:,j])for j in range(2)]);norm*=np.sign(np.sum(norm*oldN,axis=1))[:,None];road=[]
qmask=np.all((x>=curve.min(axis=0)-7)&(x<=curve.max(axis=0)+7),axis=1);x=x[qmask];z=z[qmask]
for j,(pos,n) in enumerate(zip(curve,norm)):
 xy=x-pos;cc0=xy@n;ll0=xy@np.array([n[1],-n[0]]);row={'station':float(s[j]),'planes':{}}
 for half in (2.75,3.15):
  sel=(abs(ll0)<1.5)&(abs(cc0)<half);cc=cc0[sel];ll=ll0[sel];yy=z[sel];bins=np.histogram(cc,bins=np.linspace(-half,half,int(np.ceil(2*half/.5))+1))[0];A=np.column_stack([np.ones(len(cc)),ll,np.minimum(0,cc),np.maximum(0,cc)]);w=np.ones(len(cc))
  if len(cc)<4 or min(bins)<4:row['planes'][str(half)]={'pass':False,'reason':'density'};continue
  for _ in range(5):
   fit=np.linalg.lstsq(A*w[:,None]**.5,yy*w**.5,rcond=None)[0];err=yy-A@fit;w=np.minimum(1,.05/np.maximum(abs(err),1e-8))
  spread=np.percentile(err,90)-np.percentile(err,10);perbin=[];edges=np.linspace(-half,half,len(bins)+1)
  for lo,hi in zip(edges[:-1],edges[1:]):perbin.append(float(np.percentile(abs(err[(cc>=lo)&(cc<hi)]),90)))
  row['planes'][str(half)]={'pass':bool(spread<=.1 and max(abs(fit[2:]))<=.12 and max(perbin)<=.15),'spreadP80M':float(spread),'maxPerBinP90M':max(perbin),'maxCrossSlope':float(max(abs(fit[2:]))),'crownEGM2008':float(fit[0]+np.interp(s[j],ss,a['datum_shift'][ids])),'grade':float(fit[1]),'leftSlope':float(fit[2]),'rightSlope':float(fit[3]),'minBinCount':int(min(bins))}
 road.append(row)
left=curve-norm*2.75;right=curve+norm*2.75;poly=Polygon(np.r_[left,right[::-1]]);arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(curve,axis=0),axis=1))];sourceZ=np.array([v['crownEGM2008']for v in comb]);full=sum(v['planes']['2.75']['pass']for v in road);margin=sum(v['planes']['3.15']['pass']for v in road)
print(json.dumps({'status':'HOLD; geometric feasibility only, canopy/current source and continuous width not proven','observations':obs,'choiceCounts':[len(c)for c in choices],'chosenOffsetsM':offsets.tolist(),'sourceStationSpanM':float(ss[-1]-ss[0]),'correctedCurveLengthM':float(arc[-1]),'fullWidthSimple':poly.is_valid,'minRadiusM':float(1/max(abs(curvature))),'fullWidthPositiveJacobian':bool(max(abs(curvature))*2.75<1),'marginPositiveJacobian':bool(max(abs(curvature))*3.15<1),'knotCrownRiseM':float(sourceZ[-1]-sourceZ[0]),'candidateGradePct':100*float(sourceZ[-1]-sourceZ[0])/float(arc[-1]),'denseRows':len(road),'fullWidthPass':full,'marginPass':margin,'fullWidthFailures':[v for v in road if not v['planes']['2.75']['pass']],'marginFailures':[v for v in road if not v['planes']['3.15']['pass']]},indent=2))



