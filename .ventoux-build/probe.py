import json,time,urllib.request,urllib.error,pathlib,sys
sys.path.insert(0,'.ventoux-build')
from download_lidar import request_url
tile=json.loads(pathlib.Path('.ventoux-build/tile-plan.json').read_text())['tiles'][0]
url=request_url(tile)
start=time.monotonic()
try:
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'vRide-terrain-study/1.0'}),timeout=40) as r:
  data=r.read(1024)
  report={'status':r.status,'magic':data[:4].hex(),'contentType':r.headers.get('Content-Type'),'length':r.headers.get('Content-Length')}
except Exception as e: report={'error':str(e)}
report.update({'tile':tile['id'],'seconds':round(time.monotonic()-start,2)})
pathlib.Path('.ventoux-probe.json').write_text(json.dumps(report,indent=2))
