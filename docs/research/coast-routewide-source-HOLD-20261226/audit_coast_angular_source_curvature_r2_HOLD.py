import json,pathlib,numpy as np,rasterio,math
from shapely.geometry import shape,Point,LineString,Polygon
from shapely.ops import transform,unary_union
from pyproj import Transformer
from PIL import Image,ImageDraw
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';raw=src/'coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform; rows=json.load(open(r/'northbound-coast-native-1m-mixed-path-pavement-rows-HOLD.json'));by={q['s']:q for q in rows};tile='75000_454000';polys=[];others=[]
for f in(q for p in raw.glob(f'{tile}-wegdeel-*.json')for q in json.load(open(p))['features']):
 pr=f['properties'];
 if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand'or pr.get('relatieve_hoogteligging')!=0:continue
 G=transform(rd,shape(f['geometry']))
 if pr.get('functie')=='fietspad'and pr.get('fysiek_voorkomen')in['open verharding','gesloten verharding']:polys.append(G)
 else:others.append(G)
G=unary_union(polys);other=unary_union(others)
def crosssection(p,u):
 n=np.array([u[1],-u[0]]);norm=np.linalg.norm(n);n/=norm; g=G.intersection(LineString([p-n*5,p+n*5]));segs=[g] if g.geom_type=='LineString'else [q for q in getattr(g,'geoms',[])if q.geom_type=='LineString']; hits=[q for q in segs if q.distance(Point(*p))<1e-5]
 if len(hits)!=1:return None
 a=np.array([hits[0].coords[0],hits[0].coords[-1]]); v=(a-p)@n;L=-v.min();R=v.max()
 if not(.65<=L<=3.5 and .65<=R<=3.5 and 2.4<=L+R<=4.8):return None
 return n,float(L),float(R)
def smooth(P,win):
 X=np.arange(len(P));out=[]
 for i in X:
  a=max(0,i-win);b=min(len(P),i+win+1);t=X[a:b]-i;w=np.exp(-.5*(t/(win*.55))**2);co=np.linalg.lstsq(np.c_[np.ones(len(t)),t,t*t]*w[:,None],P[a:b]*w[:,None],rcond=None)[0];out.append(co[0])
 return np.array(out)
def resample(P):
 D=np.gradient(P,axis=0);A=[]
 for i in range(len(P)-1):
  A.append(P[i]);A.append(.5*(P[i]+P[i+1])+.125*(D[i]-D[i+1]))
 A.append(P[-1]);return np.array(A)
def metric(P):
 d=np.diff(P,axis=0);ang=np.degrees(np.arccos(np.clip(np.einsum('ij,ij->i',d[1:],d[:-1])/(np.linalg.norm(d[1:],axis=1)*np.linalg.norm(d[:-1],axis=1)),-1,1)));return float(ang.max()),float(np.sum(np.linalg.norm(d,axis=1)))
# Direct raster height at triangle (native grid) instead of interpolating source route heights.
with rasterio.open(src/'coast-corridor-native-cache'/f'AHN6_2026_M_{tile}.TIF') as ds: rawH=ds.read(1,masked=True).filled(np.nan).astype(float);tr=ds.transform
def sample(P):
 P=np.atleast_2d(P);u=(P[:,0]-tr.c)/tr.a-.5;v=(P[:,1]-tr.f)/tr.e-.5;i=np.floor(u).astype(int);j=np.floor(v).astype(int);f=u-i;q=v-j;a=rawH[j,i];b=rawH[j,i+1];c=rawH[j+1,i];d=rawH[j+1,i+1];return np.where(f+q<=1,a+(b-a)*f+(c-a)*q,d+(c-d)*(1-f)+(b-d)*(1-q))
out=[]
for mid,lo,hi in [(13040,12960,13070),(13369,13339,13441),(13727,13697,13732)]:
 st=np.arange(lo,hi+1);P=np.array([by[float(s)]['xy']for s in st]);A=resample(P);ss=np.arange(st[0],st[-1]+.25,.5);heading=np.gradient(smooth(P,5),axis=0);heading/=np.linalg.norm(heading,axis=1)[:,None];centers=[];widths=[];failed=[]
 for i,(p,u)in enumerate(zip(P,heading)):
  c=crosssection(p,u)
  if c is None:failed.append(int(st[i]));centers.append(p);widths.append(None);continue
  n,L,R=c;centers.append(p+n*(R-L)*.5);widths.append([L,R])
 centers=np.array(centers);results=[]
 if failed: print(mid,'source midpoint holds',failed,flush=True)
 for win in [3,4,5,6,7,8,9,10]:
  S=smooth(centers,win);t=np.clip(np.minimum(st-lo,hi-st)/12,0,1);t=t*t*(3-2*t);Q=P+(S-P)*t[:,None];Q[0]=P[0];Q[-1]=P[-1];C=resample(Q);maxdev=float(np.max(np.linalg.norm(C-A,axis=1)));h=np.gradient(C,axis=0);h/=np.linalg.norm(h,axis=1)[:,None];crosses=[];heights=[];bad=[];w=[]
  for i,(p,u)in enumerate(zip(C,h)):
   ct=crosssection(p,u)
   if ct is None:bad.append([float(ss[i]),'cross-section']);crosses.append(None);continue
   n,l,rr=ct;w.append([l,rr]);X=np.array([p-(l+.25)*n,p-(l-.04)*n,p,p+(rr-.04)*n,p+(rr+.25)*n]);z=sample(X)
   if not np.isfinite(z).all()or np.ptp(z)>1.3:bad.append([float(ss[i]),'source-height']);crosses.append(None);continue
   crosses.append(X);heights.append(z)
  outside=0;overlap=0;invalid=0;area=0
  for i in range(len(crosses)-1):
   a,b=crosses[i:i+2]
   if a is None or b is None:continue
   panel=Polygon([a[1],a[3],b[3],b[1]])
   if not panel.is_valid:invalid+=1;bad.append([float(ss[i]),'cross-section chord']);continue
   outside+=panel.difference(G).area;overlap+=panel.intersection(other).area;area+=panel.area
  m,arc=metric(C);rawM,rawArc=metric(A);stats=dict(win=win,sourceStation=[int(st[0]),int(st[-1])],maxSourceDeviationM=maxdev,maxHeadingStepDeg=m,oldHeadingStepDeg=rawM,lengthM=arc,oldLengthM=rawArc,deltaLengthM=arc-rawArc,maxMidpointResidualM=float(np.max(np.linalg.norm(Q-centers,axis=1))),widthMinMaxM=np.percentile(np.sum(w,axis=1),[0,100]).tolist(),bad=bad,pavementOutsideM2=outside,otherWayOverlapM2=overlap,invalidPanels=invalid,sourceContactRows=len(heights),sourceGradeMinMaxPct=(np.percentile(np.gradient(np.array([z[2]for z in heights]),.5)*100,[0,100]).tolist() if len(heights)==len(C)else None));results.append((stats,C,crosses))
 valid=[x for x in results if not failed and not x[0]['bad']and x[0]['pavementOutsideM2']<1e-7 and x[0]['otherWayOverlapM2']<1e-7 and x[0]['maxSourceDeviationM']<=.85 and x[0]['maxHeadingStepDeg']<3.0];best=min(valid,key=lambda x:x[0]['maxHeadingStepDeg'])if valid else None
 print(mid,'results',[(q['win'],round(q['maxSourceDeviationM'],3),round(q['maxHeadingStepDeg'],3),q['invalidPanels'],len(q['bad']),round(q['pavementOutsideM2'],5),round(q['otherWayOverlapM2'],5))for q,_,_ in results],'best',None if best is None else best[0],flush=True)
 out.append(dict(station=mid,sourceMidpointFailed=failed,attempts=[v[0]for v in results],accepted=None if best is None else best[0]));
 if best:
  st0=best[0];C=best[1];m=by[float(mid)]['xy'];im=Image.open(r/f'coast-angular-path-{mid}-ortho-overlay.png').convert('RGB');dr=ImageDraw.Draw(im);pix=lambda p:((p[0]-(m[0]-45))*10,(m[1]+45-p[1])*10);dr.line([pix(x)for x in C],fill='#42ff37',width=3);im.save(r/f'coast-angular-path-{mid}-candidate-r2-overlay-HOLD.png');(r/f'coast-angular-path-{mid}-candidate-r2-local-HOLD.json').write_text(json.dumps(dict(metadata=st0,sourceStations=ss.tolist(),sourcePointsRD=A.tolist(),virtualCandidateRD=C.tolist()),separators=(',',':')))
(r/'coast-angular-path-source-curvature-r2-HOLD.json').write_text(json.dumps(out,indent=2))

