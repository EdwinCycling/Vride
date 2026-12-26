"""Build sparse public source-relative 10m Glandon N terrain tiles and complete mapped-feature protection. Offline only; no absolute source altitude or raw rasters/feature coordinates in output."""
import argparse,base64,hashlib,json,pathlib
import numpy as np
import shapely
from shapely.geometry import shape
p=argparse.ArgumentParser();p.add_argument('--source-dir',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();d=a.source_dir
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest();dtm_path=d/'glandon-full-dtm'/'manifest.json';mask_path=d/'glandon-full-protection'/'manifest.json';dtm=json.loads(dtm_path.read_text(encoding='utf-8'));protection=json.loads(mask_path.read_text(encoding='utf-8'));assert len(dtm['jobs'])==len(dtm['plannedTiles'])==30 and not dtm['stop'];assert len(protection['jobs'])==len(protection['planned'])==25 and not protection['stop'] and protection['dtmManifestSHA256']==sha(dtm_path)
# Coordinates are global integer 10m samples. Each tile contributes its own
# pixel-center interpolation; coincident nodes across adjacent tiles have one
# shared value. At unshared outer edges the runtime excludes 10m, so clipped
# samples cannot alter unmeasured ground.
STEP=10;N=100;W=N+1;tiles=[];sample_sums={};sample_count={};all_heights=[]
y,x=np.meshgrid(np.clip(np.arange(W)*STEP-.5,0,998.999999),np.clip(np.arange(W)*STEP-.5,0,998.999999),indexing='ij');iy=np.floor(y).astype(int);ix=np.floor(x).astype(int);u=x-ix;v=y-iy
for job in sorted(dtm['jobs'],key=lambda j:j['bbox']):
 f=d/'glandon-full-dtm'/job['file'];assert sha(f)==job['sha256'];h=np.fromfile(f,dtype='<f4').reshape((1000,1000));assert np.isfinite(h).all();e0,n0,e1,n1=job['bbox'];assert e1-e0==n1-n0==1000 and job['resolutionM']==1
 vals=(h[iy,ix]*(1-u)+h[iy,ix+1]*u)*(1-v)+(h[iy+1,ix]*(1-u)+h[iy+1,ix+1]*u)*v;all_heights.append(vals.ravel());indices=[]
 for j in range(W):
  for i in range(W):
   key=(e0+i*STEP,n1-j*STEP);indices.append(key);sample_sums[key]=sample_sums.get(key,0.)+float(vals[j,i]);sample_count[key]=sample_count.get(key,0)+1
 tiles.append({'bbox':job['bbox'],'indices':indices,'sourceSHA256':job['sha256'],'sourceURL':job['url'],'sourceRetrievedAtUtc':job['retrievedAtUtc']})
# A single unrecorded reference for all tiles; exact shared rounded differences.
reference=float(np.median(np.concatenate(all_heights)));relative={k:int(np.rint((v/sample_count[k]-reference)*10)) for k,v in sample_sums.items()};assert min(relative.values())>-32768 and max(relative.values())<32767
# Full bbox coverage for each tile and every feature class (15m extra margin).
required={'surface_hydrographique','troncon_hydrographique','batiment','construction_lineaire','construction_ponctuelle'};features={};source_jobs=[];count=0
for job in protection['jobs']:
 f=d/'glandon-full-protection'/job['file'];assert sha(f)==job['sha256'];j=json.loads(f.read_text(encoding='utf-8'));assert j['numberMatched']==j['numberReturned']==len(j['features'])==job['numberMatched'];count+=len(j['features']);source_jobs.append({k:job[k] for k in ['source' ] if k in job}|{'source':job['url'],'sha256':job['sha256'],'feature':job['feature'],'bbox':job['bbox'],'numberMatched':job['numberMatched'],'retrievedAtUtc':job['retrievedAtUtc']})
 for n,feature in enumerate(j['features']):
  assert feature.get('geometry') is not None
  identifier=(job['feature'],str(feature.get('id',feature.get('properties',{}).get('cleabs',f'{job["file"]}-{n}'))));g=shape(feature['geometry']);assert not g.is_empty
  # Same feature may straddle query windows. Union duplicates conservatively.
  if identifier in features:features[identifier]=shapely.union(features[identifier],g)
  else:features[identifier]=g
protect=shapely.union_all([g.buffer(8,quad_segs=12) for g in features.values()]);shapely.prepare(protect)
for t in tiles:
 e0,n0,e1,n1=t['bbox'];classes={q['feature'] for q in protection['jobs'] if q['bbox'][0]<=e0-8 and q['bbox'][1]<=n0-8 and q['bbox'][2]>=e1+8 and q['bbox'][3]>=n1+8};assert classes==required,(t['bbox'],classes)
 h=np.array([relative[k] for k in t.pop('indices')],dtype='<i2');yy,xx=np.meshgrid(n1-np.arange(N)*STEP,e0+np.arange(N)*STEP,indexing='ij');mask=shapely.intersects(protect,shapely.box(xx,yy-STEP,xx+STEP,yy));t['relativeHeights']=base64.b64encode(h.tobytes()).decode();t['protectedMask']=base64.b64encode(np.packbits(mask.ravel(),bitorder='little').tobytes()).decode();t['protectedCount']=int(mask.sum())
out={'schema':'vride.glandon-n-full-relative-terrain.v1','sourceCrs':'EPSG:2154','originEPSG2154':[954495.8,6459032.305],'sampleStepM':STEP,'tileSideM':1000,'tileWidth':W,'relativeScaleM':.1,'maskBufferM':8,'sourceAbsoluteElevationImported':False,'visualOnly':True,'sourceLicense':'IGN LiDAR HD and BD TOPO, Licence Ouverte 2.0','sourceDTMManifestSHA256':sha(dtm_path),'sourceProtectionManifestSHA256':sha(mask_path),'sourceProtectionEntries':count,'uniqueProtectedFeatures':len(features),'sourceProtectionJobs':source_jobs,'protectedCellCount':sum(t['protectedCount'] for t in tiles),'tiles':tiles}
a.out.write_text('// Public source-derived RELATIVE terrain samples; no absolute source altitude, original rasters or feature geometry.\nexport const GLANDON_FULL_RELATIVE_TERRAIN_SOURCE='+json.dumps(out,separators=(',',':'),ensure_ascii=False)+';\n',encoding='utf-8');print(json.dumps({'tiles':len(tiles),'sampleNodes':len(relative),'sharedNodes':sum(v>1 for v in sample_count.values()),'protectedEntries':count,'uniqueProtectedFeatures':len(features),'protectedCells':out['protectedCellCount'],'packetBytes':a.out.stat().st_size,'sha256':sha(a.out)},indent=2))
