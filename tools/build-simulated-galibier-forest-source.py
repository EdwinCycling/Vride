"""Compact Galibier/Telegraphe source forest anchors and known-ownership mask.
Use complete official IGN BD TOPO V3 WFS reads from a local source manifest.
No raw polygons, source elevation, individual survey trees or account data.
"""
import argparse,base64,hashlib,json,pathlib,collections
import numpy as np
from shapely import contains_xy,make_valid,union_all
from shapely.geometry import box,shape,LineString
p=argparse.ArgumentParser();p.add_argument('--source-root',type=pathlib.Path,required=True);p.add_argument('--route',type=pathlib.Path,default=pathlib.Path('assets/simulated-routes/france.json'));p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
m=json.loads((a.source_root/'manifest.json').read_bytes());assert len(m['jobs'])==len(m['boxes'])*6;origin=tuple(m['originEPSG2154']);assert origin==(954495.8,6459032.305)
code={'For\u00eat ferm\u00e9e de conif\u00e8res':1,'For\u00eat ferm\u00e9e de feuillus':2,'For\u00eat ferm\u00e9e mixte':3,'Bois':4,'For\u00eat ouverte':5}
features=collections.defaultdict(dict)
for j in m['jobs']:
 raw=(a.source_root/j['file']).read_bytes();assert hashlib.sha256(raw).hexdigest()==j['sha256'];v=json.loads(raw);assert v['numberMatched']==v['numberReturned']==len(v['features'])==j['numberMatched']
 for f in v['features']:features[j['type']].setdefault(f['properties'].get('cleabs') or f['id'],f)
def geom(f):
 g=make_valid(shape(f['geometry']));return None if g.is_empty else g
classes={k:[] for k in code.values()}
for f in features['zone_de_vegetation'].values():
 c=code.get(f['properties']['nature']);g=geom(f)
 if c and g is not None:classes[c].append(g)
protected=[]
for typ,entries in features.items():
 if typ=='zone_de_vegetation':continue
 for f in entries.values():
  g=geom(f)
  if g is None:continue
  # Complete mapped roads/buildings/hydro/linear objects; conservative 8m
  # source mask plus road width when available, independent runtime crown guard.
  width=f['properties'].get('largeur');w=8
  if typ=='troncon_de_route' and isinstance(width,(int,float)):w=max(w,width*.5+6)
  protected.append(g.buffer(w))
route=json.loads(a.route.read_bytes());ids=[k for k in route['axes'] if ('galibier' in k or 'telegraphe' in k) and k.startswith('sim-')];assert len(ids)==4;axes=[]
for k in ids:
 q=np.frombuffer(base64.b64decode(route['axes'][k]),dtype='<i4').reshape(-1,2)/10;xy=np.column_stack([origin[0]+q[:,0],origin[1]-q[:,1]]);axes.append(LineString(xy).simplify(3).buffer(850))
route_cover=union_all(axes);coverage=union_all([box(*b) for b in m['boxes']]);eligible=route_cover.intersection(coverage);guard=union_all(protected)
minx,miny,maxx,maxy=eligible.bounds;spacing=16
# Same world lattice as existing source owners, integer jitter, source root positions stable across route directions.
gx,gz=np.meshgrid(np.arange(np.floor((minx-origin[0])/spacing),np.ceil((maxx-origin[0])/spacing)+1,dtype=np.int32),np.arange(np.floor((origin[1]-maxy)/spacing),np.ceil((origin[1]-miny)/spacing)+1,dtype=np.int32));gx=gx.ravel();gz=gz.ravel();h=(gx.astype(np.int64)*73856093 ^ gz.astype(np.int64)*19349663)&0xffffffff;x=gx*spacing+((h>>3)%7)-3;z=gz*spacing+((h>>11)%7)-3;e=origin[0]+x;n=origin[1]-z
safe=contains_xy(eligible,e,n)&~contains_xy(guard,e,n);kind=np.zeros(len(x),dtype=np.uint8)
for c in [5,4,3,2,1]:
 if not classes[c]:continue
 land=union_all(classes[c]).buffer(-4)
 kind[safe&contains_xy(land,e,n)]=c
ok=kind>0;assert np.any(ok);rows=np.zeros(int(ok.sum()),dtype=[('x','<i2'),('z','<i2'),('kind','u1')]);rows['x']=x[ok];rows['z']=z[ok];rows['kind']=kind[ok];assert np.all(rows['x']==x[ok]) and np.all(rows['z']==z[ok]);assert not np.any(contains_xy(guard,origin[0]+rows['x'],origin[1]-rows['z']))
# Full known cells only, conservative shrink by half cell diagonal. Unknown
# hole at bbox edges does NOT claim ownership or suppress old generic trees.
step=32;x0=int(np.floor((minx-origin[0])/step)*step);z0=int(np.floor((origin[1]-maxy)/step)*step);nx=int(np.ceil((maxx-origin[0]-x0)/step));nz=int(np.ceil((origin[1]-miny-z0)/step));gx,gz=np.meshgrid(x0+(np.arange(nx)+.5)*step,z0+(np.arange(nz)+.5)*step);known=contains_xy(eligible.buffer(-step*2**.5/2),origin[0]+gx.ravel(),origin[1]-gz.ravel());bits=np.packbits(known,bitorder='little')
packet=dict(schema='vride-galibier-forest-cover-v1',region='galibier',bounds=m['boxes'],originEPSG2154=origin,latticeStepM=spacing,sourceProduct=m['sourceProduct'],sourceCatalog=m['sourceCatalog'],sourceLicense=m['sourceLicense'],sourceLicenseUrl=m['sourceLicenseUrl'],sourceJobs=m['jobs'],routeSourceSHA256=hashlib.sha256(a.route.read_bytes()).hexdigest(),routeFilterIds=ids,sourceAbsoluteElevationImported=False,individualTreesSurveyed=False,sourceHeightSpeciesAvailable=False,classes=code,uniqueFeatures={k:len(v) for k,v in features.items()},forestFeatures={str(c):len(classes[c]) for c in classes},anchorCount=len(rows),anchorClasses={str(c):int((rows['kind']==c).sum()) for c in classes},eligibleAreaM2=round(eligible.area,3),sourceCoverageRatio=round(eligible.area/route_cover.area,6),anchors=base64.b64encode(rows.tobytes()).decode(),ownership=dict(x0=x0,z0=z0,step=step,nx=nx,nz=nz,knownCells=int(known.sum()),bits=base64.b64encode(bits.tobytes()).decode()))
a.out.write_text('// IGN Licence Ouverte 2.0 reduced forest class anchors/complete-read ownership. No individual survey or source Z.\nexport const GALIBIER_FOREST_COVER_SOURCE = '+json.dumps(packet,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8');print(json.dumps({k:v for k,v in packet.items() if k not in ['anchors','sourceJobs','ownership']},ensure_ascii=False));print('ownership',int(known.sum()),'bytes',a.out.stat().st_size,hashlib.sha256(a.out.read_bytes()).hexdigest(),flush=True)
