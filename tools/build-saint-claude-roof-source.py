"""Bounded IGN 0.5m MNT/MNS fit for one existing mapped church; no source pixels ship."""
import argparse,hashlib,json,math,pathlib
import numpy as np
from shapely.geometry import Polygon,Point
P=argparse.ArgumentParser();P.add_argument('--source-dir',type=pathlib.Path,required=True);P.add_argument('--footprint',type=pathlib.Path,required=True);P.add_argument('--out',type=pathlib.Path,required=True);a=P.parse_args();d=a.source_dir
jobs=json.loads((d/'source-jobs.json').read_text());assert len(jobs)==2
for j in jobs: assert hashlib.sha256((d/j['file']).read_bytes()).hexdigest()==j['sha256'] and j['bbox']==[936760,6448170,936820,6448230] and j['size']==[120,120] and j['resolutionM']==.5
m=np.fromfile(d/jobs[0]['file'],dtype='<f4').reshape(120,120);s=np.fromfile(d/jobs[1]['file'],dtype='<f4').reshape(120,120);h=s-m;x=936760+.25+np.arange(120)*.5;y=6448230-.25-np.arange(120)*.5;X,Y=np.meshgrid(x,y);origin=[954495.8,6459032.305];center=[-17701.89,10832.39];angle=-1.74751;dx=X-(origin[0]+center[0]);dz=(origin[1]-center[1])-Y;u=math.cos(angle)*dx+math.sin(angle)*dz;v=-math.sin(angle)*dx+math.cos(angle)*dz
raw=json.loads(a.footprint.read_text(encoding='utf-8'));feature=next(q for q in raw['features'] if q['properties']['cleabs']=='BATIMENT0000000349131051');assert feature['properties']['nature']=='Eglise';poly=Polygon(np.array(feature['geometry']['coordinates'][0][0])[:,:2]);inside=np.array([poly.buffer(-.8).covers(Point(a,b)) for a,b in zip(X.flat,Y.flat)]).reshape(120,120);mask=inside&(h>5)&(h<12)&~((u>7.5)&(v>.0));U=u[mask];V=v[mask];ref=float(np.median(m[mask]));H=s[mask]-ref
def f(k):return np.maximum(k[0]-np.where(V<k[1],(k[1]-V)*k[2],(V-k[1])*k[3]),k[4]-abs(U-k[5])*k[6])-H
def err(k):return np.mean(np.sqrt(1+(f(k)/.3)**2)-1)
k=np.array([11.3,.8,.85,.85,11,.2,.9]);steps=np.array([.5,.4,.2,.2,.5,.4,.2]);best=err(k)
for i in range(12):
 for j in range(len(k)):
  for sign in [-1,1]:
   t=k.copy();t[j]+=sign*steps[j];e=err(t)
   if e<best:k=t;best=e
 steps*=.65
E=f(k);peakmask=(h>12)&(u>7)&(u<14)&(v>0)&(v<6);assert peakmask.any();peak=float(s[peakmask].max()-ref);assert len(H)>750 and np.sqrt(np.mean(E*E))<.25 and 19<peak<22
refs=[{'url':'https://commons.wikimedia.org/wiki/File:%C3%89glise_des_sables_01.jpg','author':'Patafisik','license':'CC BY-SA 4.0','use':'visual architectural reference only, no pixel embedded'},{'url':'https://commons.wikimedia.org/wiki/File:%C3%89glise_des_sables_02.jpg','author':'Patafisik','license':'CC BY-SA 4.0','use':'visual architectural reference only, no pixel embedded'},{'url':'https://archives.isere.fr/sites/isere-archives-fr/files/archives/ALO_PREFECTURE_6_1362148244.pdf','use':'historical church and spire documented'}]
packet={'schema':'vride.saint-claude-landmark.v1','sourceId':feature['properties']['cleabs'],'name':'Église Saint-Claude de la Tête des Sables','sourceWfsFeature':feature['id'],'sourceWfsSha256':hashlib.sha256(a.footprint.read_bytes()).hexdigest(),'sourceLicense':'IGN Licence Ouverte v2.0','sourceJobs':jobs,'originEPSG2154':origin,'center':center,'angle':angle,'coordinatesWGS84':[45.0924344,6.0107184],'groundReferenceM':round(ref,4),'fit':{'parameters':[round(float(t),6) for t in k],'samples':len(H),'rmsM':round(float(np.sqrt(np.mean(E*E))),6),'medianAbsM':round(float(np.median(abs(E))),6),'p90AbsM':round(float(np.percentile(abs(E),90)),6),'peakRelativeM':round(peak,3),'fitKind':'two overlapping modeled gable planes; independent LiDAR MNS/MNT, not surveyed roof surfaces'},'tower':{'uvCenter':[10.5,2.1],'halfU':1.9,'halfV':1.85,'eaveM':14.3,'shoulderM':15.9,'spireM':round(peak,3),'footprintMeasured':False,'shapeRepresentative':True,'note':'Source high cluster identified; inset tower footprint and flared slate spire modeled from reference, avoid extending source polygon; LiDAR roof overhang/registration uncertainty.'},'refs':refs,'measurementClaim':False,'sourcePixelsEmbedded':False};a.out.write_text('// IGN Licence Ouverte v2.0; fitted source-relative modeled roof and representative facade.\nexport const SAINT_CLAUDE_SOURCE='+json.dumps(packet,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8');print(json.dumps(packet['fit']))
