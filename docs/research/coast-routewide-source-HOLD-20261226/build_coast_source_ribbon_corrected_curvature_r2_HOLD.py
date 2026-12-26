import json,pathlib,math,hashlib,sys
import numpy as np,rasterio
from shapely.geometry import shape,Point,LineString,Polygon
from shapely.ops import transform,unary_union
from pyproj import CRS,network,Transformer
from pyproj.transformer import TransformerGroup,AreaOfInterest
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223'
raw=src/'coast-full-bgt-v13-raw';dtm=src/'coast-corridor-native-cache'
rows=json.load(open(r/'northbound-coast-native-1m-mixed-path-pavement-rows-HOLD.json')); by={q['s']:q for q in rows}
rd=Transformer.from_crs(4326,28992,always_xy=True).transform
network.set_network_enabled(True);g=TransformerGroup(CRS.from_user_input('EPSG:28992+5709'),CRS.from_user_input('EPSG:4326+3855'),always_xy=True,area_of_interest=AreaOfInterest(3.9,51.9,4.6,52.4),allow_ballpark=False);assert g.best_available and g.transformers;datum=g.transformers[0]
region=json.load(open(r/'coast.json'));origin=[region['centerX'],-region['centerZ']]
surface=sys.argv[4]
def poly(tile):
 fs=[];hashes={}
 for p in raw.glob(f'{tile}-wegdeel-*.json'):
  hashes[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
  for f in json.load(open(p))['features']:
   q=f['properties']
   if not f['geometry']or q.get('eind_registratie')or q.get('termination_date')or q.get('status')!='bestaand'or q.get('functie')!='fietspad'or q.get('fysiek_voorkomen') not in ('open verharding','gesloten verharding') or q.get('relatieve_hoogteligging')!=0:continue
   fs.append(transform(rd,shape(f['geometry'])))
 return unary_union(fs),hashes
def raw_sampler(tile):
 file=dtm/f'AHN6_2026_M_{tile}.TIF'
 with rasterio.open(file) as ds:a=ds.read(1,masked=True).filled(np.nan).astype(float);tr=ds.transform
 def sample(P):
  P=np.atleast_2d(P);u=(P[:,0]-tr.c)/tr.a-.5;v=(P[:,1]-tr.f)/tr.e-.5;i=np.floor(u).astype(int);j=np.floor(v).astype(int);res=np.full(len(P),np.nan)
  ok=(i>=0)&(i+1<a.shape[1])&(j>=0)&(j+1<a.shape[0]);f=u[ok]-i[ok];h=v[ok]-j[ok];ii=i[ok];jj=j[ok];z=a[jj,ii];r=a[jj,ii+1];b=a[jj+1,ii];c=a[jj+1,ii+1];q=(f+h)<=1
  # Exact raw terrain triangles (same diagonal as actual 0.5m grid mesh).
  res[ok]=np.where(q,z+(r-z)*f+(b-z)*h,c+(b-c)*(1-f)+(r-c)*(1-h))
  return res
 return sample,hashlib.sha256(file.read_bytes()).hexdigest()
def smooth_axis(P):
 # Preserve all 1 m source knots; monotonic local C1 tangent, optional 0.5 m subrows.
 D=np.gradient(P,axis=0); B=[]
 for i in range(len(P)-1):
  B.append(P[i]); t=.5; c=(2*t**3-3*t*t+1)*P[i]+(t**3-2*t*t+t)*D[i]+(-2*t**3+3*t*t)*P[i+1]+(t**3-t*t)*D[i+1]
  assert np.linalg.norm(c-(P[i]+P[i+1])*.5)<.2
  B.append(c)
 B.append(P[-1]);return np.array(B)
def percentile(v):return np.percentile(v,[0,50,95,100]).tolist()
report=[];data=[];gates=[]
for key,lo,hi in [(sys.argv[1],int(sys.argv[2]),int(sys.argv[3]))]:
 original=np.array([by[float(i)]['xy']for i in range(lo,hi+1)]);ss=np.arange(lo,hi+.25,.5);A=smooth_axis(original)
 for mid in [13040,13369,13727]:
  c=json.load(open(r/f"coast-angular-path-{mid}-candidate-r2-local-HOLD.json")); st=np.array(c["sourceStations"]); idx=np.flatnonzero((ss>=st[0])&(ss<=st[-1])); assert np.max(abs(ss[idx]-st))<1e-10; A[idx]=np.array(c["virtualCandidateRD"])
 tile=by[float(lo)]['tile'];G,hsh=poly(tile);sample,sha=raw_sampler(tile)
 D=np.gradient(A,axis=0);D/=np.linalg.norm(D,axis=1)[:,None]
 right=np.column_stack([D[:,1],-D[:,0]]) # physical right in RD, +lane in world
 groups=[];held=[];rawCross=[];insets=np.full(len(A),.01)
 for i,(p,t) in enumerate(zip(A,right)):
  q=Point(*p);L=LineString([p-8*t,p+8*t]);part=G.intersection(L)
  cc=[part]if part.geom_type=='LineString'else [v for v in getattr(part,'geoms',[])if v.geom_type=='LineString']
  cc=[v for v in cc if v.distance(q)<1e-4]
  if len(cc)!=1:held.append([float(ss[i]),'surface-boundary']);continue
  pp=np.array([cc[0].coords[0],cc[0].coords[-1]]);edge=(pp-p)@t;left=-edge.min();rr=edge.max()
  if not(.45<=left<=4 and .45<=rr<=4 and 2.4<=left+rr<=6):held.append([float(ss[i]),'width']);continue
  rawCross.append((i,p,t,float(left),float(rr)))
  # Ground sampled at actual left and right edge; 0.25m shoulder support.
  xy=np.array([p-(left+.25)*t,p-left*t,p,p+rr*t,p+(rr+.25)*t]);z=sample(xy)
  if not np.isfinite(z).all():held.append([float(ss[i]),'raw-source-NoData-edge']);continue
  if np.ptp(z)>1.3:held.append([float(ss[i]),'cross-slope']);continue
  _,_,ys=datum.transform(xy[:,0],xy[:,1],z,errcheck=True);assert np.max(abs(ys-z))<2
  row={'i':i,'s':float(ss[i]),'centerRD':p,'leftM':float(left),'rightM':float(rr),'world':np.column_stack([xy[:,0]-origin[0],ys,origin[1]-xy[:,1]]),'sourceNAP':z}
  if not groups or groups[-1][-1]['i']!=i-1:groups.append([row])
  else:groups[-1].append(row)
 # Conservative pavement inset from physical BGT boundary prevents chord overshoot at corners.
 # Physical measured width is retained separately; virtual surface never expands it.
 assert not held and len(rawCross)==len(A)
 for _ in range(20):
  bad=[]
  for j in range(len(rawCross)-1):
   _,p,t,l,r0=rawCross[j];_,q,v,l1,r1=rawCross[j+1]
   a=p-(l-insets[j])*t;b=p+(r0-insets[j])*t;c=q-(l1-insets[j+1])*v;d=q+(r1-insets[j+1])*v
   panel=Polygon([a,b,d,c]);assert panel.is_valid,("invalid physical cross-section chord",key,float(ss[j]),float(ss[j+1]));
   if panel.difference(G).area>1e-8:bad.extend([j,j+1])
  if not bad:break
  prev=insets.copy()
  for j in set(bad):
   for k in range(max(0,j-4),min(len(A),j+5)):
    insets[k]=max(insets[k],prev[j]+.015*(1-abs(k-j)/5)-.007*abs(k-j))
  print(key,'inset iteration','bad rows',[float(ss[i]) for i in sorted(set(bad))],'max',insets.max(),flush=True)
  assert insets.max()<=.15, ('inset > .15m',key,insets.max())
 else:raise RuntimeError('unresolved source footprint overshoot')
 new=[]
 for i,p,t,left,rightWidth in rawCross:
  lw=left-insets[i];rw=rightWidth-insets[i]
  xy=np.array([p-(left+.25)*t,p-lw*t,p,p+rw*t,p+(rightWidth+.25)*t]);z=sample(xy)
  assert np.isfinite(z).all(); _,_,ys=datum.transform(xy[:,0],xy[:,1],z,errcheck=True)
  new.append({'i':i,'s':float(ss[i]),'centerRD':p,'leftM':float(lw),'rightM':float(rw),'physicalLeftM':left,'physicalRightM':rightWidth,'insetM':float(insets[i]),'world':np.column_stack([xy[:,0]-origin[0],ys,origin[1]-xy[:,1]]),'sourceNAP':z})
 groups=[new]
 stat={'insetMinMaxM':[float(insets.min()),float(insets.max())],'key':key,'requestedM':[lo,hi],'sourceRows':len(ss),'heldRows':held,'sourceSHA256':sha,'BGTsha256':hsh,'datum':datum.description,'groups':[]}
 for k,rr in enumerate(groups):
  if len(rr)<4:continue
  # Use actual shared cross section polygons. The physical ribbon's straight panels cannot knowingly leave source footprint.
  P=np.array([v['world']for v in rr]);center=np.array([v['centerRD']for v in rr]);st=np.array([v['s']for v in rr]);X=np.array([v['sourceNAP']for v in rr]);w=np.array([[v['leftM'],v['rightM']]for v in rr]);parts=[];surfaceErr=[];outside=[]
  for j in range(len(rr)-1):
   p=P[j:j+2]
   # Build same two geometric bands as engine triangle contact. Probe true ground at every triangle centroid.
   for c in [1,2]:
    for tri in [np.array([p[0,c],p[0,c+1],p[1,c]]),np.array([p[0,c+1],p[1,c+1],p[1,c]])]:
     xy=np.column_stack([tri[:,0]+origin[0],origin[1]-tri[:,2]])
     geom=Polygon(xy);parts.append(geom);outside.append(geom.difference(G).area)
     Q=np.array([xy.mean(axis=0),.5*(xy[0]+xy[1]),.5*(xy[1]+xy[2]),.5*(xy[0]+xy[2])]);ground=sample(Q)
     zz=[tri[:,1].mean(),.5*(tri[0,1]+tri[1,1]),.5*(tri[1,1]+tri[2,1]),.5*(tri[0,1]+tri[2,1])]
     _,_,groundEgm=datum.transform(Q[:,0],Q[:,1],ground,errcheck=False)
     surfaceErr.extend(np.abs(np.asarray(zz)-groundEgm))
  # Source path is untouched at original knots; midpoints only C1. Surface approximation measurements, not certification.
  gd=np.diff(center,axis=0);angles=np.degrees(np.arccos(np.clip(np.einsum('ij,ij->i',gd[1:],gd[:-1])/(np.linalg.norm(gd[1:],axis=1)*np.linalg.norm(gd[:-1],axis=1)),-1,1)))if len(gd)>1 else np.array([0])
  arc=float(np.sum(np.linalg.norm(gd,axis=1)));stat['groups'].append({'key':key+'-'+str(k),'rows':len(rr),'stationM':[float(st[0]),float(st[-1])],'lengthM':arc,'widthMinMedP95MaxM':percentile(w.sum(axis=1)),'surfaceGroundDeltaM':percentile(np.asarray(surfaceErr)[np.isfinite(surfaceErr)]),'nonFiniteGroundProbes':int(sum(~np.isfinite(surfaceErr))),'sourceFootprintOutsideM2':float(sum(outside)),'physicalWidthMinMedP95MaxM':percentile([v['physicalLeftM']+v['physicalRightM']for v in rr]),'ribbonAreaM2':float(sum(x.area for x in parts)),'maxSegmentOutsideM2':max(outside),'maxHeadingStepDeg':float(angles.max()),'axisSimple':LineString(center).is_simple})
  data.append({'key':key+'-'+str(k),'sourceStationStart':float(st[0]),'sourceStationEnd':float(st[-1]),'published':False,'trainerAllowed':False,'surface':'source_mixed_paving_corrected_virtual_review_only','rows':[[float(v['s']),round(v['leftM'],5),round(v['rightM'],6),round(v['physicalLeftM'],6),round(v['physicalRightM'],6),*[round(float(x),6)for x in v['world'].reshape(-1)]]for v in rr]})
 print(json.dumps(stat,indent=2),flush=True);report.append(stat)
out={'heldFootprintGuard':{'scope':'source-supported corrected virtual axis; immutable original NWB source. Endpoint and broader route joins not certified'},'schema':'vride.coastal-source-ribbon-review.v1','status':'HOLD_NO_RUNTIME','sourceDatum':'NAP to EGM2008','originRD':origin,'rowFormat':['sourceStationM','leftWidthM','rightWidthM','physicalLeftWidthM','physicalRightWidthM','leftShoulderXYZ','leftEdgeXYZ','centerXYZ','rightEdgeXYZ','rightShoulderXYZ'],'sections':data}
(r/f'coast-source-ribbon-{sys.argv[1]}-HOLD.json').write_text(json.dumps(out,separators=(',',':')))
(r/f'coast-source-ribbon-report-{sys.argv[1]}-HOLD.json').write_text(json.dumps(report,indent=2))






