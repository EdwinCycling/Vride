import json,pathlib,math,hashlib
import numpy as np,rasterio
from shapely.geometry import shape,Polygon,Point,LineString
from shapely.ops import unary_union
from shapely import contains_xy
from rasterio.windows import from_bounds,Window
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223'
raw=src/'coast-full-bgt-v13-raw';status=json.load(open(src/'coast-context-AHN6-DSM-v13-status.json'));T='69000_447000'
local=json.load(open(r/'westland-near-pands-BGT-HOLD.json'));F={}
for f in local:
 pr=f['properties']
 if pr.get('relatieve_hoogteligging')==0:F.setdefault(pr['bag_pnd'],[]).append(shape(f['geometry']))
F={k:unary_union(v)for k,v in F.items()}
data=json.load(open(r/'coast-source-ribbon-window-r2-HOLD.json'));o=data['originRD'];rows=np.asarray(data['sections'][0]['rows'])[:,5:].reshape(-1,5,3);P=rows[:,2,[0,2]].copy();P[:,0]+=o[0];P[:,1]=o[1]-P[:,1];line=LineString(P);guards=rows[:,:,[0,2]].copy();guards[:,:,0]+=o[0];guards[:,:,1]=o[1]-guards[:,:,1];guard=unary_union([Polygon([a[0],a[4],b[4],b[0]])for a,b in zip(guards[:-1],guards[1:])])
def pct(v):return np.percentile(v,[0,5,50,95,100]).tolist()if len(v) else None
out=[]
for file in sorted((r/'westland-3dbag-source-HOLD').glob('*.json')):
 id=file.stem;d=json.load(open(file));j=d['feature'];meta=d['metadata'];V=np.asarray(j['vertices'])*np.asarray(meta['transform']['scale'])+np.asarray(meta['transform']['translate'])
 parts=[];floors=[];roofs=[]
 for key,obj in j['CityObjects'].items():
  if obj['type']!='BuildingPart':continue
  for geom in obj.get('geometry',[]):
   if geom.get('lod')!='2.2' or geom['type']!='Solid':continue
   sem=geom['semantics'];surfaces=sem['surfaces']
   for shell,vals in zip(geom['boundaries'],sem['values']):
    for face,idx in zip(shell,vals):
     v=[V[np.asarray(ring,dtype=int)]for ring in face];kind=surfaces[idx]['type']if idx is not None else'unknown'
     P3=Polygon(v[0][:,:2],[x[:,:2]for x in v[1:]])
     if kind=='GroundSurface':floors.append(P3)
     if kind=='RoofSurface':roofs.append((P3,v))
     parts.append({'kind':kind,'rings':[x.tolist()for x in v]})
 if not floors or not roofs:continue
 G=unary_union(floors);B=F[id];iou=G.intersection(B).area/G.union(B).area;ridge=roofs[0][1][0][:,2];roofBase=float(np.median(np.concatenate([v[0][:,2]for _,v in roofs])));base=float(np.median([v[2]for x in parts if x['kind']=='GroundSurface'for ring in x['rings']for v in ring]));other=unary_union([v for k,v in F.items()if k!=id])
 with rasterio.open(src/'coast-corridor-native-cache'/f'AHN6_2026_M_{T}.TIF') as dtm,rasterio.open(src/status[T]['file']) as dsm:
  b=G.buffer(4).bounds;w=from_bounds(*b,transform=dtm.transform).round_offsets().round_lengths();w=w.intersection(Window(0,0,dtm.width,dtm.height));H=dtm.read(1,window=w,masked=True).filled(np.nan);S=dsm.read(1,window=w,masked=True).filled(np.nan);tf=dtm.window_transform(w)
  x=tf.c+tf.a*(np.arange(H.shape[1])+.5);y=tf.f+tf.e*(np.arange(H.shape[0])+.5);xx,yy=np.meshgrid(x,y)
  mask=contains_xy(G.buffer(-1),xx,yy);roofFinite=mask&np.isfinite(S);edge=contains_xy(G.buffer(2).difference(G.buffer(.55)),xx,yy)&~contains_xy(other,xx,yy);groundFinite=edge&np.isfinite(H)
  delta=S[roofFinite]-roofBase;support=H[groundFinite]-base
  # Each exterior perimeter 1 m point checks exterior ring at 0.5-2m. Require
  # actual finite ground support and not directly sampling adjoining roof.
  outer=LineString(G.exterior.coords);dist=[];sampleHeight=[]
  for s in np.arange(0,outer.length,1.):
   p=outer.interpolate(s);prev=outer.interpolate((s-.5)%outer.length);nxt=outer.interpolate((s+.5)%outer.length);v=np.array([nxt.x-prev.x,nxt.y-prev.y]);v/=max(np.linalg.norm(v),1e-8);normal=v[::-1]*[-1,1]
   if G.contains(Point(p.x+normal[0],p.y+normal[1])):normal=-normal
   opts=[]
   for off in [.55,1.,1.5,2.]:
    q=np.array([p.x,p.y])+off*normal;ix=int(round((q[0]-x[0])/.5));iy=int(round((y[0]-q[1])/.5))
    if 0<=ix<len(x)and 0<=iy<len(y)and np.isfinite(H[iy,ix])and not other.contains(Point(*q))and not G.contains(Point(*q)):opts.append(float(H[iy,ix]))
   if opts:sampleHeight.append(float(np.median(opts)))
  roofDiff=pct(abs(delta));supportP=pct(abs(support));sampleP=pct(np.asarray(sampleHeight)-base)
  stat={'BAG':id,'officialSource':d['links'][0]['href']if d.get('links')else None,'sourceMetadata':meta.get('metadata',{}),'activeBGTIoU':iou,'sourceFootprintM2':G.area,'BGTareaM2':B.area,'roadShoulderClearanceM':float(G.distance(guard)),'baseNAP':base,'roofOfficialNAP':roofBase,'roofDSM2026FinitePct':100*roofFinite.sum()/mask.sum(),'roofDSM2026NAP':pct(S[roofFinite]),'roofAbsDSMvsOfficialM':roofDiff,'roofDSMvsOfficialSignedM':pct(delta),'terrainRingFinitePct':100*groundFinite.sum()/edge.sum(),'terrainRingNAP':pct(H[groundFinite]),'groundBaseDiffAbsM':supportP,'perimeterLengthM':float(outer.length),'perimeterSupportedSamples':len(sampleHeight),'perimeterSignedDeltaM':sampleP,'sourceAttribution':'3DBAG (TU Delft / 3D geoinformation), CC-BY 4.0; official AHN6 2026 NAP and active BGT public source'}
  print(json.dumps({k:v for k,v in stat.items()if k not in ('sourceMetadata','officialSource')},indent=2),flush=True)
  (r/f'westland-roof-{id}-HOLD.npz').write_bytes(b'') if False else None
  np.savez_compressed(r/f'westland-roof-{id}-HOLD.npz',X=x,Y=y,DTM=H,DSM=S,roofMask=mask,roofFinite=roofFinite,groundMask=groundFinite)
  (r/f'westland-roof-{id}-geometry-HOLD.json').write_text(json.dumps({'footprint':G.__geo_interface__,'activeBGT':B.__geo_interface__,'sourceFaces':parts},indent=2))
 out.append(stat)
(r/'westland-greenhouse-source-fit-HOLD.json').write_text(json.dumps(out,indent=2))
