"""Constrained local source alignment feasibility on visible east interval only.
Manually inspected 2021-23 source image paint/edges, approximate +/-0.5m.
Do not treat as proof of unchanged 2024 road under canopy.
"""
import argparse,pathlib,json,numpy as np,hashlib,itertools
from shapely import Polygon,points,linestrings
from shapely.strtree import STRtree
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('east',type=pathlib.Path);p.add_argument('--interval',choices=['east','west','bend'],default='east');p.add_argument('--offsets',nargs='+',type=float);p.add_argument('--curve',choices=['c1','c2'],default='c1');p.add_argument('--ground',action='store_true');p.add_argument('--export-local',type=pathlib.Path);args=p.parse_args();root=args.source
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
proof=None
if args.ground:
 assert full==margin==len(road) and poly.is_valid and max(abs(curvature))*3.15<1,'ground proof requires full measured width+margin and no folds'
 # True direct crown profiles sampled along corrected center; no old virtual y.
 params=np.array([[v['planes']['2.75'][k] for k in ('crownEGM2008','leftSlope','rightSlope')] for v in road]);cx=curve[:,0];cy=curve[:,1];slopeZ=np.diff(params[:,0])/np.diff(s);gradeSource={'minPct':float(min(slopeZ)*100),'maxPct':float(max(slopeZ)*100),'stationSpanM':float(s[-1]-s[0]),'riseM':float(params[-1,0]-params[0,0])}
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
  sid=tree.nearest(points(P));start=xy[sid];delta=xy[sid+1]-start;f=np.clip(np.sum((P-start)*delta,axis=1)/np.sum(delta**2,axis=1),0,1);closest=start+f[:,None]*delta;ss0=st[sid]+f*(st[sid+1]-st[sid]);norm0=NN[sid]*(1-f[:,None])+NN[sid+1]*f[:,None];norm0/=np.linalg.norm(norm0,axis=1)[:,None];cross=np.sum((P-closest)*norm0,axis=1);distance=np.linalg.norm(P-closest,axis=1);Z=np.interp(ss0,s,params[:,0])+np.interp(ss0,s,params[:,1])*np.minimum(0,cross)+np.interp(ss0,s,params[:,2])*np.maximum(0,cross);return Z,ss0,distance
 widths=np.array([-2.75,-1.375,0,1.375,2.75]);Q=(xy[:,None,:]+NN[:,None,:]*widths[None,:,None]).reshape(-1,2);expected=(np.interp(st,s,params[:,0])[:,None]+np.interp(st,s,params[:,1])[:,None]*np.minimum(0,widths)+np.interp(st,s,params[:,2])[:,None]*np.maximum(0,widths));inside=(st>st[0]+3)&(st<st[-1]-3);proof={'gradeFromDirectDenseFit':gradeSource,'grids':[],'noDeck':True,'nonRidingOnly':True}
 for step in (1.,.5,.25):
  X=np.arange(gx[0],gx[-1]+1e-8,step);Y=np.arange(gy[0],gy[-1]+1e-8,step);XX,YY=np.meshgrid(X,Y);P=np.column_stack([XX.ravel(),YY.ravel()]);raw=sampleGrid(P,gx,gy,G);Z,ss0,distance=surface(P);fade=np.clip((3.15-distance)/.30,0,1);fade=fade*fade*(3-2*fade)*np.clip(np.minimum(ss0-st[0],st[-1]-ss0)/2,0,1);adj=(Z-raw)*fade;ground=(raw+adj).reshape(XX.shape);error=(sampleGrid(Q,X,Y,ground).reshape(expected.shape)-expected)[inside];proof['grids'].append({'renderGridM':step,'measuredDTMGridM':1,'p95ContactM':float(np.percentile(abs(error),95)),'maxContactM':float(np.max(abs(error))),'adjustmentP95M':float(np.percentile(abs(adj[fade>0]),95)),'adjustmentMaxM':float(max(abs(adj))),'groundNodes':len(P),'contactGate':bool(np.max(abs(error))<=.01)})
  if step==.25 and args.export_local is not None:
   assert proof['grids'][-1]['contactGate'],'local non-riding export requires exact contact gate';args.export_local.mkdir(parents=True,exist_ok=True)
   # Adjacent 1m source terrain context, no road outside proven local interval.
   # Native grid centers align exactly with fine patch rectangular boundary.
   BX=np.arange(gx[0]-75,gx[-1]+75+1e-8,1.);BY=np.arange(gy[0]-75,gy[-1]+75+1e-8,1.);BE,BN=np.meshgrid(BX,BY);BG=np.empty(BE.shape)
   for tx,ty in set(zip((BE.ravel()//1000).astype(int)*1000,(BN.ravel()//1000).astype(int)*1000)):
    file,sha=tiles[tx,ty];assert hashlib.sha256(file.read_bytes()).hexdigest()==sha;tile=np.memmap(file,mode='r',dtype='<f4',shape=(1000,1000));mask=((BE//1000)==tx//1000)&((BN//1000)==ty//1000);BG[mask]=tile[np.minimum(999,(ty+1000-BN[mask]).astype(int)),np.minimum(999,(BE[mask]-tx).astype(int))]
   BG+=np.mean(a['datum_shift'][ids]);assert np.isfinite(BG).all();border=np.zeros(ground.shape,dtype=bool);border[[0,-1],:]=True;border[:,[0,-1]]=True;boundaryPoints=np.column_stack([XX[border],YY[border]]);seam=np.max(abs(sampleGrid(boundaryPoints,BX,BY,BG)-ground[border]));assert seam<1e-8,'outside terrain seam mismatch'
   x0,y0=float(np.mean(cx)),float(np.mean(cy));z0=float(np.mean(params[:,0]));fine=np.stack([XX-x0,ground-z0,y0-YY],axis=-1).astype('<f4');broad=np.stack([BE-x0,BG-z0,y0-BN],axis=-1).astype('<f4')
   # Paint actual measured road on fine terrain itself; no offset deck/ribbon.
   lane=((xy[:,None,:]+NN[:,None,:]*np.array([-2.75,2.75])[None,:,None])[inside]);lanexz=np.stack([lane[:,:,0]-x0,y0-lane[:,:,1]],axis=-1).astype('<f4');camera=np.stack([xy[inside,0]-x0,np.interp(st[inside],s,params[:,0])-z0,y0-xy[inside,1]],axis=-1).astype('<f4')
   exportMeta={'status':'HOLD full-width source-only non-riding local proof','interval':args.interval,'sourceStationRange':ss[[0,-1]].tolist(),'canonicalStationSpanM':float(ss[-1]-ss[0]),'correctedCurveLengthM':float(arc[-1]),'measuredDTMGridM':1,'renderGridM':.25,'roadWidthM':5.5,'sweepMarginWidthM':6.3,'contact':proof['grids'][-1],'outerRawDTMSeamMaxM':float(seam),'fineRows':int(fine.shape[0]),'fineCols':int(fine.shape[1]),'broadRows':int(broad.shape[0]),'broadCols':int(broad.shape[1]),'coarseHoleIndexBounds':[75,int(75+len(gx)-1),75,int(75+len(gy)-1)],'cameraCount':len(camera),'sourceAcquisition':'September 2021; edition 2025, older visible ortho, 2024 canopy uncertainty','trainerEligible':False}
   np.savez_compressed(args.export_local/(args.interval+'-full-width-source-proof.npz'),fine=fine,broad=broad,lane=lanexz,camera=camera,cameraStation=st[inside],metadata=json.dumps(exportMeta));proof['exportMeta']=exportMeta
print(json.dumps({'status':'HOLD; geometric feasibility only, canopy/current source and continuous width not proven','observations':obs,'choiceCounts':[len(c)for c in choices],'chosenOffsetsM':offsets.tolist(),'sourceStationSpanM':float(ss[-1]-ss[0]),'correctedCurveLengthM':float(arc[-1]),'fullWidthSimple':poly.is_valid,'minRadiusM':float(1/max(abs(curvature))),'fullWidthPositiveJacobian':bool(max(abs(curvature))*2.75<1),'marginPositiveJacobian':bool(max(abs(curvature))*3.15<1),'knotCrownRiseM':float(sourceZ[-1]-sourceZ[0]),'candidateGradePct':100*float(sourceZ[-1]-sourceZ[0])/float(arc[-1]),'denseRows':len(road),'commonGroundProof':proof,'reverseProof':reverseProof,'fullWidthPass':full,'marginPass':margin,'fullWidthFailures':[v for v in road if not v['planes']['2.75']['pass']],'marginFailures':[v for v in road if not v['planes']['3.15']['pass']]},indent=2))







