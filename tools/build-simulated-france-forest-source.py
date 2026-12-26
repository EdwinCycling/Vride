"""Build representative forest anchor packet from local complete official IGN WFS reads.
No absolute elevations or raw polygons; lattice anchors are authored distribution,
not surveyed tree positions. Preserve source/route hashes and all coverage limits."""
import argparse,base64,hashlib,json,pathlib
import numpy as np
from shapely import contains_xy,make_valid,union_all
from shapely.geometry import box,shape,LineString
p=argparse.ArgumentParser();p.add_argument('--source-root',type=pathlib.Path,required=True);p.add_argument('--route',type=pathlib.Path,default=pathlib.Path('assets/simulated-routes/france.json'));p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
r=a.source_root;m=json.loads((r/'france-forest-cover/manifest.json').read_text(encoding='utf-8'));assert len(m['jobs'])==len(m['planned'])==9 and m['stop'] is None
origin=(954495.8,6459032.305);spacing=16
code={'Forêt fermée de conifères':1,'Forêt fermée de feuillus':2,'Forêt fermée mixte':3,'Bois':4,'Forêt ouverte':5}
def read(f,sha=None):
 raw=f.read_bytes();assert not sha or hashlib.sha256(raw).hexdigest()==sha;v=json.loads(raw);assert v['numberMatched']==v['numberReturned']==len(v['features']);return v['features']
def geom(f):
 g=make_valid(shape(f['geometry']));return g if not g.is_empty else None
route=json.loads(a.route.read_bytes());axes=[]
ids=['sim-marmotte-glandon','sim-marmotte-croix','sim-glandon-north-forward','sim-glandon-north-reverse','sim-huez-classic-rifnel-forward','sim-huez-classic-rifnel-reverse']
for k in ids:
 q=np.frombuffer(base64.b64decode(route['axes'][k]),dtype='<i4').reshape(-1,2)/10
 xy=np.column_stack([origin[0]+q[:,0],origin[1]-q[:,1]])
 axes.append(LineString(xy).simplify(3).buffer(850))
route_cover=union_all(axes)
region_packets=[]
for region,folder in [('glandon','glandon-full-protection'),('huez','huez-far-context-protection')]:
 jobs=[j for j in m['jobs'] if j['region']==region];unique={}
 for j in jobs:
  for f in read(r/'france-forest-cover'/j['file'],j['sha256']):
   key=f['properties']['cleabs'];unique.setdefault(key,f)
 classes={k:[] for k in code.values()}
 for f in unique.values():
  c=code.get(f['properties']['nature']);g=geom(f)
  if c and g is not None:classes[c].append(g)
 # Protection includes mapped hydrography and structures with buffer larger
 # than representative max crown radius. All raw reads were complete.
 pm=json.loads((r/folder/'manifest.json').read_text());assert pm['stop'] is None
 protected={}
 for j in pm['jobs']:
  for f in read(r/folder/j['file'],j['sha256']):
   key=f['properties'].get('cleabs') or f['id'];protected.setdefault(key,f)
 pg=[g.buffer(8) for f in protected.values() if (g:=geom(f)) is not None];guard=union_all(pg)
 if region=='glandon':bounds=[j['bbox'] for j in json.loads((r/'glandon-full-dtm'/'manifest.json').read_text())['jobs']]
 else:bounds=[[936200,6442660,944200,6450660]]
 coverage=union_all([box(*b) for b in bounds]);eligible=coverage.intersection(route_cover)
 minx,miny,maxx,maxy=eligible.bounds
 gx,gz=np.meshgrid(np.arange(np.floor((minx-origin[0])/spacing),np.ceil((maxx-origin[0])/spacing)+1,dtype=np.int32),np.arange(np.floor((origin[1]-maxy)/spacing),np.ceil((origin[1]-miny)/spacing)+1,dtype=np.int32))
 gx=gx.ravel();gz=gz.ravel()
 # Stable bounded jitter around a shared lattice, integer local XY anchors.
 h=(gx.astype(np.int64)*73856093 ^ gz.astype(np.int64)*19349663)&0xffffffff
 x=gx*spacing+((h>>3)%7)-3;z=gz*spacing+((h>>11)%7)-3;e=origin[0]+x;n=origin[1]-z
 safe=contains_xy(eligible,e,n)&~contains_xy(guard,e,n)
 typ=np.zeros(len(x),dtype=np.uint8)
 for c in [5,4,3,2,1]:
  if not classes[c]:continue
  # Interior canopy points only; no invented forest beyond source polygons.
  land=union_all(classes[c]).buffer(-4)
  typ[safe&contains_xy(land,e,n)]=c
 ok=typ>0;assert np.any(ok)
 # Poisson-like jitter lattice, minimum anchor spacing remains 10m.
 rows=np.zeros(int(ok.sum()),dtype=[('x','<i2'),('z','<i2'),('kind','u1')]);rows['x']=x[ok];rows['z']=z[ok];rows['kind']=typ[ok]
 assert np.all(rows['x']==x[ok]) and np.all(rows['z']==z[ok])
 region_packets.append(dict(region=region,bounds=bounds,entries=sum(j['numberMatched'] for j in jobs),uniqueFeatures=len(unique),forestFeatures={str(c):len(classes[c]) for c in classes},protectedUnique=len(protected),anchorCount=len(rows),anchorClasses={str(c):int((rows['kind']==c).sum()) for c in classes},eligibleAreaM2=round(eligible.area,3),anchors=base64.b64encode(rows.tobytes()).decode()))
 print(region,len(rows),region_packets[-1]['anchorClasses'],'unique',len(unique),'protected',len(protected),flush=True)
packet=dict(schema='vride-france-forest-cover-v1',originEPSG2154=origin,latticeStepM=spacing,sourceProduct=m['sourceProduct'],sourceCatalog=m['sourceCatalog'],sourceLicense=m['sourceLicense'],sourceLicenseUrl=m['sourceLicenseUrl'],sourceJobs=m['jobs'],sourceProtectionManifests={k:hashlib.sha256((r/f/'manifest.json').read_bytes()).hexdigest() for k,f in [('glandon','glandon-full-protection'),('huez','huez-far-context-protection')]},routeSourceSHA256=hashlib.sha256(a.route.read_bytes()).hexdigest(),routeFilterIds=ids,sourceAbsoluteElevationImported=False,individualTreesSurveyed=False,classes=code,regions=region_packets)
a.out.write_text('// Derived representative forest anchors: IGN Licence Ouverte 2.0. No surveyed individual tree or source Z.\nexport const FRANCE_FOREST_COVER_SOURCE = '+json.dumps(packet,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
print(a.out.stat().st_size,hashlib.sha256(a.out.read_bytes()).hexdigest(),flush=True)
