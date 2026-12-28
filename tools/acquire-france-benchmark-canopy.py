"""Bounded official IGN acquisition for Marmotte benchmark 56.55km placement.
Stores raw WFS/LiDAR locally, only derived source relative heights later."""
import argparse,urllib.request,urllib.parse,json,hashlib,pathlib,concurrent.futures,datetime
import numpy as np
p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();P=a.out;P.mkdir(parents=True,exist_ok=True)
b=[957300,6476400,958110,6477210];w=b[2]-b[0];h=b[3]-b[1]
queries=[]
for typ in ['zone_de_vegetation','batiment','surface_hydrographique','troncon_hydrographique','construction_lineaire']:
 url='https://data.geopf.fr/wfs/ows?'+urllib.parse.urlencode(dict(service='WFS',version='2.0.0',request='GetFeature',typeNames='BDTOPO_V3:'+typ,outputFormat='application/json',srsName='EPSG:2154',bbox=','.join(map(str,b))+',EPSG:2154',count=10000));queries.append((typ,typ+'.json',url))
for layer in ['MNT','MNS']:
 url='https://data.geopf.fr/wms-r/wms?'+urllib.parse.urlencode(dict(service='WMS',version='1.3.0',request='GetMap',layers=f'IGNF_LIDAR-HD_{layer}_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93',styles='',crs='EPSG:2154',format='image/x-bil;bits=32',bbox=','.join(map(str,b)),width=w,height=h));queries.append((layer,layer.lower()+'.bil32',url))
def fetch(q):
 typ,name,url=q;req=urllib.request.Request(url,headers={'User-Agent':'vRide-source-placement-research'});raw=urllib.request.urlopen(req,timeout=60).read();meta=dict(feature=typ,file=name,url=url,bbox=b,sha256=hashlib.sha256(raw).hexdigest(),retrievedAtUtc=datetime.datetime.now(datetime.timezone.utc).isoformat())
 if typ in ['MNT','MNS']:
  arr=np.frombuffer(raw,dtype='<f4');assert arr.size==w*h;valid=np.isfinite(arr)&(arr>0)&(arr<4000);assert valid.mean()>.98;meta.update(size=[w,h],resolutionM=1,validPixels=int(valid.sum()),validFraction=float(valid.mean()),min=float(arr[valid].min()),max=float(arr[valid].max()));
 else:
  d=json.loads(raw);assert d['numberMatched']==d['numberReturned']==len(d['features']);meta.update(numberMatched=len(d['features']))
 (P/name).write_bytes(raw);print(typ,meta.get('numberMatched',meta.get('validFraction')),flush=True);return meta
with concurrent.futures.ThreadPoolExecutor(3) as ex: jobs=list(ex.map(fetch,queries))
(P/'manifest.json').write_text(json.dumps(dict(sourceLicense='IGN Licence Ouverte v2.0',bbox=b,jobs=jobs),indent=2))
