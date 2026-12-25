#!/usr/bin/env python3
"""Independent 5594m alignment cross-check only. IGN route stays immutable; OSM source offered separately."""
import argparse,hashlib,json,math
from pathlib import Path
from xml.etree import ElementTree as ET
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString,Point
ROAD_SHA='dc21e7c60c998af6360d5ff61a014788caccb08f840fc9a0e823bebb6827894b'
OSM_SHA='99c88f07cde840ec3f2b26d9726d149b410623e693fa299c640f4d78c3e10f76'
ORTHO_SHA='1ba77f46203ba561e5ed6f1f2c5c7ae9447a0f3c588dabf8a7f87a25fc6b470b'
LIDAR_SHA='b2a49ba0116d55640b8f837b300caadf740a57a515b4ea54f2aafdfcb06e455a'
def sha(raw):return hashlib.sha256(raw).hexdigest()
def pinned(p,h):
 raw=p.read_bytes()
 if sha(raw)!=h:raise ValueError(f'changed source: {p.name}')
 return raw
def analyse(folder,road):
 r=json.loads(pinned(road,ROAD_SHA));v=r['vertices'];s=5594.323229478725;i=next(i for i,p in enumerate(v) if p[0]==s);a,b=v[i-1],v[i+1];x,y,z=v[i][1:];dx,dy=b[1]-a[1],b[2]-a[2];n=math.hypot(dx,dy);inside=(-dy/n,dx/n)
 ortho=json.loads(pinned(folder/'atgrade5594-alternate-ortho.json',ORTHO_SHA))
 for item in ortho:pinned(folder/item['file'],item['sha256'])
 j=json.loads(pinned(folder/'lidar-5594-intensity-job.json',LIDAR_SHA));pinned(folder/j['snapshot'],j['sha256']);
 with np.load(folder/j['snapshot'],allow_pickle=False) as data:X,Y,Z,C,I=[data[k] for k in ('x','y','z','classification','intensity')]
 root=ET.fromstring(pinned(folder/'atgrade5594-osm-map.xml',OSM_SHA));nodes={n.attrib['id']:(float(n.attrib['lon']),float(n.attrib['lat'])) for n in root.findall('node')};tr=Transformer.from_crs(4326,2154,always_xy=True);p=Point(x,y);roads=[]
 for w in root.findall('way'):
  tags={t.attrib['k']:t.attrib['v'] for t in w.findall('tag')}
  if 'highway' not in tags or tags.get('ref') not in ('D 902','D902'):continue
  refs=[nd.attrib['ref'] for nd in w.findall('nd')];coords=[tr.transform(*nodes[n]) for n in refs];line=LineString(coords);nearest=line.interpolate(line.project(p));roads.append((p.distance(nearest),w,tags,refs,nearest))
 nearest=min(roads,key=lambda x:x[0]);dist,w,tags,refs,pt=nearest
 if w.attrib['id']!='159410310' or tags.get('surface')!='asphalt':raise ValueError('OSM alignment source changed')
 # ODbL source offer, selected independent public way only; omit contributor account metadata.
 offer={'schema':'independent-osm-odbl-source-offer.v1','attribution':'© OpenStreetMap contributors','license':'ODbL 1.0','licenseUrl':'https://opendatacommons.org/licenses/odbl/1-0/','copyrightUrl':'https://www.openstreetmap.org/copyright','sourceUrl':'https://api.openstreetmap.org/api/0.6/map?bbox=6.4561,45.2007,6.4575,45.2018','snapshotSha256':OSM_SHA,'retrievedAtUtc':'2026-12-25T07:57:40Z','wayId':w.attrib['id'],'wayVersion':w.attrib.get('version'),'sourceWayUrl':'https://www.openstreetmap.org/way/159410310','tags':{k:tags[k] for k in ('highway','ref','surface')},'nodes':[{'id':n,'longitude':nodes[n][0],'latitude':nodes[n][1]} for n in refs],'use':'Separate ODbL public source extract for independent diagnostic comparison. Not substituted into the IGN road candidate.'}
 def sample(xx,yy,radius):
  mask=(np.hypot(X-xx,Y-yy)<=radius)&(C==2);a=Z[mask];b=I[mask]
  if not len(a):return {'class2Points':0,'p10ZM':None,'medianZM':None,'p90ZM':None,'medianMinusOriginalM':None,'rawIntensityMedian':None}
  lo,m,hi=np.percentile(a,[10,50,90]);return {'class2Points':len(a),'p10ZM':float(lo),'medianZM':float(m),'p90ZM':float(hi),'medianMinusOriginalM':float(m-z),'rawIntensityMedian':float(np.median(b))}
 lateral=[{'offsetM':off,**sample(x+off*inside[0],y+off*inside[1],.75)} for off in range(-10,11)]
 result={'schema':'vride.real-road-alignment-crosscheck.v1','status':'HOLD-no-certified-asphalt-height','sourceRoadUnchanged':True,'trainerEligible':False,'publicCatalogue':False,'sourceRoadSha256':ROAD_SHA,'sourceStationM':s,'sourceRoadZM':z,'sourceXY':[x,y], 'independentIGN':{'orthoSnapshots':ortho,'lidarCrop':j,'pointCount':len(X),'class2PointCount':int(np.count_nonzero(C==2)),'pointIntensityInterpretation':'Relative class2 intensity and planar band suggest roadway, not a calibrated asphalt classifier; orthophoto on exact point remains shadow-obscured.','originalAxisSamples':sample(x,y,1.5),'lateralRadiusM':.75,'lateralSamples':lateral},'independentOSM':{'sourceOffer':'osm-5594/way-159410310-source.json','wayId':w.attrib['id'],'publicAsphaltTag':tags['surface'],'nearestDistanceM':dist,'nearestXY':list(pt.coords[0]),'samplesAtIndependentAxis':{str(rad):sample(pt.x,pt.y,rad) for rad in (.75,1.5,2.5)},'warning':'ODbL independent XY source only. The asphalt tag does not establish Z or exact surface; OSM geometry is not included in IGN road axis.'},'decision':'Multiple orthophoto dates and classified intensity/planarity corroborate a road-shaped corridor; independent OSM axis offset within IGN stated 2.5m planimetry still yields about +3.2m LiDAR class2 residual. Do not silently move source road or claim exact asphalt/deck. No proposed road elevation correction. Keep explicit local QA HOLD.'}
 return result,offer
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_folder',type=Path);p.add_argument('road_candidate',type=Path);p.add_argument('output_json',type=Path);p.add_argument('osm_source_offer',type=Path);a=p.parse_args();r,o=analyse(a.source_folder,a.road_candidate);a.output_json.write_text(json.dumps(r,separators=(',',':'))+'\n',encoding='utf8');a.osm_source_offer.write_text(json.dumps(o,separators=(',',':'))+'\n',encoding='utf8');print(json.dumps(r['independentOSM'],indent=2))
