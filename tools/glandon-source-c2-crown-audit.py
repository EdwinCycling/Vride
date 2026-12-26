"""CPU-only Glandon IGN source C2 crown audit; no runtime/asset exports.
Usage: python tools/glandon-source-c2-crown-audit.py <authorized local diagnostic dir>
"""
import argparse, json, hashlib, pathlib, numpy as np
from shapely import points, linestrings, LineString, Polygon
from shapely.strtree import STRtree

def cubic(x,t,y,kind):
    n=len(x); h=np.diff(x); m=np.zeros((n,n)); b=np.zeros((n,y.shape[1])); delta=np.diff(y,axis=0)/h[:,None]
    for i in range(1,n-1):
        m[i,i-1]=h[i-1]; m[i,i]=2*(h[i-1]+h[i]); m[i,i+1]=h[i]; b[i]=6*(delta[i]-delta[i-1])
    if kind=='natural': m[0,0]=m[-1,-1]=1
    else:
        m[0,0]=2*h[0]; m[0,1]=h[0]; m[-1,-1]=2*h[-1]; m[-1,-2]=h[-1]
        # Match local source chord tangents; extrapolated C2 join not claimed.
    q=np.linalg.solve(m,b); i=np.clip(np.searchsorted(x,t,side='right')-1,0,n-2); hh=h[i,None]; u=(t-x[i])[:,None]/hh; v=1-u
    p=v*y[i]+u*y[i+1]+hh**2/6*((v**3-v)*q[i]+(u**3-u)*q[i+1]); d=delta[i]+hh/6*((1-3*v**2)*q[i]+(3*u**2-1)*q[i+1]); dd=v*q[i]+u*q[i+1]
    return p,d,dd

def quintic(x,t,y,kind):
    h=np.diff(x); d=np.gradient(y,x,axis=0); dd=np.zeros_like(d)
    if kind.startswith('quintic-average'): dd=np.gradient(d,x,axis=0)
    if ':' in kind: scale=float(kind.split(':')[1]);d*=scale;dd*=scale
    i=np.clip(np.searchsorted(x,t,side='right')-1,0,len(x)-2); hh=h[i,None]; u=(t-x[i])[:,None]/hh
    a=y[i]; b=d[i]*hh; c=dd[i]*hh**2/2; end=y[i+1]-a-b-c; slope=d[i+1]*hh-b-2*c; accel=dd[i+1]*hh**2-2*c
    D=10*end-4*slope+.5*accel; E=-15*end+7*slope-accel; F=6*end-3*slope+.5*accel
    p=a+b*u+c*u**2+D*u**3+E*u**4+F*u**5; dp=(b+2*c*u+3*D*u**2+4*E*u**3+5*F*u**4)/hh; d2=(2*c+6*D*u+12*E*u**2+20*F*u**3)/hh**2
    return p,dp,d2

def main(root,eastDir=None):
    a=np.load(root/'glandon-source-crown-profile-audit.npz'); q=np.load(root/'glandon-complaint-crown-173084.npz'); m=q['classification']==2; x=np.column_stack([q['x'][m],q['y'][m]]); z=q['z'][m]
    meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json')); assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256']
    rs=json.load(open(root/'glandon-complaint-crown-direct-samples.json'))['rows']; ids=np.array([np.argmin(abs(a['station']-r['station']))for r in rs])
    if eastDir:
        j=json.load(open(eastDir/'glandon-complaint-crown-439838-job.json')); file=eastDir/j['snapshot']; assert j['status']=='success' and not j['rateRestricted'] and hashlib.sha256(file.read_bytes()).hexdigest()==j['snapshotSha256']; east=np.load(file); m=east['classification']==2; x=np.r_[x,np.column_stack([east['x'][m],east['y'][m]])]; z=np.r_[z,east['z'][m]]; ids=np.r_[ids,np.flatnonzero((a['source_station']>6570)&(a['source_station']<6691))]
    ds=a['source_station'][ids]; c0=a['source_coords'][ids]; plane=[]
    for i in ids:
        n=a['source_normals'][i]; xy=x-a['source_coords'][i]; c=xy@n;l=xy@np.array([n[1],-n[0]]);k=(abs(c)<1.5)&(abs(l)<1.5); A=np.column_stack([np.ones(sum(k)),l[k],c[k]]); v=z[k]; p=np.linalg.lstsq(A,v,rcond=None)[0]; e=v-A@p; spread=np.percentile(e,90)-np.percentile(e,10); assert spread<=.1 and np.all(np.histogram(c[k],bins=np.linspace(-1.5,1.5,7))[0]>=4);plane.append([p[0]+a['datum_shift'][i],p[2],spread])
    plane=np.array(plane); s=np.unique(np.r_[np.linspace(ds[0],ds[-1],int(np.ceil((ds[-1]-ds[0])/.025))+1),ds]); origin=c0[0].copy(); cx,cy=np.round(c0[len(c0)//2]).astype(int); base=round(plane[0,0]); c0=c0-origin; raw=np.column_stack([np.interp(s,ds,c0[:,j]) for j in range(2)]); rawline=LineString(c0); sourceN=np.column_stack([np.interp(s,ds,a['source_normals'][ids,j])for j in range(2)]); results=[]
    for mode in ('natural','clamped','quintic-zero','quintic-average','quintic-average:0.9','quintic-average:0.8','quintic-average:0.7'):
        fn=quintic if mode.startswith('quintic') else cubic; p,d,dd=fn(ds,s,c0,mode); speed=np.linalg.norm(d,axis=1); n=np.column_stack([-d[:,1],d[:,0]])/speed[:,None]; n*=np.sign(np.sum(n*sourceN,axis=1))[:,None]; curvature=(d[:,0]*dd[:,1]-d[:,1]*dd[:,0])/speed**3
        rev,rd,rdd=fn(ds[-1]-ds[::-1],ds[-1]-s[::-1],c0[::-1],mode); result={'kind':mode,'centerDeviationSameStationM':float(np.max(np.linalg.norm(p-raw,axis=1))),'centerDeviationNearestM':float(np.max(rawline.distance(points(p)))),'curveLengthM':float(np.linalg.norm(np.diff(p,axis=0),axis=1).sum()),'minRadiusM':float(1/np.max(abs(curvature))),'maxAbsCurvatureSlope':float(np.max(abs(np.diff(curvature)/np.diff(s)))),'exactMeasuredKnotMaxErrorM':float(np.max(np.linalg.norm(p[np.searchsorted(s,ds)]-c0,axis=1))),'reversePointMaxErrorM':float(np.max(np.linalg.norm(rev[::-1]-p,axis=1))),'reverseDerivativeMaxError':float(np.max(np.linalg.norm(rd[::-1]+d,axis=1))),'minParameterSpeed':float(min(speed)),'maxParameterSpeed':float(max(speed))}
        # Match exact profile knots: source station and pavement crown Z unchanged.
        for width in (2.2,2.0,1.8):
            edges=[p+n*q for q in (-width/2,width/2)]; strip=Polygon(np.r_[edges[0],edges[1][::-1]])
            # Conservative nearest-axis bound accounts for 25mm sampling and local speed.
            edge_max=max(float(np.max(rawline.distance(points(e))))for e in edges); bound=edge_max+.025*float(max(speed))*(1+width/2*float(max(abs(curvature))))
            result[str(width)]={'maxEdgeDistanceToSourceChordM':edge_max,'conservativeBoundM':bound,'withinSurveyHalfWidth':bound<=1.5,'simpleStrip':strip.is_valid,'positiveWidthJacobian':bool(np.max(abs(curvature))*width/2<1)}
        if mode=='quintic-average:0.8' and not eastDir:
            # Measure mismatch to existing C1 source crown ground, not free-air deck.
            # A failing result requires a fresh common source ground/road mesh.
            mesh=np.load(root/'glandon-complaint-crown-survey-visual.npz')['ground']; g=mesh[:,:,1].astype(float)+base
            wz=np.array([-1.1,-.55,0,.55,1.1]); sw=(p[:,None,:]+n[:,None,:]*wz[None,:,None]+origin).reshape(-1,2)
            # Source C1 ground coordinates are absolute grid centers; y north increasing.
            uv=sw-np.array([cx-199.5,cy-199.5]); ix=np.floor(uv[:,0]).astype(int); iy=np.floor(uv[:,1]).astype(int); f=uv[:,0]-ix; v=uv[:,1]-iy
            A=g[iy,ix];B=g[iy+1,ix];C=g[iy,ix+1];D=g[iy+1,ix+1]; ground=np.where(f+v<=1,A+(C-A)*f+(B-A)*v,D+(B-D)*(1-f)+(C-D)*(1-v)).reshape(-1,len(wz))
            # Reuse exact direct crown height knots and the prior C1 height interpolation.
            z=plane[:,0]; h=np.diff(ds); deriv=np.gradient(z,ds); i=np.clip(np.searchsorted(ds,s)-1,0,len(ds)-2); t=(s-ds[i])/h[i]
            height=(2*t**3-3*t**2+1)*z[i]+(t**3-2*t**2+t)*h[i]*deriv[i]+(-2*t**3+3*t**2)*z[i+1]+(t**3-t**2)*h[i]*deriv[i+1]
            expected=height[:,None]+np.interp(s,ds,plane[:,1])[:,None]*wz; inside=(s>ds[0]+3)&(s<ds[-1]-3); error=(ground-expected)[inside]
            result['reuseC1GroundContact']={'p95M':float(np.percentile(abs(error),95)),'maxM':float(np.max(abs(error))),'minSignedM':float(np.min(error)),'maxSignedM':float(np.max(error)),'freshCommonMeshRequired':bool(np.max(abs(error))>.01)}
            # Rebuild a non-riding crown ground strip with the same official 1m
            # DTM and source-based affine crossfall; only local terrain grid points
            # are blended, no new deck or pillars, no persisted geometry.
            srcdir=root.parent/'vride-glandon-croix-source-20261225/glandon-full-dtm'; man=json.load(open(srcdir/'manifest.json')); assert hashlib.sha256((srcdir/'manifest.json').read_bytes()).hexdigest()==meta['sourceManifestSHA256']; tiles={}
            for j in man['jobs']:
                file=srcdir/j['file']; tx,ty,_,_=j['bbox']; tiles[tx,ty]=(file,j['sha256'])
            gx=np.arange(cx-200,cx+201,dtype=float)+.5; gy=np.arange(cy-200,cy+201,dtype=float)+.5; e,north=np.meshgrid(gx,gy); hraw=np.empty(e.shape)
            for tx,ty in set(zip((e.ravel()//1000).astype(int)*1000,(north.ravel()//1000).astype(int)*1000)):
                fpath,sha=tiles[tx,ty]; assert hashlib.sha256(fpath.read_bytes()).hexdigest()==sha; tile=np.memmap(fpath,mode='r',dtype='<f4',shape=(1000,1000)); mask=((e//1000)==tx//1000)&((north//1000)==ty//1000); hraw[mask]=tile[np.minimum(999,(ty+1000-north[mask]).astype(int)),np.minimum(999,(e[mask]-tx).astype(int))]
            hraw+=np.mean(a['datum_shift'][ids]); assert np.isfinite(hraw).all(); xy=p+origin
            # Use 0.025m sampled curve tree; strip envelope narrower than source QA.
            segxy=np.stack((xy[:-1],xy[1:]),axis=1); tree=STRtree(linestrings(segxy)); mask=(e>=xy[:,0].min()-5)&(e<=xy[:,0].max()+5)&(north>=xy[:,1].min()-5)&(north<=xy[:,1].max()+5); P=np.column_stack([e[mask],north[mask]]); sid=tree.nearest(points(P)); start=xy[sid]; delta=xy[sid+1]-start; frac=np.clip(np.sum((P-start)*delta,axis=1)/np.sum(delta**2,axis=1),0,1); closest=start+frac[:,None]*delta; ss=s[sid]+frac*(s[sid+1]-s[sid]); NN=n[sid]*(1-frac[:,None])+n[sid+1]*frac[:,None]; cr=np.sum((P-closest)*NN,axis=1); dist=np.linalg.norm(P-closest,axis=1); roadz=np.interp(ss,s,height)+np.interp(ss,ds,plane[:,1])*cr
            fade=np.clip((3.0-dist)/1.2,0,1); fade=fade*fade*(3-2*fade); fade*=np.clip(np.minimum(ss-s[0],s[-1]-ss)/2,0,1); adj=(roadz-hraw[mask])*fade; hraw[mask]+=adj
            A=hraw[iy,ix];B=hraw[iy+1,ix];C=hraw[iy,ix+1];D=hraw[iy+1,ix+1]; ground=np.where(f+v<=1,A+(C-A)*f+(B-A)*v,D+(B-D)*(1-f)+(C-D)*(1-v)).reshape(-1,len(wz)); error=(ground-expected)[inside]
            result['freshCommonGroundContact']={'p95M':float(np.percentile(abs(error),95)),'maxM':float(np.max(abs(error))),'adjustmentP95M':float(np.percentile(abs(adj[fade>0]),95)),'adjustmentMaxM':float(np.max(abs(adj))),'groundNodes':int(hraw.size),'noDeck':True,'nonRidingOnly':True}
        results.append(result)
    print(json.dumps({'status':'HOLD; source geometry strip screen only, no full-width or grade release','sourceStationRange':ds[[0,-1]].tolist(),'canonicalStationSpanM':float(ds[-1]-ds[0]),'sourceRiseM':float(plane[-1,0]-plane[0,0]),'oldSimGradePct':float((a['sim_y'][ids[-1]]-a['sim_y'][ids[0]])/(a['station'][ids[-1]]-a['station'][ids[0]])*100),'sourceGradePct':float((plane[-1,0]-plane[0,0])/(ds[-1]-ds[0])*100),'sourcePlaneResidualP80MaxM':float(plane[:,2].max()),'sourceCloudSHA256':meta['sourceCloudSHA256'],'eastSourceCloudSHA256':j['snapshotSha256'] if eastDir else None,'results':results},indent=2))
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('source',type=pathlib.Path);parser.add_argument('--east',type=pathlib.Path);args=parser.parse_args();main(args.source,args.east)







