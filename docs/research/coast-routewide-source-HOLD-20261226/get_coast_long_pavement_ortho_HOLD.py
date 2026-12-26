import json,pathlib,requests,io,hashlib
import numpy as np
from PIL import Image,ImageDraw
from shapely.geometry import shape,box
from shapely.ops import transform
from pyproj import Transformer
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223/coast-full-bgt-v13-raw';rd=Transformer.from_crs(4326,28992,always_xy=True).transform
rows=json.load(open(r/'northbound-coast-native-1m-top2-pavement-rows-HOLD.json')); by={q['s']:q for q in rows}
out=[]
for m in [2850,3150,3450,30090,30790]:
 q=by[m]; x,y=q['xy'];radius=70;l,d,h,u=x-radius,y-radius,x+radius,y+radius;size=1400
 params={'service':'WMS','request':'GetMap','version':'1.3.0','crs':'EPSG:28992','bbox':f'{l},{d},{h},{u}','width':size,'height':size,'layers':'2026_orthoHR','styles':'','format':'image/png'}
 try:
  resp=requests.get('https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0',params=params,timeout=(8,30));resp.raise_for_status();im=Image.open(io.BytesIO(resp.content)).convert('RGB');im.save(r/f'coast-long-pavement-{m}-ortho-reference.png');dr=ImageDraw.Draw(im);pix=lambda xy:((xy[0]-l)*10,(u-xy[1])*10)
  for f in (v for p in src.glob(q['tile']+'-wegdeel-*.json')for v in json.load(open(p))['features']):
   pr=f['properties']
   if not f['geometry'] or pr.get('eind_registratie') or pr.get('termination_date')or pr.get('status')!='bestaand':continue
   g=transform(rd,shape(f['geometry'])).intersection(box(l,d,h,u))
   if g.is_empty:continue
   c='#19d5f8'if pr.get('functie')=='fietspad' else '#d57a00'if pr.get('functie')=='voetpad' else None
   if not c:continue
   for p in ([g] if g.geom_type=='Polygon' else [w for w in getattr(g,'geoms',[])if w.geom_type=='Polygon']):
    dr.line([pix(xy)for xy in p.exterior.coords],fill=c,width=3)
  pts=[pix(t['xy'])for t in rows if abs(t['s']-m)<=120];dr.line(pts,fill='#ff2e98',width=4)
  dr.rectangle((10,10,1100,42),fill='#18242d');dr.text((20,16),f'PDOK 2026 ortho | source station {m}m | cyan active BGT cycleway | magenta held NWB centerline',fill='white')
  im.save(r/f'coast-long-pavement-{m}-ortho-overlay.png')
  out.append({'station':m,'bbox':[l,d,h,u],'sha256':hashlib.sha256(resp.content).hexdigest(),'url':resp.url,'sourceOnly':True});print(m,'ok',flush=True)
 except Exception as e:out.append({'station':m,'error':str(e)});print(m,e,flush=True)
(r/'coast-long-pavement-orthoref-HOLD.json').write_text(json.dumps(out,indent=2))
