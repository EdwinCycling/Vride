import requests,pathlib,json,hashlib,time
r=pathlib.Path('.').resolve();dst=r/'westland-3dbag-source-HOLD';dst.mkdir(exist_ok=True)
ids=['1783100000046652','1783100000047299','1783100000006800','1783100000056090','1783100000056081']
out=[]
for id in ids:
 u='https://api.3dbag.nl/collections/pand/items/NL.IMBAG.Pand.'+id;rec={'BAG':id,'officialSource':u,'license':'CC-BY-4.0','sourceDocs':'https://docs.3dbag.nl/en/delivery/webservices/'}
 try:
  time.sleep(.5);a=requests.get(u,headers={'Accept':'application/json'},timeout=(8,20),stream=True);rec['status']=a.status_code
  if a.status_code==429:rec['stopped']='provider rate limit';out.append(rec);break
  a.raise_for_status();body=bytearray()
  for c in a.iter_content(64*1024):
   body.extend(c)
   if len(body)>8_000_000:raise RuntimeError('bounded source response >8MB')
  a.close();obj=json.loads(body);f=dst/(id+'.json');f.write_bytes(body);rec.update(bytes=len(body),sha256=hashlib.sha256(body).hexdigest(),localFile=f.name,topKeys=list(obj.keys()))
  print(id,rec['status'],rec['bytes'],rec['topKeys'],flush=True)
 except Exception as e:rec['error']=str(e);print(id,e,flush=True)
 out.append(rec)
(r/'westland-3dbag-source-job-HOLD.json').write_text(json.dumps(out,indent=2))
