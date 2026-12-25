#!/usr/bin/env python3
"""Independent public IGN D902 Telegraphe–Valloire–Galibier north source topology, HOLD.
Preserve source Z seams per edge; no fabricated connections, terrain fill or trainer activation.
"""
import argparse,collections,hashlib,heapq,json,math,struct
from pathlib import Path
OLD={'ign-roads.json':'be87033d9722a138f61af2f88ffc9e48735b4be70fbefe0606b6e5572772acdd','ign-roads-north.json':'e9edff0f784aad52e3874ddf447441d94009036c4a431f6fd30aea175df23ee8'}
JOB_SHA='7a01d0cf88da77e7a990e86016d581120e50ee3c4793fd84f7d3954515cc841e'
TERRAIN_JOB_SHA='b3eb1e0d942c9706db9fba17db16edc6fb3c2f5379d1948679fd73fba792f4cf'
TELE_ID='troncon_de_route.18469941';GAL_ID='troncon_de_route.2315100'
TELE=[970370.49979261,6461829.40475104,1567.7];GAL=[968148.39979481,6446332.00475151,2640.8]
WFS='https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=BDTOPO_V3%3Atroncon_de_route&outputFormat=application%2Fjson&srsName=EPSG%3A2154&bbox='
def sha(raw):return hashlib.sha256(raw).hexdigest()
def pinned(p,h):
 raw=p.read_bytes()
 if sha(raw)!=h:raise ValueError(f'changed source: {p.name}')
 return raw
def xy(p):return tuple(p[:2])
def length(c):return sum(math.hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(c,c[1:]))
def near_segment(p,a,b):
 dx,dy=b[0]-a[0],b[1]-a[1];dd=dx*dx+dy*dy;t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/dd)) if dd else 0;return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy),t

def analyse(old_folder,new_folder):
 jobs=json.loads(pinned(new_folder/'source-jobs.json',JOB_SHA));terrainjob=json.loads(pinned(new_folder/'terrain-job.json',TERRAIN_JOB_SHA));raw={};sourceInputs=[]
 paths=[(old_folder/n,sha0,None) for n,sha0 in OLD.items()]+[(new_folder/(j['name']+'.json'),j['sha256'],j) for j in jobs if j['name'].startswith('roads-')]
 for p,h,j in paths:
  data=json.loads(pinned(p,h));
  if data['numberMatched']!=data['numberReturned'] or data['numberMatched']!=len(data['features']):raise ValueError('incomplete WFS')
  for f in data['features']:
   if f['id'] in raw and raw[f['id']]!=f:raise ValueError('overlapping public source disagrees')
   raw[f['id']]=f
  if j is None:
   bbox,count=('968700%2C6458000%2C971200%2C6463900%2CEPSG%3A2154',1000) if p.name=='ign-roads.json' else ('969000%2C6460000%2C974000%2C6468000%2CEPSG%3A2154',10000)
   j={'name':p.stem,'url':WFS+bbox+'&count='+str(count),'sha256':h,'timestamp':data['timeStamp'],'numberMatched':data['numberMatched'],'numberReturned':data['numberReturned']}
  sourceInputs.append(j)
 named={}
 for j in jobs:
  if not j['name'].startswith('roads-'):
   data=json.loads(pinned(new_folder/(j['name']+'.json'),j['sha256']));named[j['name']]=data;sourceInputs.append(j)
 topo=next(f for f in named['summit-toponymie']['features'] if f['id']=='toponymie.2163176');valloire=next(f for f in named['valloire-toponymie']['features'] if f['id']=='toponymie.949929');
 source_tel=raw[TELE_ID]['geometry']['coordinates'];tail=source_tel[::-1];tail=tail[tail.index(TELE):];source_gal=raw[GAL_ID]['geometry']['coordinates'];target=(968155.5997948,6446337.10475151);cap=source_gal if xy(source_gal[0])==target else source_gal[::-1];cap=cap[:cap.index(GAL)+1];start=xy(tail[-1]);
 # D902B is explicitly excluded, including tunnel. Local alternatives allowed only for reverse in Valloire.
 def graph(allow_local):
  g=collections.defaultdict(list)
  for i,f in raw.items():
   c=f['geometry']['coordinates'];p=f['properties'];ref=p.get('cpx_numero')
   if p['etat_de_l_objet']!='En service' or p['prive'] or p.get('reserve_aux_bus') is True:continue
   local=allow_local and ref is None and p['nature']=='Route à 1 chaussée' and p['acces_vehicule_leger']=='Libre' and p['position_par_rapport_au_sol']=='0' and all(968500<=p0[0]<=969850 and 6456400<=p0[1]<=6458350 for p0 in c)
   if ref!='D902' and not local:continue
   if i in (TELE_ID,GAL_ID):continue
   cost=length(c)*(10 if local else 1);a,b=xy(c[0]),xy(c[-1]);
   if p['sens_de_circulation'] in ('Double sens','Sens direct'):g[a].append((b,i,cost,False))
   if p['sens_de_circulation'] in ('Double sens','Sens inverse'):g[b].append((a,i,cost,True))
  return g
 def solve(g,a,b):
  h=[(0,a,[])];seen=set()
  while h:
   d,n,path=heapq.heappop(h)
   if n in seen:continue
   seen.add(n)
   if n==b:return path
   for nxt,i,l,rev in g[n]:
    if nxt not in seen:heapq.heappush(h,(d+l,nxt,path+[(i,rev)]))
  return None
 g0=graph(False);forward=solve(g0,start,target);reverse_only=solve(g0,target,start);reverse=solve(graph(True),target,start)
 if forward is None or reverse is None or reverse_only is not None:raise ValueError('source direction topology changed; review')
 # Each source edge retains its original XYZ even at mismatched zero-metre seams. No Z reconciliation.
 b=terrainjob['bbox'];w,h=terrainjob['grid'];step=terrainjob['requestedResolutionM'];raw_terrain=pinned(new_folder/'galibier-north-terrain-16m.bil32',terrainjob['sha256']);ground=struct.unpack('<'+'f'*(w*h),raw_terrain)
 def mnt(x,y):
  cx=(x-b[0])/step-.5;cy=(b[3]-y)/step-.5;ix=math.floor(cx);iy=math.floor(cy);rx=cx-ix;ry=cy-iy
  if not (0<=ix<w-1 and 0<=iy<h-1):return None
  vals=[ground[iy*w+ix],ground[iy*w+ix+1],ground[(iy+1)*w+ix],ground[(iy+1)*w+ix+1]]
  if not all(math.isfinite(z) and 500<z<5000 for z in vals):return None
  return round((vals[0]*(1-rx)+vals[1]*rx)*(1-ry)+(vals[2]*(1-rx)+vals[3]*rx)*ry,4)
 def route(direction,path):
  first,last=(TELE_ID,GAL_ID) if direction=='forward' else (GAL_ID,TELE_ID);before,after=(tail,cap) if direction=='forward' else (cap[::-1],tail[::-1]);rows=[(first,before)]+[(i,raw[i]['geometry']['coordinates'][::-1] if rev else raw[i]['geometry']['coordinates']) for i,rev in path]+[(last,after)];s=0;prev=None;edges=[];seams=[];invalid=[];asc=desc=0;near_valloire=(1e9,None);minimum=(1e9,None);ground_delta=[]
  for i,c in rows:
   p=raw[i]['properties'];fr=s;ref=p.get('cpx_numero');
   if prev is not None:
    if xy(c[0])!=xy(prev):raise ValueError('disconnected XY source')
    if c[0][2]!=prev[2]:seams.append({'stationM':s,'edgeBefore':edges[-1]['id'],'edgeAfter':i,'xy':list(xy(prev)),'endZM':prev[2],'startZM':c[0][2],'deltaM':c[0][2]-prev[2],'interpolationPermitted':False})
   if p['precision_altimetrique'] not in (1.5,2.5) or p['methode_d_acquisition_altimetrique']=='Pas de Z':invalid.append(i)
   coords=[];prior=None
   for point in c:
    if prior is not None:
     step0=math.hypot(point[0]-prior[0],point[1]-prior[1]);d,t=near_segment(valloire['geometry']['coordinates'],prior,point)
     if d<near_valloire[0]:near_valloire=(d,s+t*step0)
     s+=step0;dz=point[2]-prior[2];asc+=max(0,dz);desc+=max(0,-dz)
    gg=mnt(point[0],point[1]);coords.append([s,*point,gg]);prior=point
    if point[2]<minimum[0]:minimum=(point[2],s)
    if gg is not None:ground_delta.append(point[2]-gg)
   prev=c[-1];edges.append({'id':i,'stableId':p['cleabs'],'roadRef':ref,'roadName':p.get('nom_voie_ban_gauche') or p.get('nom_voie_ban_droite'),'fromM':fr,'toM':s,'directionSource':p['sens_de_circulation'],'relativeGround':int(p['position_par_rapport_au_sol']),'zMethod':p['methode_d_acquisition_altimetrique'],'zPrecisionM':p['precision_altimetrique'],'xyPrecisionM':p['precision_planimetrique'],'sourceCoordinates':coords})
  return {'direction':direction,'lengthM':s,'edges':edges,'xySeamCount':0,'unresolvedZSeams':seams,'invalidZEdges':invalid,'rawEdgeAscentExcludingSeamsM':asc,'rawEdgeDescentExcludingSeamsM':desc,'localConnectorLengthM':sum(e['toM']-e['fromM'] for e in edges if e['roadRef']!='D902'),'oneWayEdgeCount':sum(e['directionSource']!='Double sens' for e in edges),'raisedFeatures':[{'id':e['id'],'fromM':e['fromM'],'toM':e['toM'],'clearanceVerified':False} for e in edges if e['relativeGround']==1],'terrainSampleCount':len(ground_delta),'terrainMissingCount':sum(len(e['sourceCoordinates']) for e in edges)-len(ground_delta),'originalRoadMinusCoarseGroundRangeM':[min(ground_delta),max(ground_delta)],'valloireNamedPointNearestDistanceM':near_valloire[0],'valloireNamedPointNearestStationM':near_valloire[1],'valleyMinimumOriginalZM':minimum[0],'valleyMinimumStationM':minimum[1],'trainerEligible':False,'publicCatalogue':False}
 fwd=route('forward',forward);rev=route('reverse',reverse)
 return {'schema':'vride.real-road-directed-topology-candidate.v1','status':'HOLD-source-topology-seams-and-direction','publicCatalogue':False,'trainerEligible':False,'sourceRoadUnchanged':True,'source':{'product':'IGN BD TOPO 3.5','license':'Licence Ouverte / Open Licence 2.0','licenseUrl':'https://github.com/etalab/Licence-Ouverte/blob/master/LO.md','catalog':'https://www.data.gouv.fr/datasets/bd-topo-r','crs':'EPSG:2154','inputs':sourceInputs,'privateInputs':False,'osmDerived':False},'terrain':{**terrainjob,'product':'IGN LiDAR HD MNT','catalog':'https://www.data.gouv.fr/datasets/mnt-lidar-hd','license':'Licence Ouverte / Open Licence 2.0','role':'independent coarse ground context; not road Z'},'sourceStartTelegrapheHighestRoadXYZ':TELE,'sourceEndGalibierHighestRoadXYZ':GAL,'galibierOfficialToponym':{'id':topo['id'],'name':topo['properties']['graphie_du_toponyme'],'xy':topo['geometry']['coordinates'],'distanceToChosenOriginalHighestRoadM':math.hypot(topo['geometry']['coordinates'][0]-GAL[0],topo['geometry']['coordinates'][1]-GAL[1]),'signOrRaceFinishVerified':False},'valloireOfficialToponym':{'id':valloire['id'],'name':valloire['properties']['graphie_du_toponyme'],'xy':valloire['geometry']['coordinates']},'tunnelExcluded':{'ref':'D902B','reason':'Actual pass route D902 chosen; tunnel is distinct road, not substituted.'},'reverseD902OnlyReachable':False,'reverseLocalConnectorAccessReviewRequired':True,'coordinateColumns':['stationHorizontalM','eastingM','northingM','originalSourceRoadZM','independentCoarseGroundZM'],'orientations':[fwd,rev],'gates':['Resolve every original source XY-matched Z conflict with independent road-surface evidence, never fabricate grade.','Verify all raised-feature structures, terrain and lower clearance independently.','Reverse Valloire local directed Avenue de la Vallée d’Or and Rue de la Sétaz need cycle/access review; do not reverse one-way D902.','Verify native terrain/road contact, source grade, both orientations and actual pass/landmarks.','Snow at Galibier summit may later be a clearly simulated visual weather choice, never substituted source terrain or ascent.']}
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('telegraphe_public_source_folder',type=Path);p.add_argument('galibier_public_source_folder',type=Path);p.add_argument('output_json',type=Path);a=p.parse_args();r=analyse(a.telegraphe_public_source_folder,a.galibier_public_source_folder);a.output_json.write_text(json.dumps(r,separators=(',',':'),ensure_ascii=False)+'\n',encoding='utf8');print(json.dumps([{k:p[k] for k in ('direction','lengthM','localConnectorLengthM','originalRoadMinusCoarseGroundRangeM','terrainMissingCount','valloireNamedPointNearestStationM')} for p in r['orientations']],indent=2))
