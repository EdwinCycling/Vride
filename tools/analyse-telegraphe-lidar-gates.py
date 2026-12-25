#!/usr/bin/env python3
"""Offline review of independently classified public IGN LiDAR bridge crops.
Does not alter source road, generate a deck, certify clearance or activate a ride.
Requires numpy and shapely only for this offline research tool (not product dependencies).
"""
import argparse
import bisect
import hashlib
import json
import math
from pathlib import Path
import numpy as np
from shapely.geometry import LineString, Point

ROAD_HASH='dc21e7c60c998af6360d5ff61a014788caccb08f840fc9a0e823bebb6827894b'
SNAPSHOTS={
 'lidar-metadata.json':'72a14ace06cba2eded01047491e75cedef3a46e4efd577ff348b47d20aca90fe',
 'lidar-bridge-jobs.json':'e081e6c68b00cea7a207aab4376cb9018d4ab6dad8861b82a3ea04364acfa034',
 'summit-toponymie.json':'08b8d66e60a1b376c4d854083c378ee03a681d99cc227695a4941f4011999be5',
 'summit-equipement_de_transport.json':'fa33306f25eceec1774e3298839f531b1849524b9bcaaf64a7224d6a9e7f719c',
 'bridge-structures-construction_lineaire.json':'c9697d89fac8d18d1381b3c78ee539dd415c8febabfb0c14716adf7d15493330',
 'bridge-structures-troncon_hydrographique.json':'5d76214518fa3eb86c5587ddd78e9c17b134fb819922965027facd68ea257612',
 'ign-roads.json':'be87033d9722a138f61af2f88ffc9e48735b4be70fbefe0606b6e5572772acdd',
 'ign-roads-north.json':'e9edff0f784aad52e3874ddf447441d94009036c4a431f6fd30aea175df23ee8',
}
WFS='https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames='
SUFFIX='&outputFormat=application%2Fjson&srsName=EPSG%3A2154&bbox='
BBOX='970160%2C6460640%2C972880%2C6463584%2CEPSG%3A2154'
SUMMIT='970150%2C6461640%2C970550%2C6462020%2CEPSG%3A2154'

def sha(raw):return hashlib.sha256(raw).hexdigest()
def require(c,m):
 if not c:raise ValueError(m)
def read_pinned(folder,name):
 raw=(folder/name).read_bytes();require(sha(raw)==SNAPSHOTS[name],f'source snapshot changed: {name}');return json.loads(raw)
def at(vertices,stations,s):
 i=max(0,min(len(vertices)-2,bisect.bisect_right(stations,s)-1));a,b=vertices[i:i+2];t=(s-a[0])/(b[0]-a[0]);return [a[j]+t*(b[j]-a[j]) for j in range(1,4)]
def z_at_line_xy(coords,point):
 # 2D intersection location only; independently interpolate each source's Z.
 best=None
 for a,b in zip(coords,coords[1:]):
  dx,dy=b[0]-a[0],b[1]-a[1];dd=dx*dx+dy*dy
  if dd==0:continue
  t=max(0,min(1,((point.x-a[0])*dx+(point.y-a[1])*dy)/dd));x=a[0]+t*dx;y=a[1]+t*dy
  result=(math.hypot(point.x-x,point.y-y),a[2]+t*(b[2]-a[2]))
  if best is None or result[0]<best[0]:best=result
 require(best is not None and best[0]<1e-5,'hydro line projection inconsistent');return best[1]
def summary(z,road_z):
 if not len(z):return {'points':0,'p10ZM':None,'medianZM':None,'p90ZM':None,'medianMinusRoadM':None}
 p10,med,p90=[float(a) for a in np.percentile(z,[10,50,90])]
 return {'points':len(z),'p10ZM':p10,'medianZM':med,'p90ZM':p90,'medianMinusRoadM':med-road_z}

def analyse(folder,road_file):
 raw=road_file.read_bytes();require(sha(raw)==ROAD_HASH,'road candidate changed');road=json.loads(raw);v=road['vertices'];ss=[p[0] for p in v]
 meta=read_pinned(folder,'lidar-metadata.json');jobs=read_pinned(folder,'lidar-bridge-jobs.json');require(len(jobs)==5 and meta['numberMatched']==meta['numberReturned']==13,'incomplete LiDAR source index')
 ponts=read_pinned(folder,'bridge-structures-construction_lineaire.json');waters=read_pinned(folder,'bridge-structures-troncon_hydrographique.json');require(ponts['numberMatched']==ponts['numberReturned']==47 and waters['numberMatched']==waters['numberReturned']==62,'incomplete bridge/hydro source')
 source_inputs=[]
 for name,query in [('lidar-metadata.json','IGNF_LIDAR-HD_METADONNEE%3Ametadata'+SUFFIX+BBOX+'&count=30'),('bridge-structures-construction_lineaire.json','BDTOPO_V3%3Aconstruction_lineaire'+SUFFIX+BBOX+'&count=1000'),('bridge-structures-troncon_hydrographique.json','BDTOPO_V3%3Atroncon_hydrographique'+SUFFIX+BBOX+'&count=1000'),('summit-toponymie.json','BDTOPO_V3%3Atoponymie'+SUFFIX+SUMMIT+'&count=100'),('summit-equipement_de_transport.json','BDTOPO_V3%3Aequipement_de_transport'+SUFFIX+SUMMIT+'&count=100')]:
  data=read_pinned(folder,name);source_inputs.append({'file':name,'sha256':SNAPSHOTS[name],'url':WFS+query,'timestamp':data['timeStamp'],'featureCount':data['numberReturned']})
 result=[];worst=None
 for old,j in zip(road['diagnostics']['bridgeGates'],jobs):
  require(old['id'].endswith(j['id']),'bridge crop ID mismatch');p=folder/j['snapshot'];require(sha(p.read_bytes())==j['sha256'],'crop changed')
  with np.load(p,allow_pickle=False) as data:x,y,z,c=[data[k] for k in ('x','y','z','classification')]
  require(len(x)==len(y)==len(z)==len(c)==j['points'] and np.isfinite(x).all() and np.isfinite(y).all() and np.isfinite(z).all(),'invalid LiDAR subset')
  source_classes={str(int(k)):int(n) for k,n in zip(*np.unique(c,return_counts=True))};require(source_classes==j['classes'],'classification count mismatch')
  for t in j['tiles']:
   m=next(f for f in meta['features'] if f['id']==t['indexId']);pp=m['properties'];require(t['url']==pp['url_npl'] and t['verticalDatum']=='IGN69' and t['horizontalDatum']=='LAMB93','tile provenance mismatch')
  edge=next(e for e in road['edges'] if e['id']==old['id']);segment=v[edge['startVertex']:edge['endVertex']+1];xyz=[p[1:] for p in segment];line=LineString([p[:2] for p in xyz])
  matches=[f for f in ponts['features'] if f['properties'].get('nature')=='Pont' and f['geometry']['coordinates'] in (xyz,xyz[::-1])];require(len(matches)==1,'bridge structural source does not match exact road XYZ');bridge=matches[0]
  crossings=[]
  for f in waters['features']:
   coords=f['geometry']['coordinates'];h=LineString([p[:2] for p in coords]);cross=line.intersection(h)
   if cross.geom_type!='Point' or cross.is_empty:continue
   require(f['properties']['nature']=='Ecoulement naturel','unexpected crossing source')
   station=old['fromM']+line.project(cross);road_z=at(v,ss,station)[2];water_z=z_at_line_xy(coords,cross)
   crossings.append({'id':f['id'],'stableId':f['properties']['cleabs'],'stationM':station,'xy':[cross.x,cross.y],'originalRoadZM':road_z,'sourceWaterAxisZM':water_z,'roadMinusWaterAxisM':road_z-water_z,'waterZPrecisionM':f['properties']['precision_altimetrique'],'clearanceVerified':False})
  require(len(crossings)==1,'expected one independent natural water axis crossing')
  samples=[]
  for s in np.linspace(old['fromM'],old['toM'],max(3,math.ceil((old['toM']-old['fromM'])/2)+1)):
   xx,yy,zz=at(v,ss,s);d=np.hypot(x-xx,y-yy);samples.append({'stationM':float(s),'roadZM':zz,'deck':summary(z[(d<=1.5)&(c==17)],zz),'ground':summary(z[(d<=1.5)&(c==2)],zz)})
  approach=[]
  for s in [old['fromM']-8,old['fromM']-6,old['fromM']-4,old['fromM']-2,old['fromM'],old['toM'],old['toM']+2,old['toM']+4,old['toM']+6,old['toM']+8]:
   xx,yy,zz=at(v,ss,s);d=np.hypot(x-xx,y-yy);approach.append({'stationM':float(s),'roadZM':zz,'deck':summary(z[(d<=1.5)&(c==17)],zz),'ground':summary(z[(d<=1.5)&(c==2)],zz)})
  def totals(key):
   a=[p[key] for p in samples if p[key]['points']>0];d=[p['medianMinusRoadM'] for p in a];return {'stationCount':len(samples),'withPoints':len(a),'withAtLeast5Points':sum(p['points']>=5 for p in a),'medianMinusRoadRangeM':[min(d),max(d)] if d else None}
  result.append({'id':old['id'],'fromM':old['fromM'],'toM':old['toM'],'classes':source_classes,'snapshot':j['snapshot'],'snapshotSha256':j['sha256'],'bboxEPSG2154':j['bbox'],'tiles':j['tiles'],'retrievedAtUtc':j['retrievedAtUtc'],'bridgeStructure':{'id':bridge['id'],'stableId':bridge['properties']['cleabs'],'sourceXYZExactlyAgrees':True,'sameProviderPhotogrammetryNotIndependentDeckZ':True},'waterCrossing':crossings[0],'deckSummary':totals('deck'),'groundSummary':totals('ground'),'samples':samples,'transitionObservations':approach,'clearanceVerified':False,'status':'HOLD'})
  if j['id']=='2309859':
   s=5594.323229478725;i=ss.index(s);xx,yy,zz=v[i][1:];d=np.hypot(x-xx,y-yy);a,b=v[i-1],v[i+1];dx,dy=b[1]-a[1],b[2]-a[2];n=math.hypot(dx,dy);right=(-dy/n,dx/n);lateral=[]
   for off in range(-4,5):
    m=np.hypot(x-xx-off*right[0],y-yy-off*right[1])<=.75;lateral.append({'offsetM':off,'ground':summary(z[m&(c==2)],zz)})
   worst={'stationM':s,'sourceRoadZM':zz,'coarseGroundZM':road['terrain']['samples'][i],'deck':summary(z[(d<=1.5)&(c==17)],zz),'ground':summary(z[(d<=1.5)&(c==2)],zz),'groundLateralRadiusM':.75,'groundLateralSamples':lateral,'status':'HOLD-no-road-surface-certification'}
 require(worst is not None,'missing at-grade worst probe')
 topo=read_pinned(folder,'summit-toponymie.json')['features'];equipment=read_pinned(folder,'summit-equipement_de_transport.json')['features'];require(len(topo)==1,'ambiguous pass name');name=topo[0];eq=next(f for f in equipment if f['properties']['cleabs']==name['properties']['cleabs_de_l_objet']);point=Point(name['geometry']['coordinates']);end=v[-1];dist=math.hypot(point.x-end[1],point.y-end[2])
 # Project onto the original last edge including its original remaining vertices beyond our candidate end.
 raw_roads={f['id']:f for n in ('ign-roads.json','ign-roads-north.json') for f in read_pinned(folder,n)['features']};last_edge=road['edges'][-1];coords=raw_roads[last_edge['id']]['geometry']['coordinates'];coords=coords[::-1] if last_edge['reversedFromSource'] else coords;idx=coords.index(end[1:]);tail=[*v];s=end[0]
 for p in coords[idx+1:]:s+=math.hypot(p[0]-tail[-1][1],p[1]-tail[-1][2]);tail.append([s,*p])
 extent=LineString([p[1:3] for p in tail]);nearest=extent.interpolate(extent.project(point));station=extent.project(point)
 return {'schema':'vride.real-road-lidar-gate.v1','status':'source-support-review-no-activation','trainerEligible':False,'sourceRoadUnchanged':True,'roadCandidateSha256':ROAD_HASH,'sourceInputs':source_inputs,'source':{'product':'IGN LiDAR HD classified point clouds, tile edition recorded per crop','license':'Licence Ouverte / Open Licence 2.0','licenseUrl':'https://github.com/etalab/Licence-Ouverte/blob/master/LO.md','catalog':'https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd','classDefinition':'https://geoservices.ign.fr/sites/default/files/2023-10/DC_LiDAR_HD_1-0_PTS.pdf','horizontalDatum':'LAMB93','verticalDatum':'IGN69','query':'COPC range reads, bounded XY, default full detail; class17 bridge deck, class2 ground; no private data'},'samplePolicy':{'stepAtMostM':2,'radiusM':1.5,'noData':'null','interpretation':'Classified measured point statistics, not deck reconstruction, structural clearance or corrected road Z. Source road XY precision 2.5m; LiDAR acquisition and sample offsets can disagree.'},'bridgeGates':result,'nearbyAtGrade':worst,'passName':{'officialToponym':name['properties']['graphie_du_toponyme'],'sourceId':name['id'],'equipmentId':eq['id'],'stableId':eq['properties']['cleabs'],'nature':eq['properties']['nature'],'namedPointXY':[point.x,point.y],'distanceFromHighestRoadVertexM':dist,'nearestRoadStationM':station,'nearestRoadLateralM':point.distance(nearest),'sourcePlanarPrecisionM':eq['properties']['precision_planimetrique'],'sourceZAvailable':False,'fictiveGeometry':eq['properties']['fictif'],'physicalSignVerified':False,'raceFinishVerified':False}}

if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_folder',type=Path);p.add_argument('road_candidate',type=Path);p.add_argument('output_json',type=Path);a=p.parse_args();result=analyse(a.source_folder,a.road_candidate);a.output_json.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8');print(json.dumps([{'id':b['id'],'deck':b['deckSummary'],'ground':b['groundSummary'],'waterAxisGap':b['waterCrossing']['roadMinusWaterAxisM']} for b in result['bridgeGates']],indent=2))
