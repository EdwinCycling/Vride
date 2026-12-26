import json,pathlib,requests,hashlib,numpy as np,rasterio,collections
from shapely.geometry import shape,Polygon
from shapely.ops import unary_union
from shapely import contains_xy
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';d=json.load(open(src/'AHN6-native-full-corridor-index.json'));pr=next(f['properties']for f in d['features']if f['properties']['AHN']=='85000_466000');url=pr['Maaiveldmodel (DTM) 5m'];h=requests.head(url,timeout=(8,15),allow_redirects=True);h.raise_for_status();length=int(h.headers['Content-Length']);assert length<2_000_000;rep=requests.get(h.url,stream=True,timeout=(8,30));rep.raise_for_status();buf=rep.raw.read(length+1);rep.close();assert len(buf)==length;file=r/'coast-dune648-AHN6-2026-5m-DTM-local-HOLD.TIF';file.write_bytes(buf)
q=np.load(r/'coast-routewide-context-32512-80m-HOLD.npz');x=q['X'];y=q['Y'];live=q['DTM'];top=q['DSM'];M=q['roiMask'];X,Y=np.meshgrid(x,y);withfile=None
with rasterio.open(file) as ds:
 z=ds.read(1,masked=True).filled(np.nan).astype(float);tr=ds.transform;crs=str(ds.crs);assert abs(tr.a-5)<1e-8 and abs(tr.e+5)<1e-8
u=(X-tr.c)/tr.a-.5;v=(Y-tr.f)/tr.e-.5;i=np.floor(u).astype(int);j=np.floor(v).astype(int);f=u-i;g=v-j;valid=(i>=0)&(i+1<z.shape[1])&(j>=0)&(j+1<z.shape[0]);coarse=np.full(X.shape,np.nan);ii=i[valid];jj=j[valid];a=z[jj,ii];b=z[jj,ii+1];c=z[jj+1,ii];d=z[jj+1,ii+1];ff=f[valid];gg=g[valid];coarse[valid]=np.where(ff+gg<=1,a+(b-a)*ff+(c-a)*gg,d+(c-d)*(1-ff)+(b-d)*(1-gg))
missing=M&~np.isfinite(live);both=M&np.isfinite(live)&np.isfinite(coarse);candidate=missing&np.isfinite(coarse);diff=coarse-live;B=json.load(open(r/'coast-routewide-context-32512-80m-BGT-HOLD.json'));land=unary_union([shape(f['geometry'])for f in B['features']if f['label'].startswith('begroeidterreindeel:')]);doc=json.load(open(r/'coast-source-ribbon-north-segment32512-HOLD.json'));o=doc['originRD'];rows=np.asarray(doc['sections'][0]['rows'])[:,5:].reshape(-1,5,3);P=rows[:,:,[0,2]].copy();P[:,:,0]+=o[0];P[:,:,1]=o[1]-P[:,:,1];guard=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(P[:-1],P[1:])]).buffer(8.);eligible=candidate&contains_xy(land,X,Y)&~contains_xy(guard,X,Y)&np.isfinite(top)&(coarse<=top+.03)&(top-coarse<=3.0)
# No inpainting: screen only complete enclosed direct source holes where official 5m source surface agrees with the actual .5m component perimeter. Source 5m spatial resolution explicit, never substitute as direct .5m measurement.
seen=np.zeros_like(missing);accepted=np.zeros_like(missing);components=[];largestRejected=0;rejected=collections.Counter();
for j,i in zip(*np.where(missing)):
 if seen[j,i]:continue
 Q=collections.deque([(j,i)]);seen[j,i]=True;cells=[];edge=False;boundary=set()
 while Q:
  y0,x0=Q.popleft();cells.append((y0,x0))
  for dy,dx in [(-1,0),(1,0),(0,-1),(0,1)]:
   yy,xx=y0+dy,x0+dx
   if not(0<=yy<missing.shape[0]and 0<=xx<missing.shape[1])or not M[yy,xx]:edge=True;continue
   if missing[yy,xx] and not seen[yy,xx]:seen[yy,xx]=True;Q.append((yy,xx))
   elif not missing[yy,xx]:boundary.add((yy,xx))
 yy,xx=np.array(cells).T
 if edge:rejected['openROIedge']+=1;continue
 if not eligible[yy,xx].all():rejected['missingDirectCoarseOrNaturalSourceOrDSM']+=1;continue
 by,bx=np.array(sorted(boundary)).T;bv=abs(diff[by,bx]);
 if not len(bv)or not np.isfinite(bv).all()or bv.max()>.10 or np.percentile(bv,95)>.075:rejected['boundaryCoarseMismatch']+=1;continue
 if len(cells)>256:rejected['largeInteriorUncertainty']+=1;continue
 accepted[yy,xx]=True;components.append(dict(cells=len(cells),areaM2=len(cells)*.25,boundaryCells=len(bv),boundaryAbsMedP95MaxM=np.percentile(bv,[50,95,100]).tolist(),aboveGroundSupportMinMaxM=[float((top-coarse)[yy,xx].min()),float((top-coarse)[yy,xx].max())]))
report=dict(status='HOLD_SAME_YEAR_COARSE_ACTUAL_SOURCE_NO_FILL',sourceURL=url,bytes=len(buf),sha256=hashlib.sha256(buf).hexdigest(),sourceCRS=crs,sourceResolutionM=5.,nativeCurrentResolutionM=.5,missingNativeCells=int(missing.sum()),coarseFiniteAtMissing=int(candidate.sum()),coarseOverlapNativeCells=int(both.sum()),coarseVsNativeOverlapAbsMedP95MaxM=np.percentile(abs(diff[both]),[50,95,100]).tolist(),eligibleNaturalOffPathCurrentDSMCells=int(eligible.sum()),acceptedSmallEnclosedComponents=len(components),acceptedCoarseCandidateCells=int(accepted.sum()),acceptedCoarseCandidateAreaM2=float(accepted.sum()*.25),rejectedComponentReasons=dict(rejected),components=components,limitations='Actual official 5m same-year DTM source, not direct .5m measurement. Small enclosed offpath holes screened only; no source fill or geometry created. 5m source mesh later must be clipped and seam verified, not invented height.')
np.savez_compressed(r/'coast-dune648-AHN6-5m-alternate-local-HOLD.npz',coarseSourceAtNativeGrid=coarse,acceptedCoarseCandidate=accepted,X=q['X'],Y=q['Y']);(r/'coast-dune648-AHN6-5m-alternate-report-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v if k!='components'else len(v)for k,v in report.items()},indent=2))
