import argparse, urllib.request, urllib.parse, json, hashlib, pathlib, concurrent.futures, datetime, time
parser=argparse.ArgumentParser();parser.add_argument('--out',type=pathlib.Path,required=True);P=parser.parse_args().out;P.mkdir(parents=True,exist_ok=True)
boxes=[[935970,6447970,940030,6452030],[935970,6451970,940030,6456030],[935970,6455970,940030,6460030],[935970,6459970,940030,6464030],[939970,6451970,944030,6456030],[939970,6459970,944030,6464030],[943970,6459970,948030,6464030],[943970,6463970,948030,6468030],[947970,6459970,952030,6464030],[947970,6463970,952030,6468030],[951970,6459970,956030,6464030],[951970,6463970,956030,6468030],[955970,6455970,960030,6460030],[955970,6459970,960030,6464030],[955970,6463970,960030,6468030],[959970,6463970,964030,6468030],[959970,6467970,964030,6472030]]
def get(job):
 i,b=job;url='https://data.geopf.fr/wfs/ows?'+urllib.parse.urlencode(dict(service='WFS',version='2.0.0',request='GetFeature',typeNames='BDTOPO_V3:batiment',outputFormat='application/json',srsName='EPSG:2154',bbox=','.join(map(str,b))+',EPSG:2154',count=10000)); name=f'west-{i:02}-batiment.json'
 for k in range(3):
  try:
   data=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'vRide-source-data-research'}),timeout=45).read(); obj=json.loads(data); assert int(obj['numberMatched'])==int(obj['numberReturned'])==len(obj['features']); (P/name).write_bytes(data); print(name,len(obj['features']),flush=True);return dict(feature='batiment',file=name,url=url,bbox=b,sha256=hashlib.sha256(data).hexdigest(),retrievedAtUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),numberMatched=len(obj['features']),numberReturned=len(obj['features']))
  except Exception as e: print(name,k,str(e),flush=True);time.sleep(2+k)
 return dict(file=name,error='not complete',bbox=b)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex: jobs=list(ex.map(get,enumerate(boxes)))
(P/'manifest.json').write_text(json.dumps(dict(jobs=jobs),indent=2)); assert all('error' not in j for j in jobs)
