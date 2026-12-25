#!/usr/bin/env python3
"""Independent bridge4 partial classified deck and separate channel observations, HOLD only."""
import argparse,bisect,hashlib,json,math
from pathlib import Path
import numpy as np
from shapely import points,line_locate_point,distance
from shapely.geometry import LineString,Point
ROAD_SHA='dc21e7c60c998af6360d5ff61a014788caccb08f840fc9a0e823bebb6827894b'
GATE_SHA='82c8871d2d07d74572e2eb1769705018003fded8ee50cc738a7a040ba580914a'
LIDAR_SHA='b2a49ba0116d55640b8f837b300caadf740a57a515b4ea54f2aafdfcb06e455a'
HYDRO_SHA='5d76214518fa3eb86c5587ddd78e9c17b134fb819922965027facd68ea257612'
ORTHO_SHA='7700ce7cf7dfbc3cac097e8837ad2f9d31873c19912c271a772252e3542541d3'
BRIDGE='troncon_de_route.2309859'
def sha(raw):return hashlib.sha256(raw).hexdigest()
def pinned(path,digest):
 raw=path.read_bytes()
 if sha(raw)!=digest:raise ValueError(f'changed source: {path.name}')
 return raw
def stat(a,source_z=None):
 if not len(a):return {'count':0,'p10ZM':None,'medianZM':None,'p90ZM':None,'spreadM':None,'medianMinusRoadM':None}
 lo,m,hi=np.percentile(a,[10,50,90]);return {'count':len(a),'p10ZM':float(lo),'medianZM':float(m),'p90ZM':float(hi),'spreadM':float(hi-lo),'medianMinusRoadM':float(m-source_z) if source_z is not None else None}
def analyse(folder,road_file,gate_file):
 r=json.loads(pinned(road_file,ROAD_SHA));gate=json.loads(pinned(gate_file,GATE_SHA));v=r['vertices'];ss=[p[0] for p in v];b=next(b for b in r['diagnostics']['bridgeGates'] if b['id']==BRIDGE);g=next(b for b in gate['bridgeGates'] if b['id']==BRIDGE)
 j=json.loads(pinned(folder/'lidar-5594-intensity-job.json',LIDAR_SHA));pinned(folder/j['snapshot'],j['sha256']);pinned(folder/'atgrade5594-ortho-alt-8.png',ORTHO_SHA);hydro=json.loads(pinned(folder/'bridge-structures-troncon_hydrographique.json',HYDRO_SHA))
 with np.load(folder/j['snapshot'],allow_pickle=False) as p:x,y,z,c=[p[n] for n in ('x','y','z','classification')]
 f=b['fineTerrain'];rw,rh=f['gridWidthHeight'];xmin,ymin,xmax,ymax=f['boundsEPSG2154'];raw=pinned(folder/'fine-2309859.bil32',f['rawSha256']);terrain=np.frombuffer(raw,dtype='<f4').reshape(rh,rw)
 if not np.isfinite(terrain).all():raise ValueError('invalid measured raster')
 def ground(xx,yy):
  cx=xx-xmin-.5;cy=ymax-yy-.5;ix=math.floor(cx);iy=math.floor(cy);rx=cx-ix;ry=cy-iy
  if not (0<=ix<rw-1 and 0<=iy<rh-1):return None
  return float((terrain[iy,ix]*(1-rx)+terrain[iy,ix+1]*rx)*(1-ry)+(terrain[iy+1,ix]*(1-rx)+terrain[iy+1,ix+1]*rx)*ry)
 def at(s):
  i=min(len(v)-2,bisect.bisect_right(ss,s)-1);p,q=v[i:i+2];t=(s-p[0])/(q[0]-p[0]);return [p[j]+t*(q[j]-p[j]) for j in range(1,4)]
 def obs(s):
  xx,yy,zz=at(s);m=np.hypot(x-xx,y-yy)<=1.5;deck=stat(z[m&(c==17)],zz);gnd=stat(z[m&(c==2)],zz);fine=ground(xx,yy)
  return {'stationM':float(s),'sourceXY':[xx,yy],'sourceRoadZM':zz,'deckClass17':deck,'groundClass2':gnd,'fineMntZM':fine,'fineMntMinusSourceM':fine-zz if fine is not None else None,'deckTopMinusFineMntM':deck['medianZM']-fine if deck['medianZM'] is not None and fine is not None else None,'clearanceVerified':False}
 stations=np.linspace(b['fromM'],b['toM'],math.ceil((b['toM']-b['fromM'])/1)+1);rows=[obs(s) for s in stations];qualified=[p for p in rows if p['deckClass17']['count']>=20 and p['deckClass17']['spreadM']<=.3]
 if len(qualified)!=7:raise ValueError('partial deck evidence changed')
 approach=[obs(s) for s in [b['fromM']-8,b['fromM']-6,b['fromM']-4,b['fromM']-2,b['fromM'],b['toM'],b['toM']+2,b['toM']+4,b['toM']+6,b['toM']+8]]
 # Actual class17 footprint station projection; nearest original axis projection is diagnostic only.
 selected=[p for p in v if 5530<=p[0]<=5620];line=LineString([p[1:3] for p in selected]);start=selected[0][0];pp=points(x[c==17],y[c==17]);loc=line_locate_point(line,pp)+start;lat=distance(line,pp)
 foot={'cropClass17Count':len(loc),'sourceStationRangeM':[float(np.min(loc)),float(np.max(loc))],'sourceAxisMedianLateralM':float(np.median(lat)),'withinSourceHalfWidthCount':int(np.count_nonzero(lat<=2.75)),'pastOriginalWaterCrossingCount':int(np.count_nonzero(loc>=g['waterCrossing']['stationM']))}
 # Source hydro axis independently sampled upstream/downstream. Never equate nearby lower class2 to actual under-deck clearance.
 water=g['waterCrossing'];hf=next(f for f in hydro['features'] if f['id']==water['id']);hline=LineString([p[:2] for p in hf['geometry']['coordinates']]);cross=Point(water['xy']);hs=hline.project(cross);channel=[]
 for off in range(-16,17,2):
  if not 0<=hs+off<=hline.length:continue
  q=hline.interpolate(hs+off);m=np.hypot(x-q.x,y-q.y)<=1.5;channel.append({'offsetAlongSourceHydroAxisM':off,'xy':[q.x,q.y],'groundClass2':stat(z[m&(c==2)]),'deckClass17':stat(z[m&(c==17)]),'waterClass9':stat(z[m&(c==9)]),'fineMntZM':ground(q.x,q.y)})
 crossrow=next(p for p in channel if p['offsetAlongSourceHydroAxisM']==0);nearLower=next(p for p in channel if p['offsetAlongSourceHydroAxisM']==8)
 return {'schema':'vride.real-road-partial-deck-review.v1','status':'HOLD-partial-class17-only','sourceRoadUnchanged':True,'publicCatalogue':False,'trainerEligible':False,'measuredContactSurfaceEligible':False,'localVisualMarkersEligible':True,'bridgeId':BRIDGE,'fromM':b['fromM'],'toM':b['toM'],'sourceRoadSha256':ROAD_SHA,'sourceGateSha256':GATE_SHA,'sources':{'lidarCrop':j,'fineMnt':f,'hydroSourceSha256':HYDRO_SHA,'ortho2022Sha256':ORTHO_SHA,'orthoReview':'2022 public ortho, gamma-only display: visible pavement/rail on first half; rest obscured by shade. Class17 footprint lies before original water crossing; no exact lower channel visible.','licence':'IGN BD TOPO, LiDAR HD, BD ORTHO — Licence Ouverte / Open Licence 2.0'},'measuredDeckFootprint':foot,'allStationObservations':rows,'partialDeckObservations':qualified,'partialDeckIntervalM':[qualified[0]['stationM'],qualified[-1]['stationM']],'approachObservationsNoCorrection':approach,'separateChannelObservations':channel,'sourceWaterCrossing':water,'lowerContext':{'crossingDeckMedianZM':crossrow['deckClass17']['medianZM'],'crossingGroundMedianZM':crossrow['groundClass2']['medianZM'],'nearbyHydro8mGroundMedianZM':nearLower['groundClass2']['medianZM'],'topMinusNearbyChannelGroundM':crossrow['deckClass17']['medianZM']-nearLower['groundClass2']['medianZM'],'verticalClearanceM':None,'clearanceVerified':False,'reason':'No lower return is certified below the deck at the crossing. Nearby lower ground on hydro axis is horizontally displaced, not clearance; top classification does not locate underside.'},'decision':'Original road Z is below observed deck by 1.45–1.80m over partial class17 interval only. No fill for second half, no class2 as deck, no approach ramp, no terrain merge. Native contact/clearance held. Local visual markers only at measured classified deck samples.'}
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_folder',type=Path);p.add_argument('road_candidate',type=Path);p.add_argument('gate_report',type=Path);p.add_argument('output_json',type=Path);a=p.parse_args();r=analyse(a.source_folder,a.road_candidate,a.gate_report);a.output_json.write_text(json.dumps(r,separators=(',',':'))+'\n',encoding='utf8');print(json.dumps({'partial':r['partialDeckIntervalM'],'footprint':r['measuredDeckFootprint'],'lower':r['lowerContext']},indent=2))
