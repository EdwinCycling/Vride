import json,pathlib,base64,numpy as np,hashlib
from shapely.geometry import shape,LineString
from shapely.ops import unary_union,transform
from shapely import contains_xy
from pyproj import CRS,network,Transformer
from pyproj.transformer import TransformerGroup,AreaOfInterest
r=pathlib.Path('.').resolve();src=r.parent/'vride-testritten-20261221/coast-world-wiring-2e0d4a3-qa-20261223/coast-full-bgt-v13-raw'
rev=json.load(open(r/'coast-source-ribbon-north-segment32512-HOLD.json'));origin=rev['originRD']; rd=Transformer.from_crs(4326,28992,always_xy=True).transform
network.set_network_enabled(True);g=TransformerGroup(CRS.from_user_input('EPSG:28992+5709'),CRS.from_user_input('EPSG:4326+3855'),always_xy=True,area_of_interest=AreaOfInterest(3.9,51.9,4.6,52.4),allow_ballpark=False);assert g.best_available and g.transformers;transformer=g.transformers[0]
def b64(a):return base64.b64encode(a.tobytes()).decode()
out={'schema':'vride.coastal-source-context-review.v1','status':'HOLD_NO_RUNTIME','originRD':origin,'sections':[]}
summary=[]
for section,lo,tile in [(rev['sections'][0],32512,'85000_466000')]:
 q=np.load(r/f'coast-routewide-context-{lo}-80m-HOLD.npz');x=q['X'];y=q['Y'];terrain=q['DTM'];surface=q['DSM'];roi=q['roiMask']; expanded=roi.copy();
 for _ in range(4):
  padded=np.pad(expanded,1,constant_values=False);expanded=padded[1:-1,1:-1]|padded[:-2,1:-1]|padded[2:,1:-1]|padded[1:-1,:-2]|padded[1:-1,2:]
 valid=expanded&np.isfinite(terrain)
 xx,yy=np.meshgrid(x,y);good=valid.copy();E=np.zeros_like(terrain,dtype='<f4');_,_,z=transformer.transform(xx[valid],yy[valid],terrain[valid],errcheck=True);E[valid]=z
 assert np.max(abs(z-terrain[valid]))<2
 # Shared exact global raster normals at source vertices; one-sided differences
 # only where actual adjacent finite terrain exists. Do not inpaint heights.
 safe=np.where(valid,E,np.nan).astype(float);left=np.pad(safe,((0,0),(1,0)),constant_values=np.nan)[:,:-1];right=np.pad(safe,((0,0),(0,1)),constant_values=np.nan)[:,1:];up=np.pad(safe,((1,0),(0,0)),constant_values=np.nan)[:-1,:];down=np.pad(safe,((0,1),(0,0)),constant_values=np.nan)[1:,:]
 dx=np.where(np.isfinite(left)&np.isfinite(right),right-left,np.where(np.isfinite(right),(right-safe)*2,np.where(np.isfinite(left),(safe-left)*2,0)))
 dz=np.where(np.isfinite(up)&np.isfinite(down),down-up,np.where(np.isfinite(down),(down-safe)*2,np.where(np.isfinite(up),(safe-up)*2,0)))
 normalField=np.stack([-dx,np.ones_like(dx),-dz],axis=-1);normalField/=np.linalg.norm(normalField,axis=-1,keepdims=True);normalField[~valid]=[0,1,0]
 D=surface-terrain; measured=np.isfinite(D)&valid
 colors=np.tile(np.array([136,136,106],dtype=float),(*terrain.shape,1))
 data=json.load(open(r/f'coast-routewide-context-{lo}-80m-BGT-HOLD.json'));by={}
 for f in data['features']:by.setdefault(f['label'],[]).append(shape(f['geometry']))
 def setcol(m,c):colors[m]=c
 for k,gl in by.items():
  m=contains_xy(unary_union(gl),xx,yy)
  if k.endswith(':duin'):
   # Measured low above-ground height informs representative scrub/sand
   # fraction; no species or exact aerial image used as texture.
   fraction=np.clip((D-.035)/.24,0,1);fraction[~np.isfinite(fraction)]=0
   A=np.array([191,180,144]);B=np.array([77,90,58]);colors[m]=(A+(B-A)*fraction[...,None])[m]
  elif 'grasland' in k:setcol(m,[110,128,83]if 'agrarisch'in k else[103,118,77])
  elif 'bouwland' in k:setcol(m,[122,112,83])
  elif 'rietland' in k:setcol(m,[137,128,82])
  elif 'groenvoorziening' in k:setcol(m,[106,123,83])
  elif 'erf' in k:setcol(m,[154,141,115])
  elif k.startswith('wegdeel'):setcol(m,[150,143,125] if k.endswith(':half verhard') else [105,106,105])
  elif k.startswith('waterdeel'):setcol(m,[89,101,88]) # source terrain only, explicitly NOT a water plane
  elif k.startswith('pand'):setcol(m,[112,111,105]) # no fake building envelope
 # Distinct surrounding mapped walking path/road, not a second bike lane.
 sourceMosaic=json.load(open(r/'coast-routewide-context-648-80m-HOLD.json'))[0]['sourceMosaicTiles']
 for f in (q for tk in sourceMosaic for p in src.glob(f'{tk}-wegdeel-*.json')for q in json.load(open(p))['features']):
  pr=f['properties']
  if not f['geometry']or pr.get('eind_registratie')or pr.get('termination_date')or pr.get('status')!='bestaand':continue
  kind=pr.get('functie')
  if kind not in ['voetpad','rijbaan lokale weg']:continue
  G=transform(rd,shape(f['geometry']));m=contains_xy(G,xx,yy)&valid
  setcol(m,[150,143,125]if kind=='voetpad'and pr.get('fysiek_voorkomen')=='half verhard'else ([128,128,121]if kind=='voetpad'else[109,111,110]))
 variation=(np.sin(xx*1.63+np.cos(yy*.39))*1.4+np.cos(xx*.63-yy*1.23)*1.3)[...,None]
 rgb=np.uint8(np.clip(colors+variation,0,255));rgb[~valid]=0
 # Tiles share exact raster source vertices. Each triangle belongs to one
 # tile; no duplicated interior triangles, no inferred through missing cells.
 chunks=[];N=128
 for i in range(0,len(y)-1,N):
  for j in range(0,len(x)-1,N):
   v=valid[i:min(i+N+1,len(y)),j:min(j+N+1,len(x))]
   if not v.any():continue
   h=E[i:i+v.shape[0],j:j+v.shape[1]].copy();c=rgb[i:i+v.shape[0],j:j+v.shape[1]].copy();n=normalField[i:i+v.shape[0],j:j+v.shape[1]].copy()
   if not np.any(v[:-1,:-1]&v[:-1,1:]&v[1:,:-1])and not np.any(v[1:,1:]&v[:-1,1:]&v[1:,:-1]):continue
   chunks.append({'x0':float(x[j]-origin[0]),'z0':float(origin[1]-y[i]),'nx':v.shape[1]-1,'nz':v.shape[0]-1,'step':.5,'heightLeF32':b64(np.asarray(h,dtype='<f4')),'validU8':b64(v.astype('u1')),'colorU8':b64(c),'normalLeF32':b64(np.asarray(n,dtype='<f4'))})
 out['sections'].append({'key':section['key'],'terrainTiles':chunks,'sourceProfileDatum':'EGM2008','noInpaint':True,'waterSurfaceApproved':False,'buildingSurfaceApproved':False,'representativeMaterialOnly':True})
 summary.append({'key':section['key'],'tiles':len(chunks),'sourceFiniteVertices':int(valid.sum()),'sourceRoiVertices':int(q['roiMask'].sum()),'directExpandedRoiVertices':int(expanded.sum()),'expandedEdgeApronM':2,'sourceGlobalSharedNormalField':True,'sourceDatumShiftMinMaxM':[float(np.min(z-terrain[valid])),float(np.max(z-terrain[valid]))],'sourceLandcover':data['classes'],'sourceContext':json.load(open(r/'coast-routewide-context-648-80m-HOLD.json'))[0]})
 print(section['key'],len(chunks),'tiles',int(valid.sum()),flush=True)
(r/'coast-source-context-648-80m-HOLD.json').write_text(json.dumps(out,separators=(',',':')))
(r/'coast-source-context-648-80m-report-HOLD.json').write_text(json.dumps(summary,indent=2))


