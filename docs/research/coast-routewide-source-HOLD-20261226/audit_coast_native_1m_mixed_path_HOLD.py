import json,pathlib,numpy as np, collections, math
from shapely.geometry import shape, Point, LineString
from shapely.ops import transform,unary_union
from shapely.strtree import STRtree
from pyproj import Transformer
import rasterio
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223'
raw=src/'coast-full-bgt-v13-raw';dtm=src/'coast-corridor-native-cache'
root=r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225'
ledger=json.load(open(root/'source-ledger.json')); rd=Transformer.from_crs(4326,28992,always_xy=True).transform
def getpoly(key):
 geoms=[];meta=[]
 for f in (q for p in raw.glob(f'{key}-wegdeel-*.json') for q in json.load(open(p))['features']):
  pr=f['properties']
  if not f['geometry'] or pr.get('eind_registratie') or pr.get('termination_date') or pr.get('status')!='bestaand': continue
  if pr.get('functie')!='fietspad' or pr.get('fysiek_voorkomen') not in ('open verharding','gesloten verharding') or pr.get('relatieve_hoogteligging')!=0:continue
  g=transform(rd,shape(f['geometry']))
  if g.area<.01:continue
  geoms.append(g);meta.append(pr.get('fysiek_voorkomen'))
 return geoms,meta
def sample(ds,points):
 a=ds.read(1,masked=True).filled(np.nan).astype(float);tr=ds.transform
 u=(points[:,0]-tr.c)/tr.a-.5;v=(points[:,1]-tr.f)/tr.e-.5
 i=np.floor(u).astype(int);j=np.floor(v).astype(int);res=np.full(len(points),np.nan)
 ok=(i>=0)&(i+1<a.shape[1])&(j>=0)&(j+1<a.shape[0])
 ii=i[ok];jj=j[ok];fu=u[ok]-ii;fv=v[ok]-jj
 res[ok]=a[jj,ii]*(1-fu)*(1-fv)+a[jj+1,ii]*(1-fu)*fv+a[jj,ii+1]*fu*(1-fv)+a[jj+1,ii+1]*fu*fv
 return res
out={}
for d in ['northbound','southbound']:
 points=np.asarray([[a[0],a[1],a[2],a[3] if a[3] is not None else np.nan]for a in ledger[d]['rows']])
 # Exact held source at 4 m cross-sectional audit; refine selected corridor to 1 m.
 coarse=json.load(open(r/'coast-4m-continuous-path-groups-any-surface-HOLD.json'))[d]['mixedGroups'];selections=sorted(coarse,key=lambda x:x['length'],reverse=True)[:2];s=np.unique(np.concatenate([np.arange(g['start'],g['end']+1.) for g in selections])); XY=np.column_stack([np.interp(s,points[:,0],points[:,i])for i in [1,2]])
 zOld=np.interp(s,points[:,0],points[:,3])
 tangent=np.column_stack([np.interp(s+1,points[:,0],points[:,i])-np.interp(s-1,points[:,0],points[:,i])for i in [1,2]]);tangent/=np.linalg.norm(tangent,axis=1)[:,None];norm=tangent[:,::-1]*[-1,1]
 tiles=(XY//1000).astype(int)*1000; rows=[]
 for tile in np.unique(tiles,axis=0):
  ids=np.flatnonzero((tiles==tile).all(axis=1));key=f'{tile[0]}_{tile[1]}';geoms,met=getpoly(key);tree=STRtree(geoms);u=unary_union(geoms)
  file=dtm/f'AHN6_2026_M_{key}.TIF'
  if not file.exists():continue
  with rasterio.open(file) as ds:
   A=XY[ids];NS=norm[ids];z=sample(ds,np.concatenate([A,A-NS,A+NS,A-2*NS,A+2*NS])).reshape(5,-1)
  for j,i in enumerate(ids):
   p=Point(*XY[i]);m=tree.query(p,predicate='intersects')
   if not len(m):continue
   types={met[k]for k in m}
   if not types:continue
   if len(types)>1 and any(geoms[ii].intersection(geoms[jj]).area>.000001 for ii in m for jj in m if ii<jj and met[ii]!=met[jj]):continue
   if not np.isfinite(z[:,j]).all():continue
   cross=LineString([XY[i]-norm[i]*8,XY[i]+norm[i]*8]);g=u.intersection(cross)
   seg=[g] if g.geom_type=='LineString' else [q for q in getattr(g,'geoms',[])if q.geom_type=='LineString']
   a=[q for q in seg if q.distance(p)<.001]
   if len(a)!=1:continue
   L=a[0]; endpoints=np.array([L.coords[0],L.coords[-1]]); side=(endpoints-XY[i])@norm[i];left=-float(side.min());right=float(side.max())
   # For actual physical width, endpoint located within 8m crop and narrow dedicated paved cycleway.
   if not (.45<=left<=4 and .45<=right<=4 and 2.4<=left+right<=6.):continue
   # Only finite raw crown and both shoulders, no vertical discontinuity indicative of unverified deck.
   if np.ptp(z[:,j])>1.3:continue
   rows.append(dict(i=int(i),s=float(s[i]),xy=XY[i].tolist(),oldNAP=float(zOld[i])if np.isfinite(zOld[i])else None,rawNAP=float(z[0,j]),left=left,right=right,rawCross=z[:,j].tolist(),surface=next(iter(types)) if len(types)==1 else "source_material_transition",tile=key))
 rows.sort(key=lambda x:x['i']);groups=[]
 for a in rows:
  if not groups or a['s']!=groups[-1][-1]['s']+1:groups.append([a])
  else: groups[-1].append(a)
 candidates=[]
 for g in groups:
  if len(g)<5:continue
  zz=np.array([x['rawNAP']for x in g]);st=np.array([x['s']for x in g]);grad=100*(np.interp(np.minimum(st[-1],st+10),st,zz)-np.interp(np.maximum(st[0],st-10),st,zz))/(np.minimum(st[-1],st+10)-np.maximum(st[0],st-10))
  candidates.append(dict(start=st[0],end=st[-1],length=st[-1]-st[0],rows=len(st),surface=sorted({x['surface'] for x in g}),widthMinMedMax=np.percentile([x['left']+x['right']for x in g],[0,50,100]).tolist(),rawGradeMinMedMax=np.percentile(grad,[0,50,100]).tolist(),tiles=sorted({x['tile']for x in g}),rawDeltaMedian=float(np.nanmedian([x['rawNAP']-x['oldNAP'] for x in g if x['oldNAP']is not None])),startXY=g[0]['xy'],endXY=g[-1]['xy']))
 candidates.sort(key=lambda x:x['length'],reverse=True);out[d]={'sourceLengthM':float(points[-1,0]),'samples':len(s),'qualifiedRows':len(rows),'groups':len(groups),'coveredLenMConservative':sum(x['length']for x in candidates),'selections':selections,'longest':candidates}
 (r/f'{d}-coast-native-1m-mixed-path-pavement-rows-HOLD.json').write_text(json.dumps(rows,indent=2))
 print(d, len(s),len(rows),sum(x['length'] for x in candidates),[(x['start'],x['end'],x['length']) for x in candidates[:10]],flush=True)
(r/'coast-native-1m-mixed-path-pavement-coverage-HOLD.json').write_text(json.dumps(out,indent=2))


