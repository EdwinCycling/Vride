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

def hermite(x,t,y,kind):
    h=np.diff(x); d=np.gradient(y,x,axis=0)*float(kind.split(':')[1]); i=np.clip(np.searchsorted(x,t,side='right')-1,0,len(x)-2); hh=h[i,None];u=(t-x[i])[:,None]/hh;a=y[i];b=d[i]*hh; end=y[i+1]-a-b; slope=d[i+1]*hh-b; C=3*end-slope;D=-2*end+slope
    return a+b*u+C*u**2+D*u**3,(b+2*C*u+3*D*u**2)/hh,(2*C+6*D*u)/hh**2

def fillet(x,t,y,kind):
    p=np.column_stack([np.interp(t,x,y[:,j])for j in range(2)]); i=np.clip(np.searchsorted(x,t,side='right')-1,0,len(x)-2); d=np.diff(y,axis=0)[i]/np.diff(x)[i,None]; dd=np.zeros_like(d)
    for k in range(1,len(x)-1):
        a=y[k]-y[k-1];b=y[k+1]-y[k]; l0=np.linalg.norm(a);l1=np.linalg.norm(b);a/=l0;b/=l1; theta=np.arctan2(np.linalg.det(np.stack([a,b])),a@b); sign=np.sign(theta); angle=abs(theta)
        if angle<1e-8:continue
        r=4.55; trim=r*np.tan(angle/2); assert trim<=.45*min(l0,l1),'source trim too short'; s0=x[k]-trim*(x[k]-x[k-1])/l0;s1=x[k]+trim*(x[k+1]-x[k])/l1; entry=y[k]-a*trim; normal=np.array([-a[1],a[0]]); center=entry+sign*normal*r; select=(t>=s0)&(t<=s1); u=(t[select]-s0)/(s1-s0); alpha=sign*angle*u;rad=-sign*normal*r
        co=np.cos(alpha);si=np.sin(alpha); rot=np.column_stack([co*rad[0]-si*rad[1],si*rad[0]+co*rad[1]]);p[select]=center+rot;d[select]=sign*angle/(s1-s0)*np.column_stack([-rot[:,1],rot[:,0]]);dd[select]=-(angle/(s1-s0))**2*rot
    return p,d,dd

def ease(x,t,y,kind):
    p=np.column_stack([np.interp(t,x,y[:,j])for j in range(2)]);i=np.clip(np.searchsorted(x,t,side='right')-1,0,len(x)-2);d=np.diff(y,axis=0)[i]/np.diff(x)[i,None];dd=np.zeros_like(d);ramp=.2; steps=4096
    def heading(u):
        u=np.asarray(u);v=np.minimum(u,1-u); w=v/ramp; f=np.where(v<ramp,ramp*w**3*(1-.5*w)/(1-ramp),(v-ramp/2)/(1-ramp));return np.where(u>.5,1-f,f)
    def heading_rate(u):
        v=np.minimum(u,1-u); w=v/ramp;return np.where(v<ramp,(3*w*w-2*w*w*w)/(1-ramp),1/(1-ramp))
    for k in range(1,len(x)-1):
        a=y[k]-y[k-1];b=y[k+1]-y[k];l0=np.linalg.norm(a);l1=np.linalg.norm(b);a/=l0;b/=l1;theta=np.arctan2(np.linalg.det(np.stack([a,b])),a@b);sign=np.sign(theta);angle=abs(theta)
        if angle<1e-8:continue
        bis=np.arctan2(a[1],a[0])+theta/2; axis=np.array([np.cos(bis),np.sin(bis)]); perp=np.array([-axis[1],axis[0]]); u_mid=(np.arange(steps)+.5)/steps; phi=angle*(heading(u_mid)-.5); table=np.r_[np.zeros((1,2)),np.cumsum(np.column_stack([np.cos(phi),np.sin(phi)])/steps,axis=0)]; integral=table[-1,0];err=angle/(1-ramp)*(1/(4*steps)+1/(2*steps*steps)); trim=4.55*angle*(integral+err)/(2*np.cos(angle/2)*(1-ramp));assert trim<=.45*min(l0,l1),'source trim too short';L=2*trim*np.cos(angle/2)/integral; midpoint=y[k]-a*trim+L*(table[steps//2,0]*axis+sign*table[steps//2,1]*perp); shift=np.linalg.norm(midpoint-y[k]); growth=min(.45*min(l0,l1)/trim,.30/max(shift,1e-12)) if kind.endswith('adaptive') else 1; trim*=growth;L*=growth;s0=x[k]-trim*(x[k]-x[k-1])/l0;s1=x[k]+trim*(x[k+1]-x[k])/l1;entry=y[k]-a*trim; select=(t>=s0)&(t<=s1);u=(t[select]-s0)/(s1-s0);pos=np.column_stack([np.interp(u,np.linspace(0,1,steps+1),table[:,j]) for j in range(2)]); p[select]=entry+L*(pos[:,:1]*axis+sign*pos[:,1:]*perp); H=bis+sign*angle*(heading(u)-.5);d[select]=L/(s1-s0)*np.column_stack([np.cos(H),np.sin(H)]);dd[select]=L/(s1-s0)**2*sign*angle*heading_rate(u)[:,None]*np.column_stack([-np.sin(H),np.cos(H)])
    return p,d,dd

def main(root,eastDir=None):
    a=np.load(root/'glandon-source-crown-profile-audit.npz'); q=np.load(root/'glandon-complaint-crown-173084.npz'); m=q['classification']==2; x=np.column_stack([q['x'][m],q['y'][m]]); z=q['z'][m]
    meta=json.load(open(root/'glandon-complaint-crown-survey-visual.json')); assert hashlib.sha256((root/'glandon-complaint-crown-173084.npz').read_bytes()).hexdigest()==meta['sourceCloudSHA256']
    rs=json.load(open(root/'glandon-complaint-crown-direct-samples.json'))['rows']; ids=np.array([np.argmin(abs(a['station']-r['station']))for r in rs])
    if eastDir:
        j=json.load(open(eastDir/'glandon-complaint-crown-439838-job.json')); file=eastDir/j['snapshot']; assert j['status']=='success' and not j['rateRestricted'] and hashlib.sha256(file.read_bytes()).hexdigest()==j['snapshotSha256']; east=np.load(file); m=east['classification']==2; x=np.r_[x,np.column_stack([east['x'][m],east['y'][m]])]; z=np.r_[z,east['z'][m]]; ids=np.r_[ids,np.flatnonzero((a['source_station']>6570)&(a['source_station']<6691))]
    ds=a['source_station'][ids]; c0=a['source_coords'][ids]; plane=[]
    for i in ids:
        n=a['source_normals'][i]; xy=x-a['source_coords'][i]; c=xy@n;l=xy@np.array([n[1],-n[0]]);k=(abs(c)<1.5)&(abs(l)<1.5); A=np.column_stack([np.ones(sum(k)),l[k],c[k]]); v=z[k]; p=np.linalg.lstsq(A,v,rcond=None)[0]; e=v-A@p; spread=np.percentile(e,90)-np.percentile(e,10); assert spread<=.1 and np.all(np.histogram(c[k],bins=np.linspace(-1.5,1.5,7))[0]>=4);plane.append([p[0]+a['datum_shift'][i],p[2],spread,p[1]])
    plane=np.array(plane); s=np.unique(np.r_[np.linspace(ds[0],ds[-1],int(np.ceil((ds[-1]-ds[0])/.025))+1),ds]); origin=c0[0].copy(); cx,cy=np.round(c0[len(c0)//2]).astype(int); base=round(plane[0,0]); c0=c0-origin; raw=np.column_stack([np.interp(s,ds,c0[:,j]) for j in range(2)]); rawline=LineString(c0); sourceN=np.column_stack([np.interp(s,ds,a['source_normals'][ids,j])for j in range(2)]); results=[]
    for mode in ('natural','clamped','quintic-zero','quintic-average','quintic-average:0.9','quintic-average:0.8','quintic-average:0.7','hermite:1.0','hermite:0.9','hermite:0.8','hermite:0.7','hermite:0.6','fillet:4.55','ease:4.55','ease:4.55-adaptive'):
        fn=ease if mode.startswith('ease') else fillet if mode.startswith('fillet') else hermite if mode.startswith('hermite') else quintic if mode.startswith('quintic') else cubic; p,d,dd=fn(ds,s,c0,mode); speed=np.linalg.norm(d,axis=1); n=np.column_stack([-d[:,1],d[:,0]])/speed[:,None]; n*=np.sign(np.sum(n*sourceN,axis=1))[:,None]; curvature=(d[:,0]*dd[:,1]-d[:,1]*dd[:,0])/speed**3
        rev,rd,rdd=fn(ds[-1]-ds[::-1],ds[-1]-s[::-1],c0[::-1],mode); result={'kind':mode,'centerDeviationSameStationM':float(np.max(np.linalg.norm(p-raw,axis=1))),'centerDeviationNearestM':float(np.max(rawline.distance(points(p)))),'curveLengthM':float(np.linalg.norm(np.diff(p,axis=0),axis=1).sum()),'minRadiusM':float(1/np.max(abs(curvature))),'maxAbsCurvatureSlope':float(np.max(abs(np.diff(curvature)/np.diff(s)))),'exactMeasuredKnotMaxErrorM':float(np.max(np.linalg.norm(p[np.searchsorted(s,ds)]-c0,axis=1))),'reversePointMaxErrorM':float(np.max(np.linalg.norm(rev[::-1]-p,axis=1))),'reverseDerivativeMaxError':float(np.max(np.linalg.norm(rd[::-1]+d,axis=1))),'minParameterSpeed':float(min(speed)),'maxParameterSpeed':float(max(speed))}
        # Match exact profile knots: source station and pavement crown Z unchanged.
        for width in (2.2,2.0,1.8):
            edges=[p+n*q for q in (-width/2,width/2)]; strip=Polygon(np.r_[edges[0],edges[1][::-1]])
            # Conservative nearest-axis bound accounts for 25mm sampling and local speed.
            edge_max=max(float(np.max(rawline.distance(points(e))))for e in edges); bound=edge_max+.025*float(max(speed))*(1+width/2*float(max(abs(curvature))))
            result[str(width)]={'maxEdgeDistanceToSourceChordM':edge_max,'conservativeBoundM':bound,'withinSurveyHalfWidth':bound<=1.5,'simpleStrip':strip.is_valid,'positiveWidthJacobian':bool(np.max(abs(curvature))*width/2<1)}
        if mode=='ease:4.55-adaptive' and eastDir:
            # Arc-length reparameterization: original station knots retain their
            # positions on the offset visual curve; no timing/grade metadata edits.
            arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; knotArc=arc[np.searchsorted(s,ds)]; mapped,velocity,_=hermite(ds,s,knotArc[:,None],'hermite:1.0'); mapped=mapped[:,0]; velocity=velocity[:,0]; assert np.min(np.diff(mapped))>0
            # Invert numerical arc-length to original curve parameter; expected
            # visual velocity per canonical station is now monotonic C1.
            visualS=np.interp(mapped,arc,s); remapped,rd,dd2=fn(ds,visualS,c0,mode); mappedRev,velRev,_=hermite(ds[-1]-ds[::-1],ds[-1]-s[::-1],(knotArc[-1]-knotArc[::-1])[:,None],'hermite:1.0'); result['arcLengthMapping']={'minVisualMPerCanonicalM':float(min(velocity)),'maxVisualMPerCanonicalM':float(max(velocity)),'maxKnotArcErrorM':float(max(abs(mapped[np.searchsorted(s,ds)]-knotArc))),'reverseMappedArcMaxErrorM':float(max(abs(mappedRev[::-1,0]+mapped-knotArc[-1]))),'maxRemappedCenterSameStationDepartureM':float(np.max(np.linalg.norm(remapped-raw,axis=1)))}
            # Surface height is from exact direct source cross-section planes,
            # not the old virtual profile. Evaluate transferred surface at
            # actual offset XY (longitudinal + crossfall), not arbitrary slab.
            N=sourceN/np.linalg.norm(sourceN,axis=1)[:,None]; T=np.column_stack([N[:,1],-N[:,0]]); dy=np.gradient(plane[:,0],ds); j0=np.clip(np.searchsorted(ds,s)-1,0,len(ds)-2); hh=np.diff(ds)[j0];u=(s-ds[j0])/hh; z=plane[:,0];h=(2*u**3-3*u**2+1)*z[j0]+(u**3-2*u**2+u)*hh*dy[j0]+(-2*u**3+3*u**2)*z[j0+1]+(u**3-u**2)*hh*dy[j0+1]; cf=np.interp(s,ds,plane[:,1]);lf=np.interp(s,ds,plane[:,3]);n0=np.column_stack([-rd[:,1],rd[:,0]])/np.linalg.norm(rd,axis=1)[:,None];n0*=np.sign(np.sum(n0*N,axis=1))[:,None]
            def surface_at(points_,station):
                raw_=np.column_stack([np.interp(station,s,raw[:,j]) for j in range(2)]); N_=np.column_stack([np.interp(station,s,N[:,j])for j in range(2)]);N_/=np.linalg.norm(N_,axis=1)[:,None]; T_=np.column_stack([N_[:,1],-N_[:,0]]);delta=points_-raw_;return np.interp(station,s,h)+np.interp(station,s,cf)*np.sum(delta*N_,axis=1)+np.interp(station,s,lf)*np.sum(delta*T_,axis=1)
            # Source DTM exact official grid, digest checked.
            srcdir=root.parent/'vride-glandon-croix-source-20261225/glandon-full-dtm';man=json.load(open(srcdir/'manifest.json'));assert hashlib.sha256((srcdir/'manifest.json').read_bytes()).hexdigest()==meta['sourceManifestSHA256'];tiles={}
            for j in man['jobs']:
                file=srcdir/j['file'];tx,ty,_,_=j['bbox'];tiles[tx,ty]=(file,j['sha256'])
            gx=np.arange(cx-200,cx+201,dtype=float)+.5;gy=np.arange(cy-200,cy+201,dtype=float)+.5;e,nn=np.meshgrid(gx,gy);g=np.empty(e.shape)
            for tx,ty in set(zip((e.ravel()//1000).astype(int)*1000,(nn.ravel()//1000).astype(int)*1000)):
                fpath,sha=tiles[tx,ty];assert hashlib.sha256(fpath.read_bytes()).hexdigest()==sha;tile=np.memmap(fpath,mode='r',dtype='<f4',shape=(1000,1000));mask=((e//1000)==tx//1000)&((nn//1000)==ty//1000);g[mask]=tile[np.minimum(999,(ty+1000-nn[mask]).astype(int)),np.minimum(999,(e[mask]-tx).astype(int))]
            g+=np.mean(a['datum_shift'][ids]);assert np.isfinite(g).all(); xy=remapped+origin; seg=np.stack((xy[:-1],xy[1:]),axis=1);tree=STRtree(linestrings(seg));mask=(e>=xy[:,0].min()-5)&(e<=xy[:,0].max()+5)&(nn>=xy[:,1].min()-5)&(nn<=xy[:,1].max()+5);P=np.column_stack([e[mask],nn[mask]]);sid=tree.nearest(points(P));start=xy[sid];delta=xy[sid+1]-start;f=np.clip(np.sum((P-start)*delta,axis=1)/np.sum(delta**2,axis=1),0,1);closest=start+f[:,None]*delta;ss=s[sid]+f*(s[sid+1]-s[sid]);distance=np.linalg.norm(P-closest,axis=1);Z=surface_at(P-origin,ss);fade=np.clip((3.0-distance)/1.2,0,1);fade=fade*fade*(3-2*fade)*np.clip(np.minimum(ss-s[0],s[-1]-ss)/2,0,1);adjust=(Z-g[mask])*fade;g[mask]+=adjust
            w=np.array([-1.1,-.55,0,.55,1.1]);Q=(remapped[:,None,:]+n0[:,None,:]*w[None,:,None]).reshape(-1,2);station=np.repeat(s,len(w));expected=surface_at(Q,station).reshape(-1,len(w));uv=Q+origin-np.array([gx[0],gy[0]]);ix=np.floor(uv[:,0]).astype(int);iy=np.floor(uv[:,1]).astype(int);f=uv[:,0]-ix;v=uv[:,1]-iy;A=g[iy,ix];B=g[iy+1,ix];C=g[iy,ix+1];D=g[iy+1,ix+1];ground=np.where(f+v<=1,A+(C-A)*f+(B-A)*v,D+(B-D)*(1-f)+(C-D)*(1-v)).reshape(-1,len(w));inside=(s>ds[0]+3)&(s<ds[-1]-3);error=(ground-expected)[inside];carrier=expected[:,2]-h
            result['sourcePlaneTransferredGround']={'centerVisualZShiftMaxM':float(max(abs(carrier))),'canonicalSourceHeightUnchanged':True,'p95ContactM':float(np.percentile(abs(error),95)),'maxContactM':float(np.max(abs(error))),'maxContactStationM':float(s[inside][np.unravel_index(np.argmax(abs(error)),error.shape)[0]]),'maxContactLateralM':float(w[np.unravel_index(np.argmax(abs(error)),error.shape)[1]]),'adjustmentP95M':float(np.percentile(abs(adjust[fade>0]),95)),'adjustmentMaxM':float(max(abs(adjust))),'noDeck':True,'nonRidingOnly':True}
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
    print(json.dumps({'status':'HOLD; source geometry strip screen only, no full-width or grade release','sourceStationRange':ds[[0,-1]].tolist(),'canonicalStationSpanM':float(ds[-1]-ds[0]),'sourceRiseM':float(plane[-1,0]-plane[0,0]),'oldSimGradePct':float((a['sim_y'][ids[-1]]-a['sim_y'][ids[0]])/(a['station'][ids[-1]]-a['station'][ids[0]])*100),'sourceGradePct':float((plane[-1,0]-plane[0,0])/(ds[-1]-ds[0])*100),'sourcePlaneResidualP80MaxM':float(plane[:,2].max()),'sourceCloudSHA256':meta['sourceCloudSHA256'],'eastSourceCloudSHA256':json.load(open(eastDir/'glandon-complaint-crown-439838-job.json'))['snapshotSha256'] if eastDir else None,'results':results},indent=2))
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('source',type=pathlib.Path);parser.add_argument('--east',type=pathlib.Path);args=parser.parse_args();main(args.source,args.east)















