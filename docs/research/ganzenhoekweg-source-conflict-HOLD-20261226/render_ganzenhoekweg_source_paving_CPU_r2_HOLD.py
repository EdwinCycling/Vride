import pathlib, json, math, hashlib
import numpy as np, rasterio
from rasterio.windows import from_bounds
from shapely.geometry import shape, box, Polygon, LineString
from shapely.ops import unary_union
from shapely import contains_xy
from shapely.affinity import affine_transform
from PIL import Image, ImageDraw
r=pathlib.Path('.').resolve()
src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223'
raw=src/'coast-corridor-native-cache/AHN6_2026_M_84000_463000.TIF'
rows=json.load(open(r/'Ganzenhoekweg-physical-corridor-rows-HOLD.json'))[482:543]
axis=np.array([v['RD'] for v in rows]); z=np.array([v['sourceNAP'] for v in rows])
assert len(rows)==61 and all(v['insidePhysPolygon'] and not v['missingGround'] for v in rows)
G=shape(json.load(open(r/'Ganzenhoekweg-physical-corridor-shape-HOLD.json'))).intersection(LineString(axis).buffer(6,cap_style=2))
# NAP source frame throughout; no mixed vertical datums.
origin=axis[0]; tang=axis[-1]-origin; tang/=np.linalg.norm(tang); normal=np.array([-tang[1],tang[0]])
local=lambda p: affine_transform(p,[*tang,*normal,-origin@tang,-origin@normal])
world=lambda p: p@np.stack([tang,normal])+origin
with rasterio.open(raw) as ds:
 w=from_bounds(84212,463192,84302,463281,transform=ds.transform).round_offsets().round_lengths()
 h=ds.read(1,window=w,masked=True).filled(np.nan).astype(float); tf=ds.window_transform(w)
X=tf.c+tf.a*(np.arange(h.shape[1])+.5);Y=tf.f+tf.e*(np.arange(h.shape[0])+.5)
xx,yy=np.meshgrid(X,Y); V=np.stack([xx,yy,h],axis=-1).reshape(-1,3)
I=np.arange(h.size).reshape(h.shape)
T=np.concatenate([np.stack([I[:-1,:-1],I[1:,:-1],I[:-1,1:]],-1).reshape(-1,3),np.stack([I[1:,1:],I[:-1,1:],I[1:,:-1]],-1).reshape(-1,3)])
P=V[T];P=P[np.isfinite(P).all(axis=(1,2))]; cen=P.mean(axis=1)
N=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); N/=np.linalg.norm(N,axis=1)[:,None]
sun=np.array([-.45,-.5,.75]);sun/=np.linalg.norm(sun); shade=np.clip(N@sun,.05,1)
def mix(a,b):return ((a*73856093)^(b*19349663))&0xffffffff
def brick_color(i,j):
 n=mix(i,j)%18; return (119+n,121+n,118+n)
# Original illustrative grey rectangular paver running bond, not measured bond/carried ortho.
tile=Image.new('RGB',(512,512),(98,99,95));d=ImageDraw.Draw(tile)
for j in range(20):
 for i in range(-1,11):
  x=(i+.5*(j%2))*51.2;y=j*25.6
  d.rectangle((x+1,y+1,x+50.2,y+24.6),fill=brick_color(i%10,j%20))
tile.save(r/'Ganzenhoekweg-paving-stones-representative-r2.png')
def polys(g):
 if g.geom_type=='Polygon':return [g]
 return [v for v in getattr(g,'geoms',[]) if v.geom_type=='Polygon']
painted=[]; overlays={}; bricks=0;brickArea=0
for k in np.flatnonzero(contains_xy(G.buffer(.8),cen[:,0],cen[:,1])):
 p=P[k];ns=N[k];g=G.intersection(Polygon(p[:,:2]))
 if g.is_empty:continue
 def lift(xy):
  return np.column_stack([xy,p[0,2]-((xy[:,0]-p[0,0])*ns[0]+(xy[:,1]-p[0,1])*ns[1])/ns[2]])
 for poly in polys(g):
  if poly.area<1e-10:continue
  painted.append(poly); l=local(poly); q=[(lift(np.asarray(poly.exterior.coords)),(98,99,95),'joint')]
  u0,v0,u1,v1=l.bounds
  for j in range(math.floor(v0/.10),math.ceil(v1/.10)):
   off=.1*(j%2)
   for i in range(math.floor((u0-off)/.20),math.ceil((u1-off)/.20)):
    u=i*.20+off; v=j*.10; b=l.intersection(box(u+.003,v+.003,u+.197,v+.097))
    for bb in polys(b):
     if bb.area<1e-10:continue
     xy=world(np.asarray(bb.exterior.coords));q.append((lift(xy),brick_color(i,j),'brick'));bricks+=1;brickArea+=bb.area
  overlays.setdefault(int(k),[]).extend(q)
area=float(G.area); gap=float(G.difference(unary_union(painted)).area)
print('coincident pavement',area,'gap',gap,'brick clipped polygons',bricks,flush=True)
# Source terrain bare earth (off-pavement NoData remains explicit). Color is illustrative.
W,H=2000,1240;focal=W*.72
base=np.tile([127,124,91],(len(P),1)); variation=np.sin(cen[:,0]*.45)*2+np.cos(cen[:,1]*.3)*2
base=np.clip(base*(.84+.16*shade[:,None])+variation[:,None],0,255).astype('uint8')
views=[]
for rev in [False,True]:
 for index in ([18,20,22] if not rev else [42,40,38]):
  cam=np.r_[axis[index],z[index]+1.65]; j=index+(-14 if rev else 14);look=np.r_[axis[j],z[j]+1.65]
  f=look-cam;f/=np.linalg.norm(f);right=np.cross(f,[0,0,1]);right/=np.linalg.norm(right);up=np.cross(right,f)
  def project(p):
   q=p-cam;dep=q@f;return np.column_stack([W/2+(q@right)/dep*focal,H/2-(q@up)/dep*focal]),dep
  img=Image.new('RGB',(W,H),'#b2c2cd');draw=ImageDraw.Draw(img);flat=img.copy();df=ImageDraw.Draw(flat)
  dep=(P-cam)@f; ids=np.flatnonzero((dep>.20).all(axis=1));ids=sorted(ids,key=lambda k:float(dep[k].mean()),reverse=True)
  def pp(draw,coords,col):
   out,d=project(coords)
   if not (d>.2).all() or out[:,0].max()<0 or out[:,0].min()>W or out[:,1].max()<0 or out[:,1].min()>H:return
   draw.polygon([tuple(t)for t in out],fill=tuple(int(x)for x in col))
  for k in ids:
   p=P[k]; pp(draw,p,base[k]);pp(df,p,base[k])
   for v,c,kind in overlays.get(k,[]):
    pp(draw,v,np.array(c)*(.72+.28*shade[k]))
    if kind=='joint':pp(df,v,np.array([139,139,125])*(.72+.28*shade[k]))
  img=img.resize((1000,620),Image.Resampling.LANCZOS);flat=flat.resize((1000,620),Image.Resampling.LANCZOS)
  for im in (img,flat):
   dd=ImageDraw.Draw(im);dd.rectangle((10,10,805,72),fill='#16212a')
   dd.text((20,20),'HOLD | GANZENHOEKWEG | exact BGT physical surface + NWB centerline + AHN6 NAP',fill='white')
   dd.text((20,39),'60m source contact diagnostic; bare ground, off-path NoData and illustrative paving texture',fill='#bbdbe5')
   dd.text((20,55),('R' if rev else 'F')+f' | source station {rows[index]["station"]:.0f}m | surveyed crown +1.65m',fill='#bbdbe5')
  nm=f'Ganzenhoekweg-source-paving-r2-{"R" if rev else "F"}-{int(rows[index]["station"])}-HOLD.png';img.save(r/nm)
  if index in (20,40):
   cmp=Image.new('RGB',(2000,620));cmp.paste(flat,(0,0));cmp.paste(img,(1000,0));cmp.save(r/f'Ganzenhoekweg-paving-AB-r2-{"R" if rev else "F"}-HOLD.jpg',quality=92)
  views.append(dict(dir='R' if rev else 'F',station=rows[index]['station'],camera=cam.tolist(),look=look.tolist(),path=nm));print(nm,flush=True)
report={'status':'HOLD isolated non-riding source contact CPU proof','sourceRows':len(rows),'sourceGeometryChanged':False,'sourceNAP':True,'physicalWidthMinMedMaxM':[float(np.min([v['physicalWidthM']for v in rows])),float(np.median([v['physicalWidthM']for v in rows])),float(np.max([v['physicalWidthM']for v in rows]))],'physicalSurfaceAreaM2':area,'uncoveredSurfaceM2':gap,'sourceGridM':.5,'clippedPaverPolygons':bricks,'brickAreaM2':brickArea,'views':views,'sourceTileSHA256':hashlib.sha256(raw.read_bytes()).hexdigest(),'limitations':'No runtime, source profile/geometry untouched, representative original texture not measured brick bond; BGT designation conflicts with direct source Dunea and LF/NWB/OSM; no real-world access assurance; bare source ground only; no inferred off-path terrain or vegetation'}
(r/'Ganzenhoekweg-source-paving-CPU-report-r2-HOLD.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
