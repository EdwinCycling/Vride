import json,pathlib,hashlib,numpy as np,xml.etree.ElementTree as ET,collections,csv
from shapely.geometry import LineString,Point
from shapely.strtree import STRtree
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225';f=src/'lf-kustroute-full-13690049-private.osm';root=ET.parse(f).getroot();rd=Transformer.from_crs(4326,28992,always_xy=True).transform;nodes={x.attrib['id']:rd(float(x.attrib['lon']),float(x.attrib['lat']))for x in root.findall('node')};relation=root.find('relation');members={x.attrib['ref']:x.attrib.get('role','')for x in relation.findall('member')if x.attrib['type']=='way'};ways=[];geometry=[]
for w in root.findall('way'):
 wid=w.attrib['id'];
 if wid not in members:continue
 nd=[n.attrib['ref']for n in w.findall('nd')];coords=[nodes[x]for x in nd if x in nodes];
 if len(coords)<2:continue
 tags={x.attrib['k']:x.attrib['v']for x in w.findall('tag')};sel={k:v for k,v in tags.items()if k in ('highway','name','bicycle','horse','foot','access','surface','sac_scale','segregated','oneway','oneway:bicycle','bicycle:conditional','access:conditional','cycleway','smoothness','width','motor_vehicle','barrier','designation')or k.startswith('bicycle:')or k.startswith('access:')};ways.append(dict(id=wid,relationRole=members[wid],tags=sel,lengthM=LineString(coords).length));geometry.append(LineString(coords));
tree=STRtree(geometry);out=[]
for dire in ['northbound','southbound']:
 a=json.load(open(r/(dire+'-full-bgt-active-alignment.json')));bad=[x for x in a if x['sourceClass']=='horse-or-foot-only'];result=[]
 for x in bad:
  xy=x['sourceRD'];p=Point(*xy);i=int(tree.nearest(p));m=ways[i];result.append(dict(station=x['station'],sourceStation=x['sourceStation'],sourceRD=xy,osmWayId=m['id'],osmWayDistanceM=geometry[i].distance(p),osmTags=m['tags'],relationRole=m['relationRole']))
 print(dire,'count',len(result),'distance',np.percentile([x['osmWayDistanceM'] for x in result],[0,50,95,100]),'ways',collections.Counter(x['osmWayId']for x in result));print('tags',[(wid,next(x['osmTags']for x in result if x['osmWayId']==wid))for wid in sorted(set(x['osmWayId']for x in result))]);out.append(dict(direction=dire,rows=result))
# Existing trimmed NWB FP candidate on exact source geometry, compare OSM relation distance for every original 1m candidate row.
previous=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';p=previous/'coast-meijendel-v14-trimmed-native-AHN6-1m.csv';q=list(csv.DictReader(open(p)));ds=[];ws=[]
for x in q:
 xy=[float(x['RD_x_m']),float(x['RD_y_m'])];pt=Point(*xy);i=int(tree.nearest(pt));ds.append(geometry[i].distance(pt));ws.append(ways[i]['id'])
print('NWB FP candidate rows',len(q),'OSM distance p50/p95/max',np.percentile(ds,[50,95,100]),'ways',collections.Counter(ws));
(r/'meijendel-active-horse-vs-osm-LF-route-audit-HOLD.json').write_text(json.dumps(dict(status='HOLD conflicting official surface classification vs mapped cycling relation; access not certified',sourceOSMSHA256=hashlib.sha256(f.read_bytes()).hexdigest(),relationId=relation.attrib['id'],relationTags={x.attrib['k']:x.attrib['v']for x in relation.findall('tag')},sourceExistingNWBTrimmedSHA256=hashlib.sha256(p.read_bytes()).hexdigest(),trimmedNWBFPRowCount=len(q),trimmedNWBFPDistanceOSM=[float(v)for v in np.percentile(ds,[50,95,100])],matchedWays=[w for w in ways if w['id']in set(ws)],directions=out),indent=2))
