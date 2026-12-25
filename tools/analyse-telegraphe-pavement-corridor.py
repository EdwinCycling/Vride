#!/usr/bin/env python3
"""Review-only ortho-corroborated LiDAR pavement corridor, no source changes or runtime activation."""
import argparse,bisect,hashlib,json,math
from pathlib import Path
import numpy as np
from shapely import contains_xy
from shapely.geometry import Polygon
HASH='dc21e7c60c998af6360d5ff61a014788caccb08f840fc9a0e823bebb6827894b'
JOB_SHA='8df1a597ed137d436dad715b5ff462a03e762a795c29fa8eae7a15bb4cb639f3'
ORTHO_JOB_SHA='b590eefff623c5d81f3cb77837f51bebe3627ab4fb441c97d85fd25423e8e1fc'
# Manually digitised conservative interior pavement region from the observed 2x ortho image,
# not inferred full road width or new road alignment. Raw source pixel size .2m, 2x display .1m.
MASK_DISPLAY_PX=[(90,504),(300,420),(650,264),(770,211),(1050,84),(1050,115),(770,246),(650,298),(300,455),(90,535)]
def sha(raw):return hashlib.sha256(raw).hexdigest()
def pinned(path,digest):
 raw=path.read_bytes()
 if sha(raw)!=digest:raise ValueError(f'changed snapshot: {path.name}')
 return raw
def stat(a,roadz):
 if not len(a):return {'count':0,'medianZM':None,'p10p90SpreadM':None,'deltaM':None}
 lo,m,hi=np.percentile(a,[10,50,90]);return {'count':len(a),'medianZM':float(m),'p10p90SpreadM':float(hi-lo),'deltaM':float(m-roadz)}
def analyse(folder,road):
 r=json.loads(pinned(road,HASH));v=r['vertices'];ss=[p[0] for p in v]
 j=json.loads(pinned(folder/'bridge2-extended-job.json',JOB_SHA));ortho=json.loads(pinned(folder/'ortho-transition-jobs.json',ORTHO_JOB_SHA));pinned(folder/'bridge2-extended-ortho.png',j['orthoSha256']);shadow=next(p for p in ortho if p['name']=='atgrade5594');pinned(folder/'atgrade5594.png',shadow['sha256']);pinned(folder/j['snapshot'],j['sha256'])
 bbox=j['bounds'];mask=[[bbox[0]+x/10,bbox[3]-y/10] for x,y in MASK_DISPLAY_PX];poly=Polygon(mask)
 with np.load(folder/j['snapshot'],allow_pickle=False) as p:x,y,z,c=[p[n] for n in ('x','y','z','classification')]
 inmask=contains_xy(poly,x,y)
 def at(s):
  i=min(len(v)-2,bisect.bisect_right(ss,s)-1);p,q=v[i:i+2];t=(s-p[0])/(q[0]-p[0]);return [p[j]+t*(q[j]-p[j]) for j in range(1,4)]
 rows=[]
 for s in range(340,441,2):
  xx,yy,roadz=at(s);d=np.hypot(x-xx,y-yy);a17=z[(d<=1.5)&(c==17)&inmask];a2=z[(d<=1.5)&(c==2)&inmask];cls=17 if len(a17)>=20 else 2;a=a17 if cls==17 else a2
  chosen=stat(a,roadz)
  if chosen['count']<20 or chosen['p10p90SpreadM']>.3:raise ValueError('insufficient observed paved-corridor support')
  a0,a1=at(s-1),at(s+1);dx,dy=a1[0]-a0[0],a1[1]-a0[1];n=math.hypot(dx,dy);right=(-dy/n,dx/n);lanes=[]
  for off in [-.75,0,.75]:
   lane=z[(np.hypot(x-xx-off*right[0],y-yy-off*right[1])<=.55)&(c==cls)&inmask];lanes.append({'offsetM':off,**stat(lane,roadz)})
  rows.append({'stationM':s,'sourceRoadZM':roadz,'selectedClass':cls,'observedSurfaceZM':chosen['medianZM'],'selected':chosen,'deck':stat(a17,roadz),'groundCorroboratedXY':stat(a2,roadz),'lateral':lanes})
 grades=[100*(b['observedSurfaceZM']-a['observedSurfaceZM'])/(b['stationM']-a['stationM']) for a,b in zip(rows,rows[1:])];g10=[100*(rows[i+5]['observedSurfaceZM']-rows[i]['observedSurfaceZM'])/10 for i in range(len(rows)-5)]
 reliable=[[l['medianZM'] for l in p['lateral'] if l['count']>=5] for p in rows];overlap=[abs(p['deck']['medianZM']-p['groundCorroboratedXY']['medianZM']) for p in rows if p['deck']['count']>=20 and p['groundCorroboratedXY']['count']>=20]
 return {'schema':'vride.real-road-pavement-corridor-review.v1','status':'HOLD-independent-observed-corridor-only','sourceRoadUnchanged':True,'trainerEligible':False,'publicCatalogue':False,'sourceRoadSha256':HASH,'source':{'lidar':j,'orthoProduct':'IGN BD ORTHO, 20cm requested, MNT rectified; acquisition date not independently pinned by this WMS request','orthoCatalog':'https://www.data.gouv.fr/datasets/bd-ortho-r','lidarCatalog':'https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd','licence':'Licence Ouverte / Open Licence 2.0','licenceUrl':'https://github.com/etalab/Licence-Ouverte/blob/master/LO.md','inputPointCount':len(x),'maskPointCount':int(np.count_nonzero(inmask))},'mask':{'status':'manual conservative interior pavement mask, not survey','sourceDisplay2xPixels':MASK_DISPLAY_PX,'epsg2154':mask,'pointRadiusM':1.5,'lateralSampleRadiusM':.55},'samples':rows,'diagnostics':{'minSelectedPointCount':min(p['selected']['count'] for p in rows),'maxSelectedSpreadM':max(p['selected']['p10p90SpreadM'] for p in rows),'adjacentObservedGradeRangePct':[min(grades),max(grades)],'tenMetreObservedGradeRangePct':[min(g10),max(g10)],'bothClassesOverlapCount':len(overlap),'bothClassesMaxMedianDeltaM':max(overlap),'stationsAllThreeLateralCountAtLeast5':sum(len(l)==3 for l in reliable),'maxReliableLateralMedianRangeM':max(max(l)-min(l) for l in reliable if l),'joinStartObservedMinusOriginalM':rows[0]['selected']['deltaM'],'joinEndObservedMinusOriginalM':rows[-1]['selected']['deltaM']},'joinGate':{'passed':False,'reason':'The independently corroborated 100m profile removes the source-only 2m issue inside the corridor but residual differences remain at both endpoints. No full alignment, surveyed pavement-elevation or clearance proof; no arbitrary blend or runtime activation.'},'atGrade5594':{'sourceOrtho':shadow,'status':'HOLD','reason':'Deep shade and vegetation hide asphalt boundaries. Orthophoto cannot independently corroborate paved sample positions; no class2 asphalt Q/A or proposed height.'}}
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_folder',type=Path);p.add_argument('road_candidate',type=Path);p.add_argument('output_json',type=Path);a=p.parse_args();r=analyse(a.source_folder,a.road_candidate);a.output_json.write_text(json.dumps(r,separators=(',',':'))+'\n',encoding='utf8');print(json.dumps(r['diagnostics'],indent=2))
