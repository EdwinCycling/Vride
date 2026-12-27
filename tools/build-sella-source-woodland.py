import argparse,base64,collections,hashlib,json,pathlib,struct
import numpy as np,rasterio.features
from rasterio.transform import from_origin
from shapely.geometry import shape,mapping,LineString,box,Point
from PIL import Image,ImageFilter
A=argparse.ArgumentParser();A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--road-axes',type=pathlib.Path,required=True);A.add_argument('--source-poses',type=pathlib.Path,required=True);A.add_argument('--existing',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();a.out.mkdir(exist_ok=True,parents=True)
O=[716527.4756763623,5155429.7860590685];step=12;half=6660;size=1111;tr=from_origin(O[0]-half-6,O[1]+half+6,step,step);ext=box(O[0]-half-6,O[1]-half-6,O[0]+half+6,O[1]+half+6);sets={};meta=[];build={};excluded=[]
landfiles=[*sorted((a.source_dir/'bz-ring-20km-official-land-buildings').glob('landcover-*.json')),*[a.source_dir/n for n in ['bz-gardena-landuse.json','bz-sella-landuse.json','bz-campolongo-landuse.json','pat-pordoi-landcover-2017.json']]]
for f in landfiles:
 raw=f.read_bytes();d=json.loads(raw);bz=not f.name.startswith('pat-');ids=[]
 for q in d['features']:
  prop=q['properties'];c=prop['CODE'] if bz else prop['cod_cs'];k=('BZ' if bz else 'PAT',prop['ID'] if bz else prop['objectid'])
  if c not in ([31500,13100,11220,13300,12000,14100,15100] if bz else [3100]):continue
  g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if not g.intersects(ext):continue
  if c!=(31500 if bz else 3100):excluded.append(g);continue
  if k not in sets or sets[k].area<g.area:sets[k]=g
  ids.append(k[1]);
 meta.append({'file':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'forestFeatures':len(ids)})
print('forest groups',len(sets),'excluded features',len(excluded),flush=True)
for f in sorted((a.source_dir/'bz-ring-20km-official-land-buildings').glob('building-*.json')):
 raw=f.read_bytes();d=json.loads(raw);ids=[]
 for q in d['features']:
  k=q['id'] if 'id' in q else json.dumps(q['properties'],sort_keys=True);g=shape(q['geometry']);g=g if g.is_valid else g.buffer(0)
  if g.is_empty or not g.intersects(ext):continue
  if k not in build or build[k].area<g.area:build[k]=g
  ids.append(k)
 if ids:meta.append({'file':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'buildingFeatures':len(ids)})
print('source buildings',len(build),flush=True)
def raster(gs,all_touched=False):return rasterio.features.rasterize([(mapping(g),1) for g in gs if not g.is_empty],out_shape=(size,size),transform=tr,fill=0,dtype=np.uint8,all_touched=all_touched).astype(bool)
forest=raster(sets.values());ex=raster(excluded,True);buildMask=raster(build.values(),True);mask=forest&~ex&~buildMask
# Entire crown inside mapped forest and clear other source features. Two 12m cell buffer.
interior=np.asarray(Image.fromarray(mask.astype(np.uint8)*255).filter(ImageFilter.MinFilter(5)))>0
roads=json.loads(a.road_axes.read_text());lines=[LineString([(x+O[0],O[1]-z) for x,z in ax]).simplify(1,preserve_topology=False) for ax in roads]
def band(r):return raster([g.buffer(r,quad_segs=4) for g in lines],True)
near,mid,far,close=band(320),band(600),band(1000),band(40);print('road bands rasterized',flush=True)
# Existing exact source pilot and individual source objects exclusions.
old=json.loads(a.existing.read_text());oldg=[box(O[0]+x-12,O[1]-Z-12,O[0]+X+12,O[1]-z+12) for x,z,X,Z in old['buildings']]+[Point(O[0]+x,O[1]-z).buffer(r+8,quad_segs=4) for x,z,r in old['plants']+old['pilot']];oldmask=raster(oldg,True)
v=next(iter(json.loads(a.source_poses.read_text()).values()));h=np.array(v['h']).reshape(v['cells']+1,v['cells']+1);h=np.array(Image.fromarray(h.astype(np.float32)).resize((size,size),Image.Resampling.BILINEAR));dz,dx=np.gradient(h,step,step);slope=np.hypot(dx,dz);eligible=interior&far&~close&~oldmask&(h<2120)&(slope<.58)
rng=np.random.default_rng(20261227);j,i=np.nonzero(eligible);x=i*step-half+rng.uniform(-2,2,len(i));z=j*step-half+rng.uniform(-2,2,len(i));bands=np.where(near[j,i],0,np.where(mid[j,i],1,2));keys=np.floor(x/200).astype(int)*100+np.floor(z/200).astype(int);height=h[j,i];priority=rng.random(len(i));
selected=[];caps=[2900,2200,1400];bandStats=[]
for b,cap in enumerate(caps):
 queues=collections.defaultdict(list)
 for k in np.flatnonzero(bands==b):queues[keys[k]].append(k)
 # Deterministic spatial tiles, variable density by source area, no direction.
 for q in queues.values():q.sort(key=lambda i:priority[i])
 # Weighted round robin: bulk woods receive somewhat denser coverage but spread along whole source route.
 ordered=sorted(queues.values(),key=lambda q:priority[q[0]]);picks=[];level=0
 while len(picks)<cap:
  anyLeft=False
  for q in ordered:
   idx=level
   if idx<len(q):picks.append(q[idx]);anyLeft=True
   if len(picks)>=cap:break
  if not anyLeft:break
  level+=1
 selected.extend(picks);bandStats.append({'band':b,'eligible':int(np.sum(bands==b)),'selected':len(picks),'tiles':len(ordered)})
 # IDs based on stable geographic anchors, not route direction or graphics.
raw=bytearray();types=collections.Counter();heights=[]
for k in sorted(selected,key=lambda k:(round(x[k]*4),round(z[k]*4))):
 alt=float(height[k]);r=float(rng.random());kind=1 if r<(.83 if alt<1800 else .60) else 2
 # Representative spruce/larch regional form, no claimed individual species.
 H=5.0+12.0*float(rng.random());H*=1-.38*max(0,min(1,(alt-1950)/170));H=max(3.2,H);h10=round(H*10);types[kind]+=1;heights.append(h10/10)
 raw.extend(struct.pack('<hhBB',round(x[k]*4),round(z[k]*4),h10,kind))
stats={'originEPSG25832':O,'sourceForestAreaKm2':float(forest.sum()*step*step/1e6),'eligibleAreaKm2':float(eligible.sum()*step*step/1e6),'forestUnique':len(sets),'sourceBuildings':len(build),'candidateCount':len(i),'anchorCount':len(selected),'bandStats':bandStats,'kindCounts':dict(types),'minH':min(heights),'maxH':max(heights),'stepM':step,'maxSourceAltitudeM':2120,'roadBufferM':40,'anchorUnitM':.25,'sourceFiles':meta,'sha256':hashlib.sha256(raw).hexdigest()};print({k:v for k,v in stats.items() if k!='sourceFiles'},flush=True);stats['anchors']=base64.b64encode(raw).decode();(a.out/'simulated-sella-woodland-source.mjs').write_text('// Representative woodland anchors derived from official land-use coverage.\nexport const SELLA_WOODLAND_SOURCE='+json.dumps(stats,separators=(',',':'))+';\n',encoding='utf-8');(a.out/'woodland-meta.json').write_text(json.dumps({k:v for k,v in stats.items() if k!='anchors'},indent=2),encoding='utf-8')
