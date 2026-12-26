import json,pathlib,struct,hashlib,numpy as np,glob,collections
from shapely.geometry import shape,Polygon,Point,LineString
from shapely.ops import transform,unary_union
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225';b=(src/'kurhaus-3dbag-authored-facade-visual-only.glb').read_bytes();n,t=struct.unpack_from('<II',b,12);j=json.loads(b[20:20+n]);binstart=20+n+8;data=b[binstart:];ex=j['nodes'][0]['extras'];o=ex['origin_RD_NAP'];
def acc(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];ct={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']];dim={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];off=v.get('byteOffset',0)+a.get('byteOffset',0);item=np.dtype(ct).itemsize;stride=v.get('byteStride',dim*item);arr=np.ndarray((a['count'],dim),dtype=ct,buffer=data,offset=off,strides=(stride,item));return np.array(arr)
parts=[];geom=[];ground=[]
for p in j['meshes'][0]['primitives']:
 pos=acc(p['attributes']['POSITION']).astype(float);ind=acc(p['indices']).reshape(-1,3);v=pos[ind];v[:,:,0]+=o[0];v[:,:,1]+=o[2];v[:,:,2]=o[1]-v[:,:,2];name=j['materials'][p['material']]['name'];parts.append(dict(material=name,triangles=len(v),bounds=[v.min(axis=(0,1)).tolist(),v.max(axis=(0,1)).tolist()]));geom.append((name,v))
 if 'Ground source cap'in name:ground.extend([Polygon(t[:,[0,2]])for t in v if Polygon(t[:,[0,2]]).area>1e-8])
G=unary_union(ground);bgt=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223/coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform;F=[];hashes={};ids=set();hist=0
for p in bgt.glob('79000_458000-pand-*.json'):
 d=json.load(open(p))
 for f in d['features']:
  props=f['properties'];
  if props.get('bag_pnd')!='0518100000205738':continue
  if props.get('eind_registratie')or props.get('termination_date')or props.get('status')not in ('bestaand',None):hist+=1;continue
  k=props['lokaal_id'];
  if k in ids:continue
  ids.add(k);F.append(transform(rd,shape(f['geometry'])));hashes[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
B=unary_union(F);inter=G.intersection(B).area;U=G.union(B).area;out=dict(status='HOLD Kurhaus visual-only measured footprint comparison',sourceId=ex['source_id'],sourceOriginRDNAP=o,sourceAssetSHA256=hashlib.sha256(b).hexdigest(),sourceSHA256=ex['source_sha256'],sourceInvalidSolid=ex['invalid_source_solid'],actualBGTActiveFootprintAreaM2=B.area,modelGroundCapAreaM2=G.area,footprintOverlapM2=inter,intersectionOverUnion=inter/U if U else None,modelOutsideActiveBGTM2=G.difference(B).area,activeBGTOutsideModelM2=B.difference(G).area,modelGroundCentroidRD=list(G.centroid.coords[0]),BGTCentroidRD=list(B.centroid.coords[0]),centroidSeparationM=G.centroid.distance(B.centroid),sourceActiveBgtIds=sorted(ids),historicalExcluded=hist,sourceBgtSHA256=hashes,materials=parts,clearance=[])
for d in ['northbound','southbound']:
 q=np.load(r/(d+'-runtime-source-audit.npz'));line=LineString(q['xy']);source=LineString(q['sourceLedger'][:,1:3]);dist=[B.distance(line),G.distance(line),B.distance(source),G.distance(source)];out['clearance'].append(dict(direction=d,actualActiveBGTDistanceM=dist[0],modelGroundCapDistanceM=dist[1],sourceActiveBGTDistanceM=dist[2],sourceModelGroundCapDistanceM=dist[3],routeBuffer2mIntersectsBGT=line.buffer(2).intersects(B),routeBuffer2mIntersectsModel=line.buffer(2).intersects(G)))
(r/'kurhaus-active-BGT-ground-alignment-HOLD.json').write_text(json.dumps(out,indent=2));(r/'kurhaus-source-footprints-HOLD.json').write_text(json.dumps(dict(model=G.__geo_interface__,activeBGT=B.__geo_interface__),indent=2));print(json.dumps({k:v for k,v in out.items()if k not in ('materials','sourceBgtSHA256')},indent=2))
