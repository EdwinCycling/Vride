import json,pathlib,hashlib,rasterio,numpy as np
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';data=json.load(open(r/'scheveningen-source-harbour-cluster-HOLD.json'));st=json.load(open(src/'coast-corridor-download-status.json'));d=[];tiles={}
for cam in data['cameraCandidates']:
 x,y=cam['roadRD'];k=f'{int(x//1000)*1000}_{int(y//1000)*1000}'
 if k not in tiles:
  e=st[k];p=src/e['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==e['sourceSHA256'];tiles[k]=rasterio.open(p)
 h=float(next(tiles[k].sample([(x,y)]))[0]);cam['AHN6DTM_NAP']=h;cam['sourceMinusDTM']=cam['sourceNAP']-h;d.append(cam)
print([(x['direction'],round(x['station'],1),round(x['bearing'],1),round(x['sourceNAP'],2),round(x['AHN6DTM_NAP'],2),round(x['sourceMinusDTM'],2),x['sourceBgtCycleway'])for x in d]);(r/'scheveningen-harbour-cluster-camera-ground-HOLD.json').write_text(json.dumps(d,indent=2))
