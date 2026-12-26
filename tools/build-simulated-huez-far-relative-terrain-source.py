"""Build public Huez far-context source-relative grid and complete mapped-feature protection. Offline only; no raw raster, surveyed source altitude, feature geometry or route changes in output."""
import argparse,base64,hashlib,json,pathlib
import numpy as np
import shapely
from shapely.geometry import shape
p=argparse.ArgumentParser();p.add_argument('--source-dir',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();d=a.source_dir
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest();job=json.loads((d/'huez-bend7-far-context-source-job.json').read_text(encoding='utf-8'));raw=d/job['file'];assert sha(raw)==job['sha256'];h=np.fromfile(raw,dtype='<f4').reshape((1000,1000));assert np.isfinite(h).all() and job['resolutionM']==8
E0,N0,E1,N1=job['bbox'];STEP=16;W=(E1-E0)//STEP+1;H=(N1-N0)//STEP+1;assert W==H==501
# Source 8m pixels centered 4m inside raster; sample shared 16m grid.
y,x=np.meshgrid(np.clip(np.arange(H)*STEP/8-.5,0,998.999999),np.clip(np.arange(W)*STEP/8-.5,0,998.999999),indexing='ij');iy=np.floor(y).astype(int);ix=np.floor(x).astype(int);u=x-ix;v=y-iy;s=(h[iy,ix]*(1-u)+h[iy,ix+1]*u)*(1-v)+(h[iy+1,ix]*(1-u)+h[iy+1,ix+1]*u)*v
relative=np.rint((s-np.median(s))*10);assert relative.min()>-32768 and relative.max()<32767;relative=relative.astype('<i2')
manifest_path=d/'huez-far-context-protection'/'manifest.json';manifest=json.loads(manifest_path.read_text(encoding='utf-8'));assert len(manifest['jobs'])==len(manifest['planned'])==20 and not manifest['stop'] and manifest['dtmSHA256']==job['sha256'];required={'surface_hydrographique','troncon_hydrographique','batiment','construction_lineaire','construction_ponctuelle'};features={};source_jobs=[];count=0
for quadrant in range(4):
 i=quadrant%2;j=quadrant//2;box=[E0+i*4000-15,N0+j*4000-15,E0+(i+1)*4000+15,N0+(j+1)*4000+15];assert {q['feature'] for q in manifest['jobs'] if q['group']==quadrant and q['bbox']==box}==required
for q in manifest['jobs']:
 f=d/'huez-far-context-protection'/q['file'];assert sha(f)==q['sha256'];doc=json.loads(f.read_text(encoding='utf-8'));assert doc['numberMatched']==doc['numberReturned']==len(doc['features'])==q['numberMatched'];count+=len(doc['features']);source_jobs.append({'source':q['url'],'sha256':q['sha256'],'feature':q['feature'],'bbox':q['bbox'],'numberMatched':q['numberMatched'],'retrievedAtUtc':q['retrievedAtUtc']})
 for n,feature in enumerate(doc['features']):
  assert feature.get('geometry') is not None;identifier=(q['feature'],str(feature.get('id',feature.get('properties',{}).get('cleabs',f'{q["file"]}-{n}'))));g=shape(feature['geometry']);assert not g.is_empty
  features[identifier]=shapely.union(features[identifier],g) if identifier in features else g
protect=shapely.union_all([g.buffer(8,quad_segs=12) for g in features.values()]);shapely.prepare(protect);yy,xx=np.meshgrid(N1-np.arange(H-1)*STEP,E0+np.arange(W-1)*STEP,indexing='ij');mask=shapely.intersects(protect,shapely.box(xx,yy-STEP,xx+STEP,yy));assert mask.any() and not mask.all()
out={'schema':'vride.huez-far-relative-terrain.v1','sourceCrs':'EPSG:2154','boundsEPSG2154':job['bbox'],'originEPSG2154':[954495.8,6459032.305],'sampleStepM':STEP,'width':W,'height':H,'relativeScaleM':.1,'relativeHeights':base64.b64encode(relative.tobytes()).decode(),'protectedMask':base64.b64encode(np.packbits(mask.ravel(),bitorder='little').tobytes()).decode(),'protectedCount':int(mask.sum()),'maskBufferM':8,'sourceRasterSHA256':job['sha256'],'sourceRasterURL':job['url'],'sourceRasterRetrievedAtUtc':job['retrievedAtUtc'],'sourceProtectionManifestSHA256':sha(manifest_path),'sourceProtectionEntries':count,'uniqueProtectedFeatures':len(features),'sourceProtectionJobs':source_jobs,'sourceRasterPixelM':8,'sourceLicense':'IGN LiDAR HD and BD TOPO, Licence Ouverte 2.0','sourceAbsoluteElevationImported':False,'visualOnly':True}
a.out.write_text('// Public source-derived RELATIVE terrain samples; no absolute source altitude or raw source geometry.\nexport const HUEZ_FAR_RELATIVE_TERRAIN_SOURCE='+json.dumps(out,separators=(',',':'),ensure_ascii=False)+';\n',encoding='utf-8');print(json.dumps({'grid':[W,H],'protectedEntries':count,'uniqueProtectedFeatures':len(features),'protectedCells':out['protectedCount'],'packetBytes':a.out.stat().st_size,'sha256':sha(a.out)},indent=2))
