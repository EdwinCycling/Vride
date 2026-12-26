import json,pathlib,numpy as np,math
from PIL import Image,ImageDraw
from shapely.geometry import shape,Polygon,LineString,box
from shapely.ops import unary_union
r=pathlib.Path('.').resolve();src=r.parent/'vride-coast-directional-native-HOLD-20261225/tools/private-coast-qa/directional-20261225';K=shape(json.load(open(r/'kurhaus-source-footprints-HOLD.json'))['activeBGT']);P=shape(json.load(open(src/'pier-landmark-original.json'))['footprintRD']);F=np.load(r/'northbound-runtime-source-audit.npz');R=np.load(r/'southbound-runtime-source-audit.npz');out=json.load(open(r/'kurhaus-active-BGT-ground-alignment-HOLD.json'));location=json.load(open(r/'scheveningen-landmark-location-audit.json'));camera=json.load(open(r/'scheveningen-harbour-cluster-camera-ground-HOLD.json'));data=json.load(open(r/'scheveningen-source-harbour-cluster-geometry-HOLD.json'));
# Plan view from exact official footprint coordinates; not an external map image or navigation route.
W,H=1320,900;im=Image.new('RGB',(W,H),'#142129');d=ImageDraw.Draw(im);b=[78950,458650,79550,459600];scale=min(1030/(b[2]-b[0]),780/(b[3]-b[1]));x0=(W-(b[2]-b[0])*scale)/2;y0=60
def pix(p):return (x0+(p[0]-b[0])*scale,y0+(b[3]-p[1])*scale)
def poly(g,col):
 for p in ([g] if g.geom_type=='Polygon'else [x for x in getattr(g,'geoms',[])if x.geom_type=='Polygon']):
  d.polygon([pix(c)for c in p.exterior.coords],fill=col)
  for ring in p.interiors:d.polygon([pix(c)for c in ring.coords],fill='#142129')
poly(K,'#d7a260');poly(P,'#408aa5');
for q,col in [(F,'#52ddeb'),(R,'#ed85bd')]:
 line=LineString(q['xy']).intersection(box(*b));
 for k in ([line]if line.geom_type=='LineString'else [x for x in getattr(line,'geoms',[])if x.geom_type=='LineString']):d.line([pix(x)for x in k.coords],fill=col,width=3)
for target,poly0,direction in [('Kurhaus',K,'northbound'),('De Pier',P,'southbound')]:
 row=next(x for x in location['stations']if x['direction']==direction and x['landmark'].startswith(target) and x['offset']==-80);pos=np.array(row['roadRD']);look=np.array(poly0.centroid.coords[0]);d.line([pix(pos),pix(look)],fill='#f8e8a2',width=2);x,y=pix(pos);d.ellipse((x-5,y-5,x+5,y+5),fill='#f8e8a2');d.text((x+10,y-10),f"{direction[0].upper()} {row['station']/1000:.2f} km",fill='white');x,y=pix(look);d.text((x-32,y-8),target,fill='#101b23')
d.text((22,20),'SCHEVENINGEN | active BAG Kurhaus and BGT De Pier — source placement HOLD',fill='white');d.text((22,42),'Cyan .22 northbound; pink .22 southbound; yellow candidate natural approach line of sight (occlusion not yet proved)',fill='#b9d1d8');d.text((22,H-38),'Kurhaus actual footprint F91m/R53m clear, model support invalid. Pier support/underside unverified. No production placement.',fill='white');im.save(r/'scheveningen-kurhaus-pier-placement-plan-HOLD.png')
# Actual bounded harbor row QA plan.
im=Image.new('RGB',(1320,840),'#142129');d=ImageDraw.Draw(im);b=[77700,456560,78050,456950];scale=1.8;x0=(1320-(b[2]-b[0])*scale)/2;y0=48;poly(shape(data['cycleway']),'#bb8e70');poly(shape(data['water']),'#326b8b');
for m in data['models']:
 t=np.array(m['triangles']);sem=np.array(m['semantics']);g=unary_union([Polygon(x[:,[0,2]])for x in t[sem==0] if Polygon(x[:,[0,2]]).area>1e-8]);poly(g,'#dac399')
for q,col in [(F,'#52ddeb'),(R,'#ed85bd')]:
 line=LineString(q['sourceXY']).intersection(box(*b));
 for k in ([line]if line.geom_type=='LineString'else [x for x in getattr(line,'geoms',[])if x.geom_type=='LineString']):d.line([pix(x)for x in k.coords],fill=col,width=2)
for direction,tgt in [('northbound',16844.9),('southbound',24806.6)]:
 q=min([x for x in camera if x['direction']==direction],key=lambda x:abs(x['station']-tgt));pos=np.array(q['roadRD']);t=np.array(json.load(open(r/'scheveningen-source-harbour-cluster-HOLD.json'))['centerRD']);d.line([pix(pos),pix(t)],fill='#f8e8a2',width=2);x,y=pix(pos);d.ellipse((x-5,y-5,x+5,y+5),fill='#f8e8a2');d.text((x+8,y-10),f"{direction[0].upper()} {q['station']/1000:.2f} km",fill='white')
d.text((22,12),'SCHEVENINGEN | bounded 8 exact PDOK harbour-area building parts — HOLD',fill='white');d.text((22,30),'Tan masses; terracotta active BGT mapped cycleway; blue mapped water; source camera axes cyan/pink',fill='#b9d1d8');d.text((22,810),'Actual source group, not a named landmark. Full surroundings, NoData and real road/terrain release remain unverified.',fill='white');im.save(r/'scheveningen-harbour-cluster-source-placement-plan-HOLD.png')
