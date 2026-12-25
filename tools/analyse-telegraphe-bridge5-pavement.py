#!/usr/bin/env python3
"""Bridge5 class2 pavement/approach observations only; no class17 deck or clearance inference."""
import argparse,bisect,hashlib,json,math
from pathlib import Path
import numpy as np
from shapely import contains_xy
from shapely.geometry import Polygon,LineString,Point
ROAD_SHA='dc21e7c60c998af6360d5ff61a014788caccb08f840fc9a0e823bebb6827894b'
GATE_SHA='82c8871d2d07d74572e2eb1769705018003fded8ee50cc738a7a040ba580914a'
JOB_SHA='cf94367a3fee1e14f566035db834504171d0eac6d911dde65918d4c77187f0e0'
ORTHO_SHA='c6f8d9b835e0d0e93b2194a748cd7798ca47d6351a35e0ecf91df8a8ee8bf03a'
HYDRO_SHA='5d76214518fa3eb86c5587ddd78e9c17b134fb819922965027facd68ea257612'
BRIDGE='troncon_de_route.2309936'
# Complementary source orthos, only conservative visibly paved interior.
MASK2022=[(421,45),(414,210),(391,294),(339,344),(305,358),(278,372),(267,387),(282,401),(320,386),(361,370),(418,310),(443,220),(449,45)]
MASK2011_15=[(0,314),(145,367),(216,382),(278,376),(312,359),(350,342),(369,326),(384,345),(362,370),(322,386),(282,401),(216,409),(142,393),(0,340)]
def sha(raw):return hashlib.sha256(raw).hexdigest()
def pinned(path,digest):
 raw=path.read_bytes()
 if sha(raw)!=digest:raise ValueError(f'changed source: {path.name}')
 return raw
def stat(a,source_z=None):
 if len(a)==0:return {'count':0,'p10ZM':None,'medianZM':None,'p90ZM':None,'spreadM':None,'medianMinusRoadM':None}
 lo,m,hi=np.percentile(a,[10,50,90]);return {'count':len(a),'p10ZM':float(lo),'medianZM':float(m),'p90ZM':float(hi),'spreadM':float(hi-lo),'medianMinusRoadM':float(m-source_z) if source_z is not None else None}
def analyse(folder,road_file,gate_file):
 r=json.loads(pinned(road_file,ROAD_SHA));gate=json.loads(pinned(gate_file,GATE_SHA));v=r['vertices'];ss=[p[0] for p in v];b=next(b for b in r['diagnostics']['bridgeGates'] if b['id']==BRIDGE);g=next(b for b in gate['bridgeGates'] if b['id']==BRIDGE);j=json.loads(pinned(folder/'lidar-bridge5-extended-job.json',JOB_SHA));ortho=json.loads(pinned(folder/'bridge5-ortho-jobs.json',ORTHO_SHA));hydro=json.loads(pinned(folder/'bridge-structures-troncon_hydrographique.json',HYDRO_SHA));
 for item in ortho:pinned(folder/item['file'],item['sha256'])
 pinned(folder/j['snapshot'],j['sha256'])
 with np.load(folder/j['snapshot'],allow_pickle=False) as p:x,y,z,c=[p[n] for n in ('x','y','z','classification')]
 classes={str(int(k)):int(n) for k,n in zip(*np.unique(c,return_counts=True))}
 if classes.get('17',0)>0 or classes.get('9',0)>0:raise ValueError('bridge classification changed; review')
 bb=j['bounds'];masks=[[ [bb[0]+x/10,bb[3]-y/10] for x,y in p] for p in (MASK2022,MASK2011_15)];polygons=[Polygon(m) for m in masks];m=contains_xy(polygons[0],x,y)|contains_xy(polygons[1],x,y)
 f=b['fineTerrain'];rw,rh=f['gridWidthHeight'];xmin,ymin,xmax,ymax=f['boundsEPSG2154'];raw=pinned(folder/'fine-2309936.bil32',f['rawSha256']);terrain=np.frombuffer(raw,dtype='<f4').reshape(rh,rw)
 def ground(xx,yy):
  cx=xx-xmin-.5;cy=ymax-yy-.5;ix=math.floor(cx);iy=math.floor(cy);rx=cx-ix;ry=cy-iy
  if not (0<=ix<rw-1 and 0<=iy<rh-1):return None
  return float((terrain[iy,ix]*(1-rx)+terrain[iy,ix+1]*rx)*(1-ry)+(terrain[iy+1,ix]*(1-rx)+terrain[iy+1,ix+1]*rx)*ry)
 def at(s):
  i=min(len(v)-2,bisect.bisect_right(ss,s)-1);p,q=v[i:i+2];t=(s-p[0])/(q[0]-p[0]);return [p[j]+t*(q[j]-p[j]) for j in range(1,4)]
 observations=[]
 for s in range(10202,10241,2):
  xx,yy,zz=at(s);a=z[(np.hypot(x-xx,y-yy)<=1.5)&(c==2)&m];ob=stat(a,zz);fine=ground(xx,yy)
  if ob['count']<20 or ob['spreadM']>.3:raise ValueError('insufficient corroborated pavement class2 observation')
  observations.append({'stationM':s,'sourceXY':[xx,yy],'sourceRoadZM':zz,'class2InVisiblePavementMask':ob,'fineMntZM':fine,'fineMntMinusSourceM':fine-zz if fine is not None else None,'withinMappedBridge':b['fromM']<=s<=b['toM'],'notCertifiedDeck':True})
 grade=[100*(b['class2InVisiblePavementMask']['medianZM']-a['class2InVisiblePavementMask']['medianZM'])/(b['stationM']-a['stationM']) for a,b in zip(observations,observations[1:])]
 bridge_rows=[p for p in observations if p['withinMappedBridge']];res=[p['class2InVisiblePavementMask']['medianMinusRoadM'] for p in bridge_rows]
 water=g['waterCrossing'];hf=next(f for f in hydro['features'] if f['id']==water['id']);hline=LineString([p[:2] for p in hf['geometry']['coordinates']]);cross=Point(water['xy']);hs=hline.project(cross);channel=[]
 for off in range(-14,15,2):
  if not 0<=hs+off<=hline.length:continue
  q=hline.interpolate(hs+off);mask=np.hypot(x-q.x,y-q.y)<=1.5;channel.append({'offsetAlongSourceHydroAxisM':off,'xy':[q.x,q.y],'groundClass2':stat(z[mask&(c==2)]),'fineMntZM':ground(q.x,q.y)})
 crossrow=next(p for p in channel if p['offsetAlongSourceHydroAxisM']==0);nearLower=next(p for p in channel if p['offsetAlongSourceHydroAxisM']==6)
 return {'schema':'vride.real-road-bridge-pavement-observation.v1','status':'HOLD-no-class17-deck-certification','bridgeId':BRIDGE,'fromM':b['fromM'],'toM':b['toM'],'sourceRoadSha256':ROAD_SHA,'sourceGateSha256':GATE_SHA,'sourceRoadUnchanged':True,'publicCatalogue':False,'trainerEligible':False,'contactCertified':False,'measuredContactSurfaceEligible':False,'localVisualMarkersEligible':True,'sources':{'lidarCrop':j,'orthoSnapshots':ortho,'fineMnt':f,'hydroSourceSha256':HYDRO_SHA,'licence':'IGN BD TOPO, LiDAR HD, BD ORTHO — Licence Ouverte / Open Licence 2.0'},'sourceMasks':{'review':'Complementary visible pavement on 2022 and 2011–15 orthos; conservative manually digitized interior, not surveyed footprint/underdeck. Current 2024 true-ortho partial shade.','mask2022Display2xPixels':MASK2022,'mask2011_15Display2xPixels':MASK2011_15,'maskEPSG2154':masks},'classesInExtendedCrop':classes,'pointCount':len(x),'pavementObservations':observations,'observedPavementIntervalM':[observations[0]['stationM'],observations[-1]['stationM']],'observedLocalSlopeRangePct':[min(grade),max(grade)],'bridgeClass2MedianMinusSourceRangeM':[min(res),max(res)],'minimumClass2ObservationCount':min(p['class2InVisiblePavementMask']['count'] for p in observations),'maximumClass2SpreadM':max(p['class2InVisiblePavementMask']['spreadM'] for p in observations),'sourceWaterCrossing':water,'separateChannelObservations':channel,'lowerContext':{'crossingClass2MedianZM':crossrow['groundClass2']['medianZM'],'nearbyHydro6mGroundMedianZM':nearLower['groundClass2']['medianZM'],'topMinusNearbyChannelGroundM':crossrow['groundClass2']['medianZM']-nearLower['groundClass2']['medianZM'],'verticalClearanceM':None,'clearanceVerified':False},'decision':'Visible roadway corroborates class2 surface observation near original road, but absence of deck class17 means no actual structural/deck certification. Nearby lower channel not underdeck clearance. No source correction, no inferred culvert, no terrain merge. Native contact/structure remains HOLD.'}
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_folder',type=Path);p.add_argument('road_candidate',type=Path);p.add_argument('gate_report',type=Path);p.add_argument('output_json',type=Path);a=p.parse_args();r=analyse(a.source_folder,a.road_candidate,a.gate_report);a.output_json.write_text(json.dumps(r,separators=(',',':'))+'\n',encoding='utf8');print(json.dumps({k:r[k] for k in ('pointCount','classesInExtendedCrop','observedPavementIntervalM','observedLocalSlopeRangePct','bridgeClass2MedianMinusSourceRangeM','lowerContext')},indent=2))
