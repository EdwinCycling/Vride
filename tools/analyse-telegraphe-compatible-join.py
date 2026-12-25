#!/usr/bin/env python3
"""Extend ortho-corroborated measured profile to source-compatible endpoints, review only."""
import argparse,bisect,hashlib,json,math
from pathlib import Path
import numpy as np
from shapely import contains_xy
from shapely.geometry import Polygon
ROAD_SHA='dc21e7c60c998af6360d5ff61a014788caccb08f840fc9a0e823bebb6827894b'
CENTRAL_SHA='455678ced7023736f52e11a20c2dc42360df4c41d6d686e4191e930ec1585d54'
JOB_SHA='59aab8659426aa87ae233cf7824e564cdd337ed783b47f8c0b1fe9fd2bdd47c7'
MASKS={'pre':[(0,805),(385,630),(529,553),(673,450),(772,356),(851,230),(945,75),(972,20),(980,35),(955,100),(865,265),(786,389),(687,480),(542,584),(398,662),(0,830)],'post':[(650,878),(480,950),(395,973),(340,971),(314,958),(283,946),(235,897),(199,813),(194,695),(200,600),(212,450),(222,350),(216,245),(193,152),(166,164),(192,252),(196,350),(186,450),(174,600),(168,693),(172,819),(209,913),(268,968),(301,983),(338,999),(395,1001),(492,977),(650,906)]}
def sha(raw):return hashlib.sha256(raw).hexdigest()
def pinned(p,h):
 raw=p.read_bytes()
 if sha(raw)!=h:raise ValueError(f'changed source: {p.name}')
 return raw
def stat(a,roadz):
 if len(a)==0:return {'count':0,'medianZM':None,'p10p90SpreadM':None,'deltaM':None}
 lo,m,hi=np.percentile(a,[10,50,90]);return {'count':len(a),'medianZM':float(m),'p10p90SpreadM':float(hi-lo),'deltaM':float(m-roadz)}
def analyse(folder,road,central):
 r=json.loads(pinned(road,ROAD_SHA));v=r['vertices'];ss=[p[0] for p in v];jobs=json.loads(pinned(folder/'bridge2-join-jobs.json',JOB_SHA));central=json.loads(pinned(central,CENTRAL_SHA));
 def at(s):
  i=min(len(v)-2,bisect.bisect_right(ss,s)-1);p,q=v[i:i+2];t=(s-p[0])/(q[0]-p[0]);return [p[j]+t*(q[j]-p[j]) for j in range(1,4)]
 samples={};source=[]
 for job in jobs:
  name=job['name'];bbox=job['bounds'];pinned(folder/job['snapshot'],job['sha256']);pinned(folder/f'bridge2-{name}-join-ortho.png',job['orthoSha256']);mask=[[bbox[0]+x/10,bbox[3]-y/10] for x,y in MASKS[name]];poly=Polygon(mask)
  if not poly.is_valid:raise ValueError('invalid observed pavement mask')
  with np.load(folder/job['snapshot'],allow_pickle=False) as p:x,y,z,c=[p[n] for n in ('x','y','z','classification')]
  inmask=contains_xy(poly,x,y);source.append({**job,'maskDisplay2xPixels':MASKS[name],'maskEPSG2154':mask,'pointCount':len(x),'maskPointCount':int(np.count_nonzero(inmask))})
  for s in (range(250,341,2) if name=='pre' else range(440,541,2)):
   xx,yy,roadz=at(s);d=np.hypot(x-xx,y-yy);a=z[(d<=1.5)&(c==2)&inmask];o=stat(a,roadz)
   if o['count']<20 or o['p10p90SpreadM']>.3:raise ValueError('insufficient paved-corridor measurement support')
   p0,p1=at(s-1),at(s+1);dx,dy=p1[0]-p0[0],p1[1]-p0[1];n=math.hypot(dx,dy);right=(-dy/n,dx/n);lanes=[]
   for off in [-.75,0,.75]:
    p=z[(np.hypot(x-xx-off*right[0],y-yy-off*right[1])<=.55)&(c==2)&inmask];lanes.append({'offsetM':off,**stat(p,roadz)})
   samples[s]={'stationM':s,'sourceRoadZM':roadz,'observedSurfaceZM':o['medianZM'],'selectedClass':2,'selected':o,'lateral':lanes,'sampleSource':name}
 overlap=[]
 for row in central['samples']:
  p=dict(row);s=p['stationM'];p['sampleSource']='central'
  if s in samples:overlap.append({'stationM':s,'centralMinusJoinCropM':p['observedSurfaceZM']-samples[s]['observedSurfaceZM']})
  samples[s]=p
 if len(overlap)!=2 or max(abs(p['centralMinusJoinCropM']) for p in overlap)>.05:raise ValueError('independent source crop seams disagree')
 start,end=272,462;candidate=[samples[s] for s in range(start,end+1,2)]
 diagnostics={}
 for key,s in [('start',start),('end',end)]:
  p=samples[s];a=samples[s-4];b=samples[s+4];source8=(b['sourceRoadZM']-a['sourceRoadZM'])/8*100;observed8=(b['observedSurfaceZM']-a['observedSurfaceZM'])/8*100
  a=samples[s-2];b=samples[s+2];source4=(b['sourceRoadZM']-a['sourceRoadZM'])/4*100;observed4=(b['observedSurfaceZM']-a['observedSurfaceZM'])/4*100
  compatible=abs(p['selected']['deltaM'])<=.15 and abs(source8-observed8)<=1.5 and abs(source4-observed4)<=1.5
  diagnostics[key]={'stationM':s,'observedMinusOriginalM':p['selected']['deltaM'],'4mSourceSlopePct':source4,'4mObservedSlopePct':observed4,'8mSourceSlopePct':source8,'8mObservedSlopePct':observed8,'sourceCompatibleWithinReviewTolerance':compatible,'exactHeightJoin':False}
 if not all(p['sourceCompatibleWithinReviewTolerance'] for p in diagnostics.values()):raise ValueError('candidate endpoint not source-compatible')
 grades=[100*(b['observedSurfaceZM']-a['observedSurfaceZM'])/2 for a,b in zip(candidate,candidate[1:])];g10=[100*(candidate[i+5]['observedSurfaceZM']-candidate[i]['observedSurfaceZM'])/10 for i in range(len(candidate)-5)]
 reliable=[[l['medianZM'] for l in p['lateral'] if l['count']>=5] for p in candidate];
 return {'schema':'vride.real-road-measured-corridor-join-review.v1','status':'HOLD-local-visual-overlay-qualified','sourceRoadUnchanged':True,'publicCatalogue':False,'trainerEligible':False,'measuredContactSurfaceEligible':False,'localVisualOverlayEligible':True,'sourceRoadSha256':ROAD_SHA,'centralCorridorSha256':CENTRAL_SHA,'source':source,'licence':'IGN BD ORTHO and LiDAR HD, Licence Ouverte / Open Licence 2.0','sourceCrs':'EPSG:2154 Lambert-93, IGN69','reviewTolerance':{'heightM':.15,'localSlopeDifferencePctPoints':1.5,'originalDeclaredRoadZPrecisionM':1.5,'notAFormalSurveyAccuracyClaim':True},'candidateRangeM':[start,end],'samples':candidate,'cropOverlap':overlap,'endpointDiagnostics':diagnostics,'measurementDiagnostics':{'minSelectedPointCount':min(p['selected']['count'] for p in candidate),'maxSelectedSpreadM':max(p['selected']['p10p90SpreadM'] for p in candidate),'adjacentObservedGradePct':[min(grades),max(grades)],'tenMetreObservedGradePct':[min(g10),max(g10)],'stationsAllThreeLateralCountAtLeast5':sum(len(l)==3 for l in reliable),'maxReliableLateralMedianRangeM':max(max(l)-min(l) for l in reliable if l)},'joinGate':{'passed':False,'reason':'Both endpoints agree within proposed review tolerance and stated source uncertainty, but exact contact joins are not verified; no artificial ramp or source elevation alteration. Separate QA overlay only, no grade or trainer use until native and source acceptance.'},'allOtherBridgeAndTerrainGatesRemainHeld':True}
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_folder',type=Path);p.add_argument('road_candidate',type=Path);p.add_argument('central_corridor',type=Path);p.add_argument('output_json',type=Path);a=p.parse_args();r=analyse(a.source_folder,a.road_candidate,a.central_corridor);a.output_json.write_text(json.dumps(r,separators=(',',':'))+'\n',encoding='utf8');print(json.dumps({'endpoints':r['endpointDiagnostics'],'metrics':r['measurementDiagnostics']},indent=2))
