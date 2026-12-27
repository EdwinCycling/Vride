import pathlib,json,math,hashlib,sys,numpy as np,rasterio
from shapely.geometry import shape, Point, LineString
from shapely.ops import transform,unary_union
from shapely.strtree import STRtree
from pyproj import Transformer
from collections import defaultdict
R=pathlib.Path('.').resolve();src=R.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223'
raw=src/'coast-full-bgt-v13-raw';dtm=src/'coast-corridor-native-cache'
root=R.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225'
ledger=json.load(open(root/'source-ledger.json')); rd=Transformer.from_crs(4326,28992,always_xy=True).transform
def axis(d):
 return np.asarray([[a[0],a[1],a[2],a[3] if a[3] is not None else np.nan]for a in ledger[d]['rows']])
F=axis('northbound');REV=axis('southbound');rs=np.arange(0,REV[-1,0],.25);rxy=np.column_stack([np.interp(rs,REV[:,0],REV[:,i])for i in [1,2]]);buckets=defaultdict(list)
for i,p in enumerate(rxy):buckets[tuple((p//20).astype(int))].append(i)
def reverse_nearest(A):
 d=[];idx=[]
 for p in A:
  k=(p//20).astype(int); ids=np.array([i for x in [-1,0,1]for y in [-1,0,1]for i in buckets.get((k[0]+x,k[1]+y),[])],dtype=int)
  if not len(ids):d.append(float("inf"));idx.append(0);continue
  dist=np.linalg.norm(rxy[ids]-p,axis=1);j=int(np.argmin(dist));d.append(dist[j]);idx.append(ids[j])
 return np.array(d),np.array(idx)
A_cache={};G_cache={}
def tilekey(p):
 return tuple((np.asarray(p)//1000).astype(int)*1000)
def gettile(k):
 if k not in A_cache:
  path=dtm/f'AHN6_2026_M_{k[0]}_{k[1]}.TIF'
  if not path.exists():A_cache[k]=None
  else:
   with rasterio.open(path)as ds:
    assert ds.crs.to_epsg()==7415 and ds.width==2000 and ds.height==2000 and tuple(ds.transform)==(.5,0.,float(k[0]),0.,-.5,float(k[1]+1000),0.,0.,1.); A_cache[k]=(ds.read(1,masked=True).filled(np.nan).astype(np.float32),ds.transform)
 return A_cache[k]
def sample(P):
 # Exact global 0.5m cell triangles, including actual neighbor samples at source tile seams; no fill.
 P=np.atleast_2d(P);u=P[:,0]*2-.5;v=P[:,1]*2-.5;i=np.floor(u).astype(int);j=np.floor(v).astype(int);f=u-i;h=v-j
 def point(I,J):
  px=(I+.5)*.5; py=(J+.5)*.5;K=(np.column_stack([px,py])//1000).astype(int)*1000;Z=np.full(len(I),np.nan)
  for key in np.unique(K,axis=0):
   t=gettile(tuple(key));ix=np.flatnonzero((K==key).all(axis=1))
   if t is None:continue
   a,tr=t;ids=np.rint((px[ix]-tr.c)/tr.a-.5).astype(int);qs=np.rint((py[ix]-tr.f)/tr.e-.5).astype(int);ok=(ids>=0)&(ids<a.shape[1])&(qs>=0)&(qs<a.shape[0]);Z[ix[ok]]=a[qs[ok],ids[ok]]
  return Z
 z0=point(i,j+1);z1=point(i+1,j+1);z2=point(i,j);z3=point(i+1,j);vv=1-h
 # Same upper-left / lower-right grid diagonal as mesh, only actual triangle's 3 support cells.
 return np.where((f+vv)<=1,z0+(z1-z0)*f+(z2-z0)*vv,z3+(z2-z3)*(1-f)+(z1-z3)*(1-vv))
def getBGT(k):
 if k in G_cache:return G_cache[k]
 fs={}
 for p in raw.glob(f'{k[0]}_{k[1]}-wegdeel-*.json'):
  for f in json.load(open(p))['features']:
   q=f['properties']
   if not f['geometry'] or q.get('eind_registratie') or q.get('termination_date') or q.get('status')!='bestaand' or q.get('relatieve_hoogteligging')!=0:continue
   geom=transform(rd,shape(f['geometry']))
   if geom.is_empty or not geom.is_valid or geom.area<.01:continue
   key=(q.get('identificatie') or f.get('id') or geom.wkb_hex,q.get('functie'),q.get('fysiek_voorkomen'))
   fs[key]=geom
 G_cache[k]=fs;return fs
def polygons(A):
 K=set(tilekey(p)for p in A)
 # Use tile keys for all possible 8m probes plus guard; no arbitrary nearby unneeded reads.
 for p in A:
  for x in [-12,12]:
   for y in [-12,12]:K.add(tilekey(p+[x,y]))
 fs={}
 for k in K:fs.update(getBGT(k))
 items=list(fs.items()); geoms=[v for _,v in items]
 C=[x[1]for x in items if x[0][1]=='fietspad' and x[0][2] in ('open verharding','gesloten verharding')]
 G=unary_union(C)
 return items,STRtree(geoms),G,K
def section(p,t,G):
 part=G.intersection(LineString([p-8*t,p+8*t]));cc=[part]if part.geom_type=='LineString'else [v for v in getattr(part,'geoms',[])if v.geom_type=='LineString']
 cc=[v for v in cc if v.distance(Point(*p))<1e-4]
 if len(cc)!=1:return None
 ends=np.asarray([cc[0].coords[0],cc[0].coords[-1]]);e=(ends-p)@t
 return [-float(e.min()),float(e.max())]
def screen(lo,hi):
 S=np.arange(lo,hi+.25,.5);A=np.column_stack([np.interp(S,F[:,0],F[:,i])for i in [1,2]])
 D=np.gradient(A,axis=0);D/=np.linalg.norm(D,axis=1)[:,None];right=np.column_stack([D[:,1],-D[:,0]])
 items,tree,G,K=polygons(A);near,ni=reverse_nearest(A);rows=[];P=[]
 for i,p in enumerate(A):
  q=Point(*p);t=right[i];owner=[items[j][0][1:]for j in tree.query(q,predicate='intersects')];sec=section(p,t,G)
  rec={'s':float(S[i]),'xy':p.tolist(),'owners':owner,'reverseStation':float(rs[ni[i]]),'reverseDist':float(near[i]),'width':sec}
  if sec is None:rec['state']='NO_DEDICATED_BGT_SECTION'
  else:
   l,r=sec
   rec['state']='CANDIDATE'if .45<=l<=4 and .45<=r<=4 and 2.4<=l+r<=6 else 'WIDTH_OR_JUNCTION'
   P.extend([p-(l+.25)*t,p-l*t,p,p+r*t,p+(r+.25)*t])
  rows.append(rec)
 if P:
  z=sample(P).reshape(-1,5); idx=0
  for x in rows:
   if x['width'] is None:continue
   zz=z[idx];idx+=1;x['crossNAP']=[float(v)if np.isfinite(v)else None for v in zz]
   if x['state']=='CANDIDATE':
    if not np.isfinite(zz).all():x['state']='DIRECT_AHN6_NODATA'
    elif np.ptp(zz)>1.3:x['state']='CROSS_SLOPE'
    elif x['reverseDist']>.6:x['state']='NO_REVERSE_MATCH'
 groups=[]
 for x in rows:
  if not groups or groups[-1]['state']!=x['state']:groups.append({'states':[x],'state':x['state']})
  else:groups[-1]['states'].append(x)
 report=[{'s':[g['states'][0]['s'],g['states'][-1]['s']],'n':len(g['states']),'state':g['state'],'ownerTypes':sorted({ '/'.join(str(t)for t in y) for x in g['states'] for y in x['owners']})}for g in groups]
 print(lo,hi,'tiles',sorted(K),'\n',[(g['s'],g['state'],g['ownerTypes'])for g in report if g['state']!='CANDIDATE'],flush=True)
 return {'interval':[lo,hi],'groups':report,'rows':rows,'tiles':[list(map(int,k))for k in sorted(K)]}
if __name__=='__main__':
 pairs=[(2704,4256),(7032,8028),(29940,31012),(32512,33320),(27028,28064)]
 out=[]
 for p in pairs:
  out.append(screen(*p));(R/'coast-connected-candidate-screen-local-HOLD.json').write_text(json.dumps(out,separators=(',',':')))



