import pathlib,sys,json,numpy as np,hashlib,math
from shapely.geometry import Point,Polygon,LineString
from shapely.ops import unary_union
from pyproj import CRS,network
from pyproj.transformer import TransformerGroup,AreaOfInterest
from audit_coast_connected_candidate_screen_HOLD import F,REV,reverse_nearest,polygons,sample,section,raw,dtm
R=pathlib.Path('.').resolve()
network.set_network_enabled(True);g=TransformerGroup(CRS.from_user_input('EPSG:28992+5709'),CRS.from_user_input('EPSG:4326+3855'),always_xy=True,area_of_interest=AreaOfInterest(3.9,51.9,4.6,52.4),allow_ballpark=False);assert g.best_available and g.transformers;datum=g.transformers[0]
region=json.load(open(R/'coast.json'));origin=[region['centerX'],-region['centerZ']]
def bspline(points,queries,step=.5,sigma=2.2):
 # Smoothed uniform cubic B-spline control coefficients, analytic C2 (except natural C2
 # source boundary taper). The polyline source is immutable, never shortcut beyond BGT.
 P=np.asarray(points); widths=int(math.ceil(sigma*4/step));k=np.arange(-widths,widths+1);w=np.exp(-.5*(k*step/sigma)**2);w/=w.sum()
 C=np.stack([np.convolve(np.pad(P[:,i],widths,mode='edge'),w,mode='valid')for i in range(P.shape[1])],axis=1)
 Q=np.asarray(queries)/step; i=np.floor(Q).astype(int);t=Q-i
 W=np.column_stack([(1-t)**3/6,(3*t**3-6*t*t+4)/6,(-3*t**3+3*t*t+3*t+1)/6,t**3/6])
 I=np.clip(i[:,None]+np.arange(-1,3),0,len(C)-1)
 return np.einsum('ij,ijk->ik',W,C[I])
def smoothstep(t):
 q=np.clip(t,0,1);return q*q*q*(10+q*(-15+6*q))
def endpoint_fix(raw,base,stations,lo,hi,taper=15):
 # Exact endpoint positions while maintaining continuous derivatives up to second order.
 l=raw[0]-base[0];r=raw[-1]-base[-1]
 return base+(1-smoothstep((stations-lo)/taper))[:,None]*l+(1-smoothstep((hi-stations)/taper))[:,None]*r
def curve(S,Araw,sigma):
 # Evaluate same analytic spline at 0.5m geometry and .125m dense checks.
 P=np.column_stack([np.interp(np.arange(S[0]-15,S[-1]+15.25,.5),F[:,0],F[:,i])for i in [1,2]])
 def raw_at(s):return np.column_stack([np.interp(s,F[:,0],F[:,i])for i in [1,2]])
 def fun(s):
  s=np.asarray(s);ends=bspline(P,np.array([S[0],S[-1]])-S[0]+15,sigma=sigma)
  val=bspline(P,s-S[0]+15,sigma=sigma)
  return val+(1-smoothstep((s-S[0])/15))[:,None]*(Araw[0]-ends[0])+(1-smoothstep((S[-1]-s)/15))[:,None]*(Araw[-1]-ends[-1])
 return fun
def percentile(v):return np.percentile(v,[0,50,95,100]).tolist()
def heading(A):
 d=np.diff(A,axis=0);h=np.unwrap(np.arctan2(d[:,1],d[:,0]));return np.abs(np.degrees(np.diff(h)))
def validate(lo,hi,sigma=2.2):
 S=np.arange(lo,hi+.25,.5);Araw=np.column_stack([np.interp(S,F[:,0],F[:,i])for i in [1,2]])
 fn=curve(S,Araw,sigma);A=fn(S);shift=np.linalg.norm(A-Araw,axis=1);denseS=np.arange(lo,hi+.0625,.125);dense=fn(denseS)
 D=fn(S+.01)-fn(S-.01);D/=np.linalg.norm(D,axis=1)[:,None];T=np.column_stack([D[:,1],-D[:,0]])
 items,tree,G,K=polygons(A);rawCross=[];held=[]
 for i,p,t in zip(range(len(A)),A,T):
  sec=section(p,t,G)
  if sec is None:held.append([float(S[i]),'source-footprint']);continue
  l,r=sec
  # The entire physical dedicated path polygon is checked; no smoothed extrapolation into intersections.
  if not(.45<=l<=4 and .45<=r<=4 and 2.4<=l+r<=6):held.append([float(S[i]),'physical-width']);continue
  rawCross.append((i,p,t,l,r))
 if held:return {'requested':[lo,hi],'phase':'source-cross','heldRows':held,'maxShiftM':float(shift.max()),'maxHeadingDeg':float(heading(A).max())},None
 unionWidths=np.array([[l,r]for _,_,_,l,r in rawCross]); widths=unionWidths.copy()
 # Actual source junction apron around F3510 includes a boundary step, so route
 # lane envelope remains continuous WITHIN the complete measured BGT pavement.
 # Separate true apron mesh is required, not fake terrain or assigned width.
 for j in np.flatnonzero((S>=3505)&(S<=3515)):
  for k in range(max(0,j-4),min(len(A),j+5)):
   widths[j]=np.minimum(widths[j],unionWidths[k]+abs(j-k)*.09)
 throughLaneExcludedWidth=unionWidths-widths
 if np.max(throughLaneExcludedWidth)>.6:return {'requested':[lo,hi],'phase':'HOLD_JUNCTION_WIDTH'},None
 inset=np.full(len(A),.01);panels=[];bad=[]
 for it in range(20):
  panels=[];bad=[]
  for j in range(len(A)-1):
   p=A[j];q=A[j+1];t=T[j];v=T[j+1];l,r=widths[j]-inset[j];l1,r1=widths[j+1]-inset[j+1]
   panel=Polygon([p-l*t,p+r*t,q+r1*v,q-l1*v])
   if not panel.is_valid:held.append([float(S[j]),'invalid-panel']);continue
   panels.append(panel)
   if panel.difference(G).area>1e-8:bad.extend([j,j+1])
  if held or not bad:break
  prev=inset.copy()
  for j in set(bad):
   for k in range(max(0,j-4),min(len(A),j+5)):
    inset[k]=max(inset[k],prev[j]+.015*(1-abs(k-j)/5)-.007*abs(k-j))
  if inset.max()>.15:held.extend([[float(S[j]),'outside-width-limit']for j in sorted(set(bad))]);break
 if held or bad:return {'requested':[lo,hi],'phase':'footprint-panels','heldRows':held or [[float(S[j]),'footprint-overshoot']for j in sorted(set(bad))],'maxShiftM':float(shift.max()),'maxHeadingDeg':float(heading(A).max())},None
 # Actual 0.25m berm beyond source pavement boundary, never copied/invented elevation.
 xy=np.stack([A-T*(widths[:,0]+.25)[:,None],A-T*(widths[:,0]-inset)[:,None],A,A+T*(widths[:,1]-inset)[:,None],A+T*(widths[:,1]+.25)[:,None]],axis=1)
 Z=sample(xy.reshape(-1,2)).reshape(-1,5)
 # Smooth only crown and same measured cross-section to keep route profile consistent;
 # C2 B-spline with bounded displacement and exact source endpoint height.
 nonfinite=np.flatnonzero(~np.isfinite(Z).all(axis=1));badSlope=np.flatnonzero(np.ptp(Z,axis=1)>1.3)
 if len(nonfinite)or len(badSlope):
  return {'requested':[lo,hi],'phase':'measured-cross-ground','heldRows':[[float(S[j]),'source-AHN6-NoData']for j in nonfinite]+[[float(S[j]),'source-cross-slope']for j in badSlope],'maxShiftM':float(shift.max()),'maxHeadingDeg':float(heading(A).max())},None
 zRaw=Z[:,2]; zBase=bspline(zRaw[:,None],S-S[0],sigma=.75); zSmooth=endpoint_fix(zRaw[:,None],zBase,S,lo,hi,taper=8).ravel();dz=zSmooth-zRaw
 if np.max(abs(dz))>.055:return {'requested':[lo,hi],'phase':'C2-crown-source-envelope','heldRows':[[float(S[i]),'vertical-source-envelope']for i in np.flatnonzero(abs(dz)>.055)],'maxCrownAdjustM':float(np.max(abs(dz)))},None
 Z+=dz[:,None]
 _,_,Y=datum.transform(xy[:,:,0].reshape(-1),xy[:,:,1].reshape(-1),Z.reshape(-1),errcheck=True);Y=Y.reshape(-1,5)
 W=np.stack([xy[:,:,0]-origin[0],Y,origin[1]-xy[:,:,1]],axis=2)
 # All ground probes: same actual engine diagonal for four bands (both pavement and shoulders).
 Q=[];V=[];tags=[]
 for i in range(len(A)-1):
  for c in range(4):
   for tri in [[(i,c),(i,c+1),(i+1,c)],[(i,c+1),(i+1,c+1),(i+1,c)]]:
    p=np.asarray([xy[j,k]for j,k in tri]);z=np.asarray([Y[j,k]for j,k in tri])
    # Additional interior quarter positions on exact rendered triangle, not only row center.
    bary=np.array([[1/3]*3,[.5,.5,0],[.5,0,.5],[0,.5,.5],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]])
    Q.extend(bary@p);V.extend(bary@z);tags.extend([[i,c]]*len(bary))
 Q=np.array(Q);V=np.array(V);tags=np.array(tags);ground=sample(Q);_,_,actual=datum.transform(Q[:,0],Q[:,1],ground,errcheck=False);delta=np.abs(V-actual)
 pavement=(tags[:,1]==1)|(tags[:,1]==2);shoulder=~pavement
 badSource=np.flatnonzero(~np.isfinite(delta));badP=np.flatnonzero(pavement&(delta>.13));badS=np.flatnonzero(shoulder&(delta>.20))
 if len(badSource)or len(badP)or len(badS):
  report={'requested':[lo,hi],'phase':'triangle-source-contact','heldRows':[[float(S[i]),'NoData-input']for i in np.unique(tags[badSource,0])]+[[float(S[i]),'pavement-contact']for i in np.unique(tags[badP,0])]+[[float(S[i]),'shoulder-contact']for i in np.unique(tags[badS,0])], 'nonFiniteProbes':len(badSource),'maxPavementM':float(np.nanmax(delta[pavement])),'maxShoulderM':float(np.nanmax(delta[shoulder]))}
  return report,None
 near,ri=reverse_nearest(A); routeArc=float(np.linalg.norm(np.diff(A,axis=0),axis=1).sum())
 # Require source-safe reference corridor and same physical reverse topology.
 sourceAxis=LineString(Araw);corrected=LineString(dense);outside=corrected.difference(G).length
 closed=unary_union([geom for key,geom in items if key[1]=='fietspad'and key[2]=='gesloten verharding'])
 closedOutside=sum(x.difference(closed).area for x in panels)
 overlaps=sum(p.area for p in panels)-unary_union(panels).area
 rpt={'requested':[lo,hi],'phase':'PASS_CPU_SOURCE_GEOMETRY','rows':len(S),'actualLengthM':routeArc,'oldArcM':float(np.linalg.norm(np.diff(Araw,axis=0),axis=1).sum()),'horizontalShiftM':percentile(shift),'oldMaxHeadingStepDeg':float(heading(Araw).max()),'newMaxHeadingStepDeg':float(heading(A).max()),'denseMaxHeadingStepDeg':float(heading(dense).max()),'axisSimple':corrected.is_simple,'sourceOutsideLineM':float(outside),'fractionOverlappingPanelsM2':float(overlaps),'pavementOutsideM2':float(sum(p.difference(G).area for p in panels)),'outsideExactClosedPavingM2':float(closedOutside),'maxWidthInsetM':float(inset.max()),'widthM':percentile(widths.sum(axis=1)), 'sourceUnionWidthM':percentile(unionWidths.sum(axis=1)), 'maxSourceJunctionApronWidthM':float(throughLaneExcludedWidth.max()), 'junctionApronRequired':bool(throughLaneExcludedWidth.max()>.001), 'sourceDatum':datum.description,'maxCrownVerticalAdjustM':float(np.max(abs(dz))), 'pavementContactM':percentile(delta[pavement]),'shoulderContactM':percentile(delta[shoulder]),'fullTriangleProbeCount':len(delta),'reverseNearestM':percentile(near),'reverseStationRange':[float(ri[0]*.25),float(ri[-1]*.25)],'reverseStationMonotonic':bool(np.max(np.diff(ri))<=0),'tiles':[list(map(int,k))for k in sorted(K)],'sourcePavementOwnerTypes':sorted({'/'.join(str(t)for t in it[0][1:]) for it in items if it[1].intersects(corrected)})}
 if not corrected.is_simple or outside>1e-8 or closedOutside>1e-7 or overlaps>.001 or np.max(np.diff(ri))>0 or near.max()>.75 or shift.max()>.75 or heading(A).max()>3.0:return {**rpt,'phase':'HOLD_AXIS_CONSTRAINT'},None
 key=f'north-connected-{int(lo)}-{int(hi)}-c2'
 packet={'schema':'vride.coastal-source-ribbon-review.v1','status':'HOLD_NO_RUNTIME','sourceDatum':'NAP to EGM2008','originRD':origin,'heldFootprintGuard':{'scope':'measured source C2 local geometry only; no route activation, no gap interpolation; continuous exact source terrain and path footprint','throughLaneDefinition':'BGT continuous through-path envelope; source junction extra paved area separately mandatory'},'sourceJunctionUnionRows':[[float(s),float(ul),float(ur),float(l),float(r)]for s,(ul,ur),(l,r) in zip(S,unionWidths,widths)if max(ul-l,ur-r)>.001],'sections':[{'key':key+'-0','sourceStationStart':float(S[0]),'sourceStationEnd':float(S[-1]),'published':False,'trainerAllowed':False,'surface':'gesloten verharding','rows':[[float(s),round(float(l-i),6),round(float(r-i),6),round(float(l),6),round(float(r),6),*[round(float(x),6)for x in w.ravel()]] for s,(l,r),i,w in zip(S,widths,inset,W)]}]}
 return rpt,packet
if __name__=='__main__':
 lo,hi=float(sys.argv[1]),float(sys.argv[2]); sigma=float(sys.argv[3])if len(sys.argv)>3 else 2.2
 q,packet=validate(lo,hi,sigma);out=R/f'coast-connected-{lo:g}-{hi:g}-c2-report-HOLD.json';out.write_text(json.dumps(q,indent=2));print(json.dumps(q,indent=2),flush=True)
 if packet:(R/f'coast-source-ribbon-connected-{lo:g}-{hi:g}-c2-HOLD.json').write_text(json.dumps(packet,separators=(',',':')))


