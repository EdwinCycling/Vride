"""Constrained local source alignment feasibility on visible east interval only.
Manually inspected 2021-23 source image paint/edges, approximate +/-0.5m.
Do not treat as proof of unchanged 2024 road under canopy.
"""
import argparse,pathlib,json,numpy as np,hashlib,itertools
from shapely import Polygon,points,linestrings
from shapely.strtree import STRtree
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('east',type=pathlib.Path);p.add_argument('--interval',choices=['east','west','bend','joined-east','joined-west','joined-all-source'],default='east');p.add_argument('--offsets',nargs='+',type=float);p.add_argument('--curve',choices=['c1','c2'],default='c1');p.add_argument('--ground',action='store_true');p.add_argument('--vertical-profile',action='store_true');p.add_argument('--smooth-crown',action='store_true');p.add_argument('--fine-grid',type=float,choices=[.25,.125,.0625],default=.25);p.add_argument('--adaptive-proof',action='store_true');p.add_argument('--direct-adaptive',action='store_true');p.add_argument('--export-local',type=pathlib.Path);args=p.parse_args();root=args.source
# Only these contiguous five rows show road and paint clearly enough in 2021/23.
obs={'east':[(6641.22,1.,2.),(6649.17,.3,1.3),(6657.22,.4,1.4),(6665.23,.6,1.6),(6673.19,.8,1.8)],'west':[(6511.19,-3.,-1.6),(6519.30,-2.8,-1.7),(6527.36,-2.8,-1.5)],'bend':[(6591.70,.8,1.7),(6599.70,-1.5,-.5),(6607.98,-2.3,-1.3),(6616.98,-2.5,-1.5)],'joined-east':[(6591.70,.8,1.7),(6599.70,-1.5,-.5),(6607.98,-2.3,-1.3),(6616.98,-2.5,-1.5),(6624.97,-1.6,-.6),(6633.11,-.4,1.0),(6641.22,1.,2.),(6649.17,.3,1.3),(6657.22,.4,1.4),(6665.23,.6,1.6),(6673.19,.8,1.8)],'joined-west':[(6471.06,-1.7,-.3),(6479.12,-.1,1.1),(6487.20,.6,1.9),(6495.14,0.,1.5),(6503.15,-.8,.3),(6511.19,-3.,-1.6),(6519.30,-2.8,-1.7),(6527.36,-2.8,-1.5),(6535.54,-.8,.6),(6543.60,-2.,-.5)],'joined-all-source':[(6471.06,-1.7,-.3),(6479.12,-.1,1.1),(6487.20,.6,1.9),(6495.14,0.,1.5),(6503.15,-.8,.3),(6511.19,-3.,-1.6),(6519.30,-2.8,-1.7),(6527.36,-2.8,-1.5),(6535.54,-.8,.6),(6543.60,-2.,-.5),(6551.70,-1.6,-.3),(6559.69,-.3,.7),(6567.77,.9,1.5),(6575.75,1.1,1.4),(6583.70,.8,1.7),(6591.70,.8,1.7),(6599.70,-1.5,-.5),(6607.98,-2.3,-1.3),(6616.98,-2.5,-1.5),(6624.97,-1.6,-.6),(6633.11,-.4,1.0),(6641.22,1.,2.),(6649.17,.3,1.3),(6657.22,.4,1.4),(6665.23,.6,1.6),(6673.19,.8,1.8)]}[args.interval]
a=np.load(root/'glandon-source-crown-profile-audit.npz');q=np.load(root/'glandon-complaint-crown-173084.npz');m=q['classification']==2;x=np.column_stack([q['x'][m],q['y'][m]]);z=q['z'][m]
meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json'));assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256'];j=json.load(open(args.east/'glandon-complaint-crown-439838-job.json'));file=args.east/j['snapshot'];assert hashlib.sha256(file.read_bytes()).hexdigest()==j['snapshotSha256'];q=np.load(file);m=q['classification']==2;x=np.r_[x,np.column_stack([q['x'][m],q['y'][m]])];z=np.r_[z,q['z'][m]]
orthoName='complaint-ortho-2021-2023' if args.interval in ('east','joined-west') else 'complaint-ortho-2011-2015' if args.interval in ('joined-east','joined-all-source') else 'complaint-ortho-2016-2020';ortho=json.load(open(args.east/(orthoName+'-job.json')));assert hashlib.sha256((args.east/(orthoName+'.png')).read_bytes()).hexdigest()==ortho['sha256']
r=json.load(open(args.east/'full-width-shifted-report.json',encoding='utf-8-sig'))['rows'];rr=[min(r,key=lambda t:abs(t['station']-st)) for st,_,_ in obs];choices=[[c for c in row['candidates'] if lo-1e-8<=c['off']<=hi+1e-8] for row,(_,lo,hi) in zip(rr,obs)];assert all(choices)
# Select near visible stripe estimates and smoothness, not lowest residual alone.
def cost(combo):
 offsets=np.array([v['off'] for v in combo]); mids=np.array([(lo+hi)/2 for _,lo,hi in obs]); return float(np.sum((offsets-mids)**2)+2*np.sum(np.diff(offsets)**2)+2*np.sum(np.diff(offsets,n=2)**2))
def dynamic_choice():
 mids=np.array([(lo+hi)/2 for _,lo,hi in obs]);states={(-1,j):(float((v['off']-mids[0])**2),[j])for j,v in enumerate(choices[0])}
 for k in range(1,len(choices)):
  nxt={}
  for (pp,j),(score,path) in states.items():
   b=choices[k-1][j]['off'];a=choices[k-2][pp]['off'] if k>1 else b
   for h,c0 in enumerate(choices[k]):
    c=c0['off'];v=score+(c-mids[k])**2+2*(c-b)**2+(2*(c-2*b+a)**2 if k>1 else 0);key=(j,h)
    if key not in nxt or v<nxt[key][0]:nxt[key]=(v,path+[h])
  states=nxt
 path=min(states.values(),key=lambda z:z[0])[1];return [choices[k][j]for k,j in enumerate(path)]
comb=dynamic_choice() if args.offsets is None else [min(c,key=lambda v:abs(v['off']-off))for c,off in zip(choices,args.offsets)];assert args.offsets is None or all(abs(c['off']-off)<1e-8 for c,off in zip(comb,args.offsets));ss=np.array([r0['station']for r0 in rr]);offsets=np.array([c['off']for c in comb]);ids=np.array([np.argmin(abs(a['source_station']-v))for v in ss]);base=a['source_coords'][ids];N=a['source_normals'][ids];center=base+N*offsets[:,None];s=np.unique(np.r_[np.linspace(ss[0],ss[-1],int(np.ceil((ss[-1]-ss[0])/.5))+1),ss]);h=np.diff(ss);d=np.gradient(center,ss,axis=0);i=np.clip(np.searchsorted(ss,s)-1,0,len(ss)-2);u=(s-ss[i])/h[i];curve=(2*u**3-3*u**2+1)[:,None]*center[i]+(u**3-2*u**2+u)[:,None]*h[i,None]*d[i]+(-2*u**3+3*u**2)[:,None]*center[i+1]+(u**3-u**2)[:,None]*h[i,None]*d[i+1];tang=(6*u*u-6*u)[:,None]*center[i]/h[i,None]+(3*u*u-4*u+1)[:,None]*d[i]+(-6*u*u+6*u)[:,None]*center[i+1]/h[i,None]+(3*u*u-2*u)[:,None]*d[i+1];acc=(12*u-6)[:,None]*center[i]/h[i,None]**2+(6*u-4)[:,None]*d[i]/h[i,None]+(-12*u+6)[:,None]*center[i+1]/h[i,None]**2+(6*u-2)[:,None]*d[i+1]/h[i,None];curvature=(tang[:,0]*acc[:,1]-tang[:,1]*acc[:,0])/np.linalg.norm(tang,axis=1)**3;norm=np.column_stack([-tang[:,1],tang[:,0]]);norm/=np.linalg.norm(norm,axis=1)[:,None];oldN=np.column_stack([np.interp(s,ss,N[:,j])for j in range(2)]);norm*=np.sign(np.sum(norm*oldN,axis=1))[:,None];road=[]
if args.curve=='c2':
 H=np.diff(ss);delta=np.diff(center,axis=0)/H[:,None];M=np.zeros((len(ss),len(ss)));B=np.zeros_like(center);M[0,0]=M[-1,-1]=1
 for k in range(1,len(ss)-1):M[k,k-1]=H[k-1];M[k,k]=2*(H[k-1]+H[k]);M[k,k+1]=H[k];B[k]=6*(delta[k]-delta[k-1])
 # Natural cubic, analytic C2 support through exact constrained centers.
 Q=np.linalg.solve(M,B);hh=H[i,None];U=u[:,None];V=1-U;curve=V*center[i]+U*center[i+1]+hh**2/6*((V**3-V)*Q[i]+(U**3-U)*Q[i+1]);tang=delta[i]+hh/6*((1-3*V**2)*Q[i]+(3*U**2-1)*Q[i+1]);acc=V*Q[i]+U*Q[i+1];curvature=(tang[:,0]*acc[:,1]-tang[:,1]*acc[:,0])/np.linalg.norm(tang,axis=1)**3;norm=np.column_stack([-tang[:,1],tang[:,0]]);norm/=np.linalg.norm(norm,axis=1)[:,None];norm*=np.sign(np.sum(norm*oldN,axis=1))[:,None]
 # Independent reverse natural cubic, not simply reverse forward arrays.
 rs=ss[-1]-ss[::-1]; rc=center[::-1];rt=ss[-1]-s[::-1];RH=np.diff(rs);RD=np.diff(rc,axis=0)/RH[:,None];RM=np.zeros((len(rs),len(rs)));RB=np.zeros_like(rc);RM[0,0]=RM[-1,-1]=1
 for k in range(1,len(rs)-1):RM[k,k-1]=RH[k-1];RM[k,k]=2*(RH[k-1]+RH[k]);RM[k,k+1]=RH[k];RB[k]=6*(RD[k]-RD[k-1])
 RQ=np.linalg.solve(RM,RB);ri=np.clip(np.searchsorted(rs,rt,side='right')-1,0,len(rs)-2);rh=RH[ri,None];ru=(rt-rs[ri])[:,None]/rh;rv=1-ru;rp=rv*rc[ri]+ru*rc[ri+1]+rh**2/6*((rv**3-rv)*RQ[ri]+(ru**3-ru)*RQ[ri+1]);rd=RD[ri]+rh/6*((1-3*rv**2)*RQ[ri]+(3*ru**2-1)*RQ[ri+1]);rn=np.column_stack([-rd[:,1],rd[:,0]]);rn/=np.linalg.norm(rn,axis=1)[:,None];rn*=np.sign(np.sum(rn*(-oldN[::-1]),axis=1))[:,None];reverseProof={'pointMaxErrorM':float(np.max(np.linalg.norm(rp[::-1]-curve,axis=1))),'tangentMaxError':float(np.max(np.linalg.norm(rd[::-1]+tang,axis=1))),'normalMaxError':float(np.max(np.linalg.norm(rn[::-1]+norm,axis=1))),'fullWidthSweptEdgeMaxErrorM':float(max(np.max(np.linalg.norm((rp+rn*2.75)[::-1]-(curve-norm*2.75),axis=1)),np.max(np.linalg.norm((rp-rn*2.75)[::-1]-(curve+norm*2.75),axis=1)))),'marginSweptEdgeMaxErrorM':float(max(np.max(np.linalg.norm((rp+rn*3.15)[::-1]-(curve-norm*3.15),axis=1)),np.max(np.linalg.norm((rp-rn*3.15)[::-1]-(curve+norm*3.15),axis=1))))}
else: reverseProof=None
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
  if reverseProof is not None and half==2.75:
   R=np.column_stack([np.ones(len(cc)),-ll,np.minimum(0,-cc),np.maximum(0,-cc)]);rw=np.ones(len(cc))
   for _ in range(5):
    rf=np.linalg.lstsq(R*rw[:,None]**.5,yy*rw**.5,rcond=None)[0];re=yy-R@rf;rw=np.minimum(1,.05/np.maximum(abs(re),1e-8))
   reverseProof['directFitCrownMaxErrorM']=max(reverseProof.get('directFitCrownMaxErrorM',0),float(abs(rf[0]-fit[0])));reverseProof['directGradeOppositeMaxError']=max(reverseProof.get('directGradeOppositeMaxError',0),float(abs(rf[1]+fit[1])));reverseProof['crossfallSwapMaxError']=max(reverseProof.get('crossfallSwapMaxError',0),float(max(abs(rf[2]+fit[3]),abs(rf[3]+fit[2]))));reverseProof['directFitResidualMaxDifferenceM']=max(reverseProof.get('directFitResidualMaxDifferenceM',0),float(max(abs(re-err))))
 road.append(row)
left=curve-norm*2.75;right=curve+norm*2.75;poly=Polygon(np.r_[left,right[::-1]]);arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(curve,axis=0),axis=1))];sourceZ=np.array([v['crownEGM2008']for v in comb]);full=sum(v['planes']['2.75']['pass']for v in road);margin=sum(v['planes']['3.15']['pass']for v in road)
verticalProof=None
if args.vertical_profile:
 assert full==margin==len(road) and poly.is_valid and max(abs(curvature))*3.15<1
 # Work in corrected physical horizontal arc length, not old virtual chainage.
 measured=np.array([v['planes']['2.75']['crownEGM2008']for v in road]);L=arc[-1];N0=int(np.ceil(L/.5))+1;uniform=np.linspace(0,L,N0);raw=np.interp(uniform,arc,measured);D=np.zeros((N0-2,N0));
 for k in range(N0-2):D[k,k:k+3]=[1,-2,1]
 def cubic_eval(x,y,t):
  H=np.diff(x);delta=np.diff(y)/H;diag=np.ones(len(x));lo=np.zeros(len(x));hi=np.zeros(len(x));rhs=np.zeros(len(x))
  for k in range(1,len(x)-1):lo[k]=H[k-1];diag[k]=2*(H[k-1]+H[k]);hi[k]=H[k];rhs[k]=6*(delta[k]-delta[k-1])
  for k in range(1,len(x)):
   f=lo[k]/diag[k-1];diag[k]-=f*hi[k-1];rhs[k]-=f*rhs[k-1]
  Q=np.zeros(len(x));Q[-1]=rhs[-1]/diag[-1]
  for k in range(len(x)-2,-1,-1):Q[k]=(rhs[k]-hi[k]*Q[k+1])/diag[k]
  i=np.clip(np.searchsorted(x,t,side='right')-1,0,len(x)-2);h=H[i];u=(t-x[i])/h;v=1-u;return v*y[i]+u*y[i+1]+h*h/6*((v**3-v)*Q[i]+(u**3-u)*Q[i+1]),delta[i]+h/6*((1-3*v*v)*Q[i]+(3*u*u-1)*Q[i+1]),v*Q[i]+u*Q[i+1]
 def fit(y,lam):
  # endpoints fixed exactly, second-difference regularization on measured heights.
  M=np.eye(len(y))+lam*(D.T@D);out=y.copy();out[1:-1]=np.linalg.solve(M[1:-1,1:-1],y[1:-1]-M[1:-1,0]*y[0]-M[1:-1,-1]*y[-1]);return out
 fine=np.linspace(0,L,int(np.ceil(L/.05))+1);rawGrade=np.diff(raw)/np.diff(uniform)*100.;comparison=np.linspace(0,L-5,max(2,int((L-5)/.5)+1));raw5=(np.interp(comparison+5,arc,measured)-np.interp(comparison,arc,measured))/5*100;rows=[]
 for lam in (.1,.3,1.,3.,10.,30.,100.,300.):
  zfit=fit(raw,lam);z0,g0,gprime=cubic_eval(uniform,zfit,fine);obsFit,_,_=cubic_eval(uniform,zfit,arc);a5,_,_=cubic_eval(uniform,zfit,comparison);b5,_,_=cubic_eval(uniform,zfit,comparison+5);g5=(b5-a5)/5*100;err=obsFit-measured;revfit=fit(raw[::-1],lam);rz,rg,_=cubic_eval(uniform,revfit,L-fine[::-1]);rows.append({'lambda':lam,'maxMeasuredCrownDepartureM':float(max(abs(err))),'p95MeasuredCrownDepartureM':float(np.percentile(abs(err),95)),'max5mGradeDifferencePp':float(max(abs(g5-raw5))),'minGradePct':float(min(g0)*100),'maxGradePct':float(max(g0)*100),'maxGradeRatePpPerM':float(max(abs(gprime))*100),'maxAdjacentGradeStepPpAt005M':float(max(abs(np.diff(g0)))*100),'exactEndpointErrorM':float(max(abs(zfit[[0,-1]]-raw[[0,-1]]))),'reverseHeightMaxErrorM':float(max(abs(rz[::-1]-z0))),'reverseOppositeGradeMaxError':float(max(abs(rg[::-1]+g0))),'gatePass':bool(max(abs(err))<=.03 and max(abs(g5-raw5))<=.5 and min(g0)>0)})
 good=[v for v in rows if v['gatePass']];verticalProof={'correctedHorizontalLengthM':float(L),'measuredCrownRiseM':float(measured[-1]-measured[0]),'baselineUniformGradeMinPct':float(min(rawGrade)),'baselineUniformGradeMaxPct':float(max(rawGrade)),'baselineMaxAdjacentGradeStepPpAt05M':float(max(abs(np.diff(rawGrade)))),'candidateGate':'max source departure .03m, local 5m grade difference .5pp, monotone uphill, endpoints exact; no trainer or source ground changes','rows':rows,'selected':max(good,key=lambda v:v['lambda']) if good else None}
proof=None
if args.ground:
 assert full==margin==len(road) and poly.is_valid and max(abs(curvature))*3.15<1,'ground proof requires full measured width+margin and no folds'
 # True direct crown profiles sampled along corrected center; no old virtual y.
 params=np.array([[v['planes']['2.75'][k] for k in ('crownEGM2008','leftSlope','rightSlope')] for v in road]);directCrown=params[:,0].copy(); smoothFit=None
 if args.smooth_crown:
  assert verticalProof and verticalProof['selected'],'smooth crown gate required';smoothFit=fit(raw,verticalProof['selected']['lambda']);params[:,0]=cubic_eval(uniform,smoothFit,arc)[0]
 def crown_at(station):return cubic_eval(uniform,smoothFit,np.interp(station,s,arc))[0] if smoothFit is not None else np.interp(station,s,directCrown)
 cx=curve[:,0];cy=curve[:,1];slopeZ=np.diff(directCrown)/np.diff(s);gradeSource={'minPct':float(min(slopeZ)*100),'maxPct':float(max(slopeZ)*100),'stationSpanM':float(s[-1]-s[0]),'riseM':float(directCrown[-1]-directCrown[0])}
 # Source grid is 1m measured. Finer grids below are interpolation/render tessellation only.
 gx=np.arange(np.floor(cx.min()-8),np.ceil(cx.max()+8))+0.5;gy=np.arange(np.floor(cy.min()-8),np.ceil(cy.max()+8))+0.5;E,Nn=np.meshgrid(gx,gy);G=np.empty(E.shape);srcdir=root.parent/'vride-glandon-croix-source-20261225/glandon-full-dtm';man=json.load(open(srcdir/'manifest.json'));assert hashlib.sha256((srcdir/'manifest.json').read_bytes()).hexdigest()==meta['sourceManifestSHA256'];tiles={}
 for f in man['jobs']:
  path=srcdir/f['file'];tx,ty,_,_=f['bbox'];tiles[tx,ty]=(path,f['sha256'])
 for tx,ty in set(zip((E.ravel()//1000).astype(int)*1000,(Nn.ravel()//1000).astype(int)*1000)):
  file,sha=tiles[tx,ty];assert hashlib.sha256(file.read_bytes()).hexdigest()==sha;tile=np.memmap(file,mode='r',dtype='<f4',shape=(1000,1000));mask=((E//1000)==tx//1000)&((Nn//1000)==ty//1000);G[mask]=tile[np.minimum(999,(ty+1000-Nn[mask]).astype(int)),np.minimum(999,(E[mask]-tx).astype(int))]
 G+=np.mean(a['datum_shift'][ids]);assert np.isfinite(G).all()
 def sampleGrid(P,gx,gy,Z):
  uu=(P[:,0]-gx[0])/(gx[1]-gx[0]);vv=(P[:,1]-gy[0])/(gy[1]-gy[0]);ix=np.clip(np.floor(uu).astype(int),0,len(gx)-2);iy=np.clip(np.floor(vv).astype(int),0,len(gy)-2);f=uu-ix;v=vv-iy;A=Z[iy,ix];B=Z[iy+1,ix];C=Z[iy,ix+1];D=Z[iy+1,ix+1];return np.where(f+v<=1,A+(C-A)*f+(B-A)*v,D+(B-D)*(1-f)+(C-D)*(1-v))
 # Dense interpolation of verified station/plane knots (no inferred boundary continuation).
 st=np.unique(np.r_[np.linspace(s[0],s[-1],int(np.ceil((s[-1]-s[0])/.05))+1),s]);xy=np.column_stack([np.interp(st,s,curve[:,j])for j in range(2)]);NN=np.column_stack([np.interp(st,s,norm[:,j])for j in range(2)]);NN/=np.linalg.norm(NN,axis=1)[:,None];seg=np.stack((xy[:-1],xy[1:]),axis=1);tree=STRtree(linestrings(seg))
 def surface(P):
  sid=tree.nearest(points(P));start=xy[sid];delta=xy[sid+1]-start;f=np.clip(np.sum((P-start)*delta,axis=1)/np.sum(delta**2,axis=1),0,1);closest=start+f[:,None]*delta;ss0=st[sid]+f*(st[sid+1]-st[sid]);norm0=NN[sid]*(1-f[:,None])+NN[sid+1]*f[:,None];norm0/=np.linalg.norm(norm0,axis=1)[:,None];cross=np.sum((P-closest)*norm0,axis=1);distance=np.linalg.norm(P-closest,axis=1);Z=crown_at(ss0)+np.interp(ss0,s,params[:,1])*np.minimum(0,cross)+np.interp(ss0,s,params[:,2])*np.maximum(0,cross);return Z,ss0,distance
 widths=np.array([-2.75,-1.375,0,1.375,2.75]);Q=(xy[:,None,:]+NN[:,None,:]*widths[None,:,None]).reshape(-1,2);expected=(crown_at(st)[:,None]+np.interp(st,s,params[:,1])[:,None]*np.minimum(0,widths)+np.interp(st,s,params[:,2])[:,None]*np.maximum(0,widths));inside=(st>st[0]+3)&(st<st[-1]-3);directExpected=(np.interp(st,s,directCrown)[:,None]+np.interp(st,s,params[:,1])[:,None]*np.minimum(0,widths)+np.interp(st,s,params[:,2])[:,None]*np.maximum(0,widths));proof={'gradeFromDirectDenseFit':gradeSource,'smoothCrown':bool(smoothFit is not None),'visualCrownVersusDirectMaxM':float(np.max(abs(expected-directExpected))),'grids':[],'noDeck':True,'nonRidingOnly':True}
 if args.direct_adaptive:
  # Allocate native cells and subdivide only certified source-crown corridor.
  # Circumscribed native-cell radius sqrt(2)/2 guarantees no non-refined cell
  # can contain a point within 3.15m adjustment radius. No full fine rectangle.
  step=args.fine_grid;n=int(round(1/step));nx=len(gx)-1;ny=len(gy)-1;assert n%2==0;CX,CY=np.meshgrid(gx[:-1]+.5,gy[:-1]+.5);centers=np.column_stack([CX.ravel(),CY.ravel()]);selected=np.unique(tree.query(points(centers),predicate='dwithin',distance=3.15+np.sqrt(.5))[0]);ref=np.zeros(nx*ny,dtype=bool);ref[selected]=True;ref=ref.reshape(ny,nx);roadQ=Q.reshape(-1,2);qx=np.clip(np.floor(roadQ[:,0]-gx[0]).astype(int),0,nx-1);qy=np.clip(np.floor(roadQ[:,1]-gy[0]).astype(int),0,ny-1);assert np.all(ref[qy,qx]);vertices={};tri=[];edges={};coarseVertices=set();transition=0;native=0
  def vertex(xi,yi):
   key=(xi,yi)
   if key not in vertices:vertices[key]=len(vertices)
   return vertices[key]
  def triangle(a,b,c,coarse=False):
   ids0=[vertex(*a),vertex(*b),vertex(*c)];assert len(set(ids0))==3;tri.append(ids0)
   if coarse:coarseVertices.update(ids0)
   for q,r in zip(ids0,ids0[1:]+ids0[:1]):key=(min(q,r),max(q,r));edges[key]=edges.get(key,0)+1
  for iy0 in range(ny):
   for ix0 in range(nx):
    x0=ix0*n;y0=iy0*n;x1=x0+n;y1=y0+n
    if ref[iy0,ix0]:
     for yy in range(y0,y1):
      for xx in range(x0,x1):triangle((xx,yy),(xx+1,yy),(xx,yy+1));triangle((xx+1,yy+1),(xx,yy+1),(xx+1,yy))
     continue
    bottom=iy0>0 and ref[iy0-1,ix0];right=ix0<nx-1 and ref[iy0,ix0+1];top=iy0<ny-1 and ref[iy0+1,ix0];left=ix0>0 and ref[iy0,ix0-1]
    if not any((bottom,right,top,left)):
     native+=1;triangle((x0,y0),(x1,y0),(x0,y1),True);triangle((x1,y1),(x0,y1),(x1,y0),True);continue
    transition+=1;boundary=[];boundary.extend((xx,y0)for xx in (range(x0,x1) if bottom else [x0]));boundary.extend((x1,yy)for yy in (range(y0,y1) if right else [y0]));boundary.extend((xx,y1)for xx in (range(x1,x0,-1) if top else [x1]));boundary.extend((x0,yy)for yy in (range(y1,y0,-1) if left else [y1]));center=(x0+n//2,y0+n//2)
    for aa,bb in zip(boundary,boundary[1:]+boundary[:1]):triangle(center,aa,bb,True)
  inverse={v:k for k,v in vertices.items()};bad=[];borderCount=0
  for (aa,bb),count in edges.items():
   xa,ya=inverse[aa];xb,yb=inverse[bb];border=(xa==xb and xa in (0,nx*n))or(ya==yb and ya in (0,ny*n));expectedCount=1 if border else 2
   if count!=expectedCount:bad.append((aa,bb,count,expectedCount))
   borderCount+=int(border)
  assert not bad,'adaptive grid nonmanifold/T-junction';vxy=np.array([inverse[k]for k in range(len(vertices))],float);P=np.column_stack([gx[0]+vxy[:,0]*step,gy[0]+vxy[:,1]*step]);rawV=sampleGrid(P,gx,gy,G);near=np.unique(tree.query(points(P),predicate='dwithin',distance=3.15)[0]);Z,ss0,distance=surface(P[near]);fade=np.clip((3.15-distance)/.30,0,1);fade=fade*fade*(3-2*fade)*np.clip(np.minimum(ss0-st[0],st[-1]-ss0)/2,0,1);adj=(Z-rawV[near])*fade;V=rawV.copy();V[near]+=adj;coarse=np.array(sorted(coarseVertices));rawSeam=float(max(abs(V[coarse]-rawV[coarse]))) if len(coarse) else 0.;assert rawSeam<=1e-10
  faces=np.array(tri,int);A=vxy[faces[:,0]];B=vxy[faces[:,1]];C=vxy[faces[:,2]];area2=(B[:,0]-A[:,0])*(C[:,1]-A[:,1])-(B[:,1]-A[:,1])*(C[:,0]-A[:,0]);assert np.min(area2)>0;area=float(area2.sum()*.5*step*step);assert abs(area-nx*ny)<1e-8;faceSet={tuple(sorted(f))for f in tri};uu=(roadQ[:,0]-gx[0])/step;vv=(roadQ[:,1]-gy[0])/step;ix=np.clip(np.floor(uu).astype(int),0,nx*n-1);iy=np.clip(np.floor(vv).astype(int),0,ny*n-1);ff=uu-ix;gg=vv-iy;heights=[]
  for xx,yy,f,g in zip(ix,iy,ff,gg):
   if f+g<=1:keys=[(xx,yy),(xx+1,yy),(xx,yy+1)];weights=[1-f-g,f,g]
   else:keys=[(xx+1,yy+1),(xx,yy+1),(xx+1,yy)];weights=[f+g-1,1-f,1-g]
   ids0=[vertices[k]for k in keys];assert tuple(sorted(ids0))in faceSet;heights.append(sum(w*V[k]for w,k in zip(weights,ids0)))
  heights=np.array(heights).reshape(expected.shape);error=(heights-expected)[inside];directError=(heights-directExpected)[inside];countRect=(nx*n+1)*(ny*n+1);proof['directAdaptiveMesh']={'nativeCells':int(nx*ny),'refinedCells':int(ref.sum()),'transitionCells':int(transition),'untouchedNativeCells':int(native),'vertices':len(vertices),'triangles':len(tri),'fullRectVerticesNotAllocated':int(countRect),'vertexReductionPct':100*(1-len(vertices)/countRect),'internalEdgeErrors':len(bad),'exteriorEdges':borderCount,'allRoadSamplesRefined':True,'rawCoarseInterfaceMaxM':rawSeam,'areaM2':area,'positiveTriangleWinding':True,'roadSamples':int(error.size),'p95ContactM':float(np.percentile(abs(error),95)),'maxContactM':float(max(abs(error).ravel())),'directMeasuredContactMaxM':float(max(abs(directError).ravel())),'adjustmentP95M':float(np.percentile(abs(adj[fade>0]),95)),'adjustmentMaxM':float(max(abs(adj))),'contactGate':bool(max(abs(error).ravel())<=.01),'measuredGridM':1,'renderSubdivisionM':step,'noDeck':True}
 for step in ([] if args.direct_adaptive else sorted(set([1.,.5,.25,args.fine_grid]),reverse=True)):
  X=np.arange(gx[0],gx[-1]+1e-8,step);Y=np.arange(gy[0],gy[-1]+1e-8,step);XX,YY=np.meshgrid(X,Y);P=np.column_stack([XX.ravel(),YY.ravel()]);raw=sampleGrid(P,gx,gy,G);near=np.unique(tree.query(points(P),predicate="dwithin",distance=3.15)[0]);Z,ss0,distance=surface(P[near]);fade=np.clip((3.15-distance)/.30,0,1);fade=fade*fade*(3-2*fade)*np.clip(np.minimum(ss0-st[0],st[-1]-ss0)/2,0,1);adj=(Z-raw[near])*fade;adjusted=raw.copy();adjusted[near]+=adj;ground=adjusted.reshape(XX.shape);actualGround=sampleGrid(Q,X,Y,ground).reshape(expected.shape);error=(actualGround-expected)[inside];directError=(actualGround-directExpected)[inside];proof['grids'].append({'directMeasuredContactMaxM':float(np.max(abs(directError))),'renderGridM':step,'measuredDTMGridM':1,'p95ContactM':float(np.percentile(abs(error),95)),'maxContactM':float(np.max(abs(error))),'adjustmentP95M':float(np.percentile(abs(adj[fade>0]),95)),'adjustmentMaxM':float(max(abs(adj))),'groundNodes':len(P),'contactGate':bool(np.max(abs(error))<=.01)})
  if args.adaptive_proof and step==args.fine_grid:
   # Keep native 1m cells outside source-crown fit; refine only cells containing
   # nonzero source terrain adjustment or actual measured road footprint.
   # Transition cells preserve native triangle plane via diagonal-center fan
   # and share every fine-neighbor boundary vertex exactly.
   n=int(round(1/step));nx=len(gx)-1;ny=len(gy)-1;assert len(X)==nx*n+1 and len(Y)==ny*n+1 and n%2==0
   deltaGrid=(adjusted-raw).reshape(XX.shape);ref=np.zeros((ny,nx),bool)
   for iy0 in range(ny):
    for ix0 in range(nx):ref[iy0,ix0]=np.any(abs(deltaGrid[iy0*n:(iy0+1)*n+1,ix0*n:(ix0+1)*n+1])>1e-12)
   roadQ=Q.reshape(-1,2);qx=np.clip(np.floor(roadQ[:,0]-gx[0]).astype(int),0,nx-1);qy=np.clip(np.floor(roadQ[:,1]-gy[0]).astype(int),0,ny-1);ref[qy,qx]=True
   vertices={};tri=[];edges={};transition=0;native=0;maxRawInterface=0.
   def vertex(xi,yi):
    key=(xi,yi)
    if key not in vertices:vertices[key]=len(vertices)
    return vertices[key]
   def triangle(a,b,c):
    ids0=[vertex(*a),vertex(*b),vertex(*c)];assert len(set(ids0))==3;tri.append(ids0)
    for q,r in zip(ids0,ids0[1:]+ids0[:1]):key=(min(q,r),max(q,r));edges[key]=edges.get(key,0)+1
   for iy0 in range(ny):
    for ix0 in range(nx):
     x0=ix0*n;y0=iy0*n;x1=x0+n;y1=y0+n
     if ref[iy0,ix0]:
      for yy in range(y0,y1):
       for xx in range(x0,x1):triangle((xx,yy),(xx+1,yy),(xx,yy+1));triangle((xx+1,yy+1),(xx,yy+1),(xx+1,yy))
      continue
     assert np.max(abs(deltaGrid[y0:y1+1,x0:x1+1]))<=1e-12
     bottom=iy0>0 and ref[iy0-1,ix0];right=ix0<nx-1 and ref[iy0,ix0+1];top=iy0<ny-1 and ref[iy0+1,ix0];left=ix0>0 and ref[iy0,ix0-1]
     if not any((bottom,right,top,left)):
      native+=1;triangle((x0,y0),(x1,y0),(x0,y1));triangle((x1,y1),(x0,y1),(x1,y0));continue
     transition+=1;boundary=[];boundary.extend((xx,y0)for xx in (range(x0,x1) if bottom else [x0]));boundary.extend((x1,yy)for yy in (range(y0,y1) if right else [y0]));boundary.extend((xx,y1)for xx in (range(x1,x0,-1) if top else [x1]));boundary.extend((x0,yy)for yy in (range(y1,y0,-1) if left else [y1]));center=(x0+n//2,y0+n//2)
     for aa,bb in zip(boundary,boundary[1:]+boundary[:1]):triangle(center,aa,bb)
   inverse={v:k for k,v in vertices.items()};bad=[];borderCount=0
   for (aa,bb),count in edges.items():
    x0,y0=inverse[aa];x1,y1=inverse[bb];border=(x0==x1 and x0 in (0,nx*n))or(y0==y1 and y0 in (0,ny*n));expectedCount=1 if border else 2
    if count!=expectedCount:bad.append((aa,bb,count,expectedCount))
    borderCount+=int(border)
   assert not bad,'adaptive grid nonmanifold/T-junction';assert np.all(ref[qy,qx]);proof['adaptiveMesh']={'nativeCells':int(nx*ny),'refinedCells':int(ref.sum()),'transitionCells':int(transition),'untouchedNativeCells':int(native),'vertices':len(vertices),'triangles':len(tri),'fullRectVertices':int(ground.size),'vertexReductionPct':100*(1-len(vertices)/ground.size),'internalEdgeErrors':len(bad),'exteriorEdges':borderCount,'allRoadSamplesRefined':True,'contactSameAsFullGrid':True,'sourceBoundaryRawUnchanged':True}
   # Independent adaptive face lookup via emitted index connectivity, not
   # direct rectangular sampling. Check actual topological faces and heights.
   vertexXY=np.array([inverse[k] for k in range(len(vertices))],dtype=float);faces=np.array(tri,dtype=int);A=vertexXY[faces[:,0]];B=vertexXY[faces[:,1]];C=vertexXY[faces[:,2]];area2=(B[:,0]-A[:,0])*(C[:,1]-A[:,1])-(B[:,1]-A[:,1])*(C[:,0]-A[:,0]);assert np.min(area2)>0;area=float(area2.sum()*.5*step*step);assert abs(area-nx*ny)<1e-8
   faceSet={tuple(sorted(f))for f in tri};uu=(roadQ[:,0]-X[0])/step;vv=(roadQ[:,1]-Y[0])/step;ix=np.clip(np.floor(uu).astype(int),0,len(X)-2);iy=np.clip(np.floor(vv).astype(int),0,len(Y)-2);ff=uu-ix;gg=vv-iy;adaptiveHeight=[]
   for xx,yy,f,g in zip(ix,iy,ff,gg):
    if f+g<=1:keys=[(xx,yy),(xx+1,yy),(xx,yy+1)];weights=[1-f-g,f,g]
    else:keys=[(xx+1,yy+1),(xx,yy+1),(xx+1,yy)];weights=[f+g-1,1-f,1-g]
    ids0=[vertices[k]for k in keys];assert tuple(sorted(ids0)) in faceSet;adaptiveHeight.append(sum(w*ground[k[1],k[0]]for w,k in zip(weights,keys)))
   adaptiveHeight=np.array(adaptiveHeight).reshape(expected.shape);ae=(adaptiveHeight-expected)[inside];assert np.max(abs(ae))<=.01;assert np.max(abs(ae-error))<1e-9
   proof['adaptiveMesh'].update({'areaM2':area,'expectedAreaM2':float(nx*ny),'positiveTriangleWinding':True,'adaptiveRoadSamples':int(ae.size),'adaptiveContactP95M':float(np.percentile(abs(ae),95)),'adaptiveContactMaxM':float(np.max(abs(ae))),'adaptiveVersusRectContactMaxDifferenceM':float(np.max(abs(ae-error)))})
  if step==args.fine_grid and args.export_local is not None:
   assert proof['grids'][-1]['contactGate'],'local non-riding export requires exact contact gate';args.export_local.mkdir(parents=True,exist_ok=True)
   # Adjacent 1m source terrain context, no road outside proven local interval.
   # Native grid centers align exactly with fine patch rectangular boundary.
   BX=np.arange(gx[0]-75,gx[-1]+75+1e-8,1.);BY=np.arange(gy[0]-75,gy[-1]+75+1e-8,1.);BE,BN=np.meshgrid(BX,BY);BG=np.empty(BE.shape)
   for tx,ty in set(zip((BE.ravel()//1000).astype(int)*1000,(BN.ravel()//1000).astype(int)*1000)):
    file,sha=tiles[tx,ty];assert hashlib.sha256(file.read_bytes()).hexdigest()==sha;tile=np.memmap(file,mode='r',dtype='<f4',shape=(1000,1000));mask=((BE//1000)==tx//1000)&((BN//1000)==ty//1000);BG[mask]=tile[np.minimum(999,(ty+1000-BN[mask]).astype(int)),np.minimum(999,(BE[mask]-tx).astype(int))]
   BG+=np.mean(a['datum_shift'][ids]);assert np.isfinite(BG).all();border=np.zeros(ground.shape,dtype=bool);border[[0,-1],:]=True;border[:,[0,-1]]=True;boundaryPoints=np.column_stack([XX[border],YY[border]]);seam=np.max(abs(sampleGrid(boundaryPoints,BX,BY,BG)-ground[border]));assert seam<1e-8,'outside terrain seam mismatch'
   x0,y0=float(np.mean(cx)),float(np.mean(cy));z0=float(np.mean(params[:,0]));fine=np.stack([XX-x0,ground-z0,y0-YY],axis=-1).astype('<f4');broad=np.stack([BE-x0,BG-z0,y0-BN],axis=-1).astype('<f4')
   # Paint actual measured road on fine terrain itself; no offset deck/ribbon.
   lane=((xy[:,None,:]+NN[:,None,:]*np.array([-2.75,2.75])[None,:,None])[inside]);lanexz=np.stack([lane[:,:,0]-x0,y0-lane[:,:,1]],axis=-1).astype('<f4');camera=np.stack([xy[inside,0]-x0,crown_at(st[inside])-z0,y0-xy[inside,1]],axis=-1).astype('<f4')
   exportMeta={'status':'HOLD full-width source-only non-riding local proof','interval':args.interval,'sourceStationRange':ss[[0,-1]].tolist(),'canonicalStationSpanM':float(ss[-1]-ss[0]),'correctedCurveLengthM':float(arc[-1]),'measuredDTMGridM':1,'renderGridM':step,'roadWidthM':5.5,'sweepMarginWidthM':6.3,'contact':proof['grids'][-1],'outerRawDTMSeamMaxM':float(seam),'fineRows':int(fine.shape[0]),'fineCols':int(fine.shape[1]),'broadRows':int(broad.shape[0]),'broadCols':int(broad.shape[1]),'coarseHoleIndexBounds':[75,int(75+len(gx)-1),75,int(75+len(gy)-1)],'cameraCount':len(camera),'sourceAcquisition':'September 2021; edition 2025, older visible ortho, 2024 canopy uncertainty','trainerEligible':False,'smoothCrown':bool(smoothFit is not None),'verticalProfile':verticalProof['selected'] if smoothFit is not None else None}
   extra={} 
   if args.adaptive_proof:
    xi=vertexXY[:,0].astype(int);yi=vertexXY[:,1].astype(int);apos=np.column_stack([X[xi]-x0,ground[yi,xi]-z0,y0-Y[yi]]).astype('<f4');extra={'adaptiveVertices':apos,'adaptiveIndices':faces.astype('<u4')};exportMeta['adaptiveMesh']=proof['adaptiveMesh']
   np.savez_compressed(args.export_local/(args.interval+'-full-width-source-proof.npz'),fine=fine,broad=broad,lane=lanexz,camera=camera,cameraStation=st[inside],metadata=json.dumps(exportMeta),**extra);proof['exportMeta']=exportMeta
print(json.dumps({'status':'HOLD; geometric feasibility only, canopy/current source and continuous width not proven','observations':obs,'maskedGapDirectOnly':args.interval=='joined-all-source','choiceCounts':[len(c)for c in choices],'chosenOffsetsM':offsets.tolist(),'sourceStationSpanM':float(ss[-1]-ss[0]),'correctedCurveLengthM':float(arc[-1]),'fullWidthSimple':poly.is_valid,'minRadiusM':float(1/max(abs(curvature))),'fullWidthPositiveJacobian':bool(max(abs(curvature))*2.75<1),'marginPositiveJacobian':bool(max(abs(curvature))*3.15<1),'knotCrownRiseM':float(sourceZ[-1]-sourceZ[0]),'candidateGradePct':100*float(sourceZ[-1]-sourceZ[0])/float(arc[-1]),'denseRows':len(road),'commonGroundProof':proof,'verticalProof':verticalProof,'reverseProof':reverseProof,'fullWidthPass':full,'marginPass':margin,'fullWidthFailures':[v for v in road if not v['planes']['2.75']['pass']],'marginFailures':[v for v in road if not v['planes']['3.15']['pass']]},indent=2))





















