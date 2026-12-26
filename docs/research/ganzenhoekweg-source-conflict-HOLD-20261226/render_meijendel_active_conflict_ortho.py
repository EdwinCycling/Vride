import json,pathlib,hashlib,numpy as np,xml.etree.ElementTree as ET,csv
from shapely.geometry import shape,box,LineString,Point
from shapely.ops import transform,unary_union
from pyproj import Transformer
from PIL import Image,ImageDraw
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223';rd=Transformer.from_crs(4326,28992,always_xy=True).transform;F=src/'coast-full-bgt-v13-raw';status=json.load(open(src/'coast-v14-horse-orthophoto-reference-status.json'));xml=r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225/lf-kustroute-full-13690049-private.osm';root=ET.parse(xml).getroot();nodes={x.attrib['id']:rd(float(x.attrib['lon']),float(x.attrib['lat']))for x in root.findall('node')};way=next(x for x in root.findall('way')if x.attrib['id']=='23995846');osm=LineString([nodes[x.attrib['ref']]for x in way.findall('nd')]);trim=src/'coast-meijendel-v14-trimmed-native-AHN6-1m.csv';q=list(csv.DictReader(open(trim)));nwb=LineString([[float(x['RD_x_m']),float(x['RD_y_m'])]for x in q]);s=np.load(r/'northbound-runtime-source-audit.npz');sim=LineString(s['xy']);held=LineString(s['sourceLedger'][:,1:3]);
for j in status:
 sta=int(j['stationM']);p=src/f'coast-v14-horse-{sta}-orthophoto-reference.png';assert hashlib.sha256(p.read_bytes()).hexdigest()==j['sha256'];im=Image.open(p).convert('RGB');d=ImageDraw.Draw(im);W,H=im.size;e,n=j['RD'];b=[e-44,n-44,e+44,n+44];roi=box(*b)
 def pix(v):return ((v[0]-b[0])/(b[2]-b[0])*W,(b[3]-v[1])/(b[3]-b[1])*H)
 def line(g,color,width):
  g=g.intersection(roi)
  for l in ([g]if g.geom_type=='LineString'else [x for x in getattr(g,'geoms',[])if x.geom_type=='LineString']):d.line([pix(x)for x in l.coords],fill=color,width=width)
 cols={'fietspad':'#40de58','ruiterpad':'#ffb22f','voetpad':'#a374ff'};pol={k:[]for k in cols};seen=set()
 for tx in range(int(b[0]//1000)*1000,int(b[2]//1000)*1000+1000,1000):
  for ty in range(int(b[1]//1000)*1000,int(b[3]//1000)*1000+1000,1000):
   for f in F.glob(f'{tx}_{ty}-wegdeel-*.json'):
    for k in json.load(open(f))['features']:
     a=k['properties']; t=a['functie'];id=a.get('lokaal_id');
     if t not in cols or not k['geometry']or a.get('eind_registratie')or a.get('termination_date')or a.get('status')not in ('bestaand',None)or id in seen:continue
     seen.add(id);g=shape(k['geometry']);g=transform(rd,g)if g.bounds[2]<180 else g;g=g.intersection(roi)
     if not g.is_empty:pol[t].append(g)
 for t,gs in pol.items():
  g=unary_union(gs)
  for poly in ([g]if g.geom_type=='Polygon'else [x for x in getattr(g,'geoms',[])if x.geom_type=='Polygon']):d.line([pix(x)for x in poly.exterior.coords],fill=cols[t],width=2)
 for g,c in [(sim,'#f768ae'),(osm,'#ffffff'),(nwb,'#45e5ec')]:line(g,c,2)
 d.rectangle([8,8,710,70],fill='#17232b');d.text((16,16),f'Ganzenhoekweg source conflict at prior station {sta}m | 2026 PDOK ortho',fill='white');d.text((16,33),'Orange active BGT ruiterpad; green fietspad; purple voetpad',fill='white');d.text((16,50),'White OSM LF cycleway; cyan NWB FP; pink .22 | legal access not certified',fill='white');im.save(r/f'meijendel-active-BGT-OSM-NWB-ortho-{sta}-HOLD.png')
