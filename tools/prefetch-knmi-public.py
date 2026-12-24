import argparse, csv, hashlib, io, json, pathlib, re, urllib.request, zipfile, datetime
BASE='https://cdn.knmi.nl/knmi/map/page/klimatologie/gegevens/uurgegevens/'
# Public catalogued station-archive identifiers only, no owner/route input. Extend after verifying official catalogue links.
APPROVED={('260',2011,2020),('260',2021,2030)}
LIMIT=5_000_000; EXPANDED=20_000_000

def build(station,start,end,days,output,local=None):
 if (station,start,end) not in APPROVED:raise ValueError('Unverified public archive identifier')
 filename=f'uurgeg_{station}_{start}-{end}';url=BASE+filename+'.zip'
 if not days or len(set(days))>31:raise ValueError('Bounded 1-31 explicit public dates only')
 for d in days:
  if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',d) or not start<=datetime.date.fromisoformat(d).year<=end:raise ValueError('Invalid day')
 if local:
  if pathlib.Path(local).stat().st_size>LIMIT:raise ValueError('Oversized archive')
  raw=pathlib.Path(local).read_bytes()
 else:
  req=urllib.request.Request(url,headers={'User-Agent':'vRide-public-weather-prefetch/1.0'})
  with urllib.request.urlopen(req,timeout=20) as res:
   if res.geturl()!=url:raise ValueError('Unexpected public archive redirect')
   raw=res.read(LIMIT+1)
 if len(raw)>LIMIT:raise ValueError('Oversized archive')
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  entries=z.infolist()
  if len(entries)!=1 or entries[0].filename!=filename+'.txt' or entries[0].file_size>EXPANDED or entries[0].flag_bits&1:raise ValueError('Unexpected archive member')
  text=z.read(entries[0]).decode('ascii',errors='strict')
 # Official ASCII ZIP uses plain-text preamble; parser begins at exact header.
 idx=next(i for i,l in enumerate(text.splitlines()) if re.match(r'^#\s*STN\s*,YYYYMMDD\s*,\s*HH\s*,',l))
 lines=text.splitlines()[idx:];header=[v.strip() for v in lines[0].lstrip('# ').split(',')];fields=['STN','YYYYMMDD','HH','T','DD','FF','RH','R','S'];positions=[header.index(k) for k in fields];selected={d.replace('-',''):[] for d in days}
 for l in lines[1:]:
  if not l.strip():continue
  row=[v.strip() for v in l.split(',')]
  if len(row)!=len(header) or row[0]!=station:raise ValueError('Unexpected row schema/station')
  if row[1] in selected:selected[row[1]].append(','.join(row[i] for i in positions))
 output=pathlib.Path(output);output.mkdir(parents=True,exist_ok=True)
 manifest={'provider':'KNMI','sourceUrl':url,'sourceSha256':hashlib.sha256(raw).hexdigest(),'license':'CC-BY-4.0','datasetQuality':'validated' if end<datetime.date.today().year else 'provisional','stationId':station,'days':[]}
 for day,rows in selected.items():
  if len(rows)>24 or len({r.split(',')[2] for r in rows})!=len(rows):raise ValueError('Unexpected duplicate hours')
  data=('# '+','.join(fields)+'\n'+'\n'.join(rows)+'\n').encode();name=f'knmi-{station}-{day}.csv';(output/name).write_bytes(data);manifest['days'].append({'day':f'{day[:4]}-{day[4:6]}-{day[6:]}','path':name,'sha256':hashlib.sha256(data).hexdigest(),'rowCount':len(rows)})
 (output/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8');return manifest
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--station',required=True);p.add_argument('--start',type=int,required=True);p.add_argument('--end',type=int,required=True);p.add_argument('--day',action='append',required=True);p.add_argument('--output',required=True);p.add_argument('--local');a=p.parse_args();print(json.dumps(build(a.station,a.start,a.end,a.day,a.output,a.local),indent=2))
