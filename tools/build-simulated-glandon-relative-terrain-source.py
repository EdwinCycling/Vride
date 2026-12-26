"""Build public Glandon N relative LiDAR shape + conservative hydro/structures mask.
No network calls, absolute source altitude, raw source raster, native route or private data in output.
"""
import argparse,base64,hashlib,json,pathlib
import numpy as np
import shapely
from shapely.geometry import shape
p=argparse.ArgumentParser();p.add_argument('--source-dir',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();d=a.source_dir
jobs=json.loads((d/'glandon-forest-corridor-source-jobs.json').read_text(encoding='utf-8'));indexed={q['file']:q for q in jobs};sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
raw=d/'glandon-forest-corridor-1m.bil32';assert sha(raw)==indexed[raw.name]['sha256'];h=np.fromfile(raw,dtype='<f4').reshape((1400,1250));assert np.isfinite(h).all()
E0,N0,E1,N1=949250,6466000,950500,6467400;STEP=5;width=(E1-E0)//STEP+1;height=(N1-N0)//STEP+1
# Source raster pixels are centered 0.5m inside bbox, rows north->south.
y,x=np.meshgrid(np.clip(np.arange(height)*STEP-.5,0,1398.99999),np.clip(np.arange(width)*STEP-.5,0,1248.99999),indexing='ij');iy=np.floor(y).astype(int);ix=np.floor(x).astype(int);u=x-ix;v=y-iy;s=(h[iy,ix]*(1-u)+h[iy,ix+1]*u)*(1-v)+(h[iy+1,ix]*(1-u)+h[iy+1,ix+1]*u)*v
# Drop all absolute source altitude/datum: encode only differences to an
# unrecorded reference median. Runtime differences subtract local corners too.
relative=np.rint((s-np.median(s))*10);assert relative.min()>-32768 and relative.max()<32767;relative=relative.astype('<i2')
mask_files=[];features=[]
for name in ['surface_hydrographique','troncon_hydrographique','batiment','construction_lineaire','construction_ponctuelle']:
 f=d/f'glandon-forest-corridor-{name}.json';m=json.loads(f.read_text(encoding='utf-8'));fs=m.get('features',[]);assert sha(f)==indexed[f.name]['sha256'];features.extend(shape(v['geometry']).buffer(8,quad_segs=12) for v in fs if v.get('geometry'));mask_files.append({'file':f.name,'source':indexed[f.name]['url'],'sha256':sha(f),'features':len(fs)})
protected=shapely.union_all(features);shapely.prepare(protected)
y,x=np.meshgrid(N1-np.arange(height-1)*STEP,E0+np.arange(width-1)*STEP,indexing='ij');cells=shapely.box(x,y-STEP,x+STEP,y);mask=shapely.intersects(protected,cells);bits=np.packbits(mask.ravel(),bitorder='little');assert mask.any() and not mask.all()
# Conservative occupied 5m tiles, not exact source feature geometries; parent
# cell rejects any overlap with blocked tile, preserving all mapped exclusions.
out={'schema':'vride.glandon-n-relative-relief.v1','sourceCrs':'EPSG:2154','boundsEPSG2154':[E0,N0,E1,N1],'originEPSG2154':[954495.8,6459032.305],'sampleStepM':STEP,'width':width,'height':height,'relativeScaleM':.1,'relativeHeights':base64.b64encode(relative.tobytes()).decode(),'protectedMask':base64.b64encode(bits.tobytes()).decode(),'protectedCount':int(mask.sum()),'maskBufferM':8,'sourceRasterSHA256':sha(raw),'sourceRasterURL':indexed[raw.name]['url'],'sourceRasterRetrievedAtUtc':indexed[raw.name]['retrievedAtUtc'],'sourceMaskFiles':mask_files,'sourceOrthoSHA256':indexed['glandon-forest-corridor-ortho.png']['sha256'],'sourceOrthoURL':indexed['glandon-forest-corridor-ortho.png']['url'],'sourceLicense':'IGN LiDAR HD and BD TOPO, Licence Ouverte 2.0','sourceAbsoluteElevationImported':False,'visualOnly':True}
a.out.write_text('// Public source-derived RELATIVE terrain samples, not source heights or activation of held route.\nexport const GLANDON_RELATIVE_TERRAIN_SOURCE='+json.dumps(out,separators=(',',':'),ensure_ascii=False)+';\n',encoding='utf-8');print('relative grid',width,height,'protected mask cells',int(mask.sum()),'mask features',sum(q['features'] for q in mask_files),'packet bytes',a.out.stat().st_size)
