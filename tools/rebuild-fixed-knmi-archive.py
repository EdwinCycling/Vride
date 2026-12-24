"""Rebuild a fixed public KNMI archive from verified local official ZIP; no rider input or network."""
import argparse, csv, gzip, hashlib, io, json, re, zipfile, datetime
from pathlib import Path

def main():
 p=argparse.ArgumentParser();p.add_argument('--source',required=True,type=Path);p.add_argument('--manifest',required=True,type=Path);p.add_argument('--output',required=True,type=Path);a=p.parse_args()
 m=json.loads(a.manifest.read_text(encoding='utf8'));station=m['station']['stationId'];assert station in {'235','240','260','280','290','310','330','344','380'} and m['provider']=='KNMI' and m['license']=='CC-BY-4.0';assert a.source.stat().st_size<=5_000_000
 raw=a.source.read_bytes();assert hashlib.sha256(raw).hexdigest()==m['sourceSha256'];filename=m['sourceUrl'].rsplit('/',1)[1][:-4]
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  members=z.infolist();assert len(members)==1 and members[0].filename==filename+'.txt' and members[0].file_size<20_000_000 and not members[0].flag_bits&1
  text=z.read(members[0]).decode('ascii')
 lines=text.splitlines();idx=next(i for i,l in enumerate(lines) if re.match(r'^#\s*STN\s*,YYYYMMDD\s*,\s*HH\s*,',l));header=[v.strip() for v in lines[idx].lstrip('# ').split(',')];fields=['STN','YYYYMMDD','HH','T','DD','FF','RH','R','S'];positions=[header.index(k) for k in fields];out=['# '+','.join(fields)];prior=None;days=set()
 for l in lines[idx+1:]:
  if not l.strip():continue
  row=[v.strip() for v in l.split(',')];assert len(row)==len(header) and row[0]==station;d=datetime.date.fromisoformat(row[1][:4]+'-'+row[1][4:6]+'-'+row[1][6:]);h=int(row[2]);assert 1<=h<=24 and m['firstDay']<=str(d)<=m['lastDay'] and (prior is None or (d,h)>prior);prior=(d,h);days.add(d);out.append(','.join(row[i] for i in positions))
 body=('\n'.join(out)+'\n').encode('ascii');compressed=gzip.compress(body,compresslevel=9,mtime=0);assert len(out)-1==m['rowCount'] and len(days)==m['dayCount'] and len(body)==m['plainBytes'] and hashlib.sha256(body).hexdigest()==m['plainSha256'];assert len(compressed)==m['compressedBytes'] and hashlib.sha256(compressed).hexdigest()==m['sha256'];a.output.mkdir(parents=True,exist_ok=True);target=a.output/m['asset'];assert target.parent==a.output;target.write_bytes(compressed);print('Verified',target,m['rowCount'],'hourly public observations')
if __name__=='__main__':main()
