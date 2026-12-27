"""Derive local relative 30 m east/north hillside relief from existing official BZ DTM.
A broad local mean datum offset is removed; only measured local residual remains.
No raw elevation grid distributed. Source coverage holes remain missing.
"""
import argparse,base64,hashlib,json,pathlib
import numpy as np,rasterio
A=argparse.ArgumentParser();A.add_argument('--source-dir',type=pathlib.Path,required=True);A.add_argument('--out',type=pathlib.Path,required=True);a=A.parse_args();ROOT=pathlib.Path(__file__).resolve().parents[1]
O=[716527.4756763623,5155429.7860590685];x0=1800;z0=-6600;step=30;nx=161;nz=161;x,z=np.meshgrid(x0+np.arange(nx)*step,z0+np.arange(nz)*step);e=(x+O[0]).flatten();n=(O[1]-z).flatten();values=np.full(e.shape,np.nan)
files=sorted(set([*a.source_dir.glob('bz-*-dtm.tif'),*[q for d in a.source_dir.glob('bz-ring-*-2.5m') for q in d.glob('*.tif')]]));meta=[];inventory=[]
for f in files:
 with rasterio.open(f) as r:
  assert r.crs.to_epsg()==25832;B=r.bounds;inventory.append((r.res[0],str(f),f,B))
for res,_,f,B in sorted(inventory):
 ids=np.flatnonzero(np.isnan(values)&(e>B.left)&(e<B.right)&(n>B.bottom)&(n<B.top));
 if not len(ids):continue
 with rasterio.open(f) as r:
  vv=np.array([v[0] for v in r.sample(zip(e[ids],n[ids]))]);valid=np.isfinite(vv)&(vv>900)&(vv<4000);values[ids[valid]]=vv[valid]
 if valid.any():
  with f.open('rb') as stream:sha=hashlib.file_digest(stream,'sha256').hexdigest()
  meta.append({'file':f.relative_to(a.source_dir).as_posix(),'sha256':sha,'bounds':[B.left,B.bottom,B.right,B.top],'nativeResolutionM':res,'usedNodes':int(valid.sum())})
values=values.reshape((nz,nx));valid=np.isfinite(values);coarseBytes=base64.b64decode(json.loads((ROOT/'assets/simulated-routes/sellaronda.json').read_text())['terrain']);coarse=np.frombuffer(coarseBytes,'<i2').reshape((223,223)).astype(float);u=(x+6660)/60;v=(z+6660)/60;i=np.minimum(221,u.astype(int));j=np.minimum(221,v.astype(int));b=u-i;c=v-j;old=coarse[j,i]*(1-b)*(1-c)+coarse[j,i+1]*b*(1-c)+coarse[j+1,i]*(1-b)*c+coarse[j+1,i+1]*b*c;absolute=values-old
# Remove broad local reference offset from the same authoritative measured samples.
# 1.8km support (sigma 480m): retain local contour, avoid importing vertical datum.
k=np.exp(-.5*(np.arange(-30,31)/16.)**2);k/=k.sum()
def blur(a):
 return np.apply_along_axis(lambda line:np.convolve(line,k,mode='same'),0,np.apply_along_axis(lambda line:np.convolve(line,k,mode='same'),1,a))
weight=blur(valid.astype(float));bias=blur(np.where(valid,absolute,0))/np.maximum(weight,1e-8);residual=absolute-bias;valid&=weight>.45;encoded=np.full(values.shape,-32768,dtype='<i2');encoded[valid]=np.rint(residual[valid]*10).astype('<i2');assert np.max(np.abs(encoded[valid].astype(int)))<32767
out={'schema':'vride.sella-bz-east-flank-relative.v1','originEPSG25832':O,'x0':x0,'z0':z0,'step':step,'nx':nx,'nz':nz,'scale':.1,'missing':-32768,'license':'Provincia Autonoma di Bolzano DTM 2.5m/0.5m regional sources, CC0; see project NOTICE','sourceFiles':meta,'coarseSha256':hashlib.sha256(coarseBytes).hexdigest(),'sourceNodes':int(valid.sum()),'sourceAreaApproxKm2':float(valid.sum()*step*step/1e6),'sourceRelativeRmsM':float(np.sqrt(np.mean(residual[valid]**2))),'sourceBiasRemovedRangeM':[float(np.min(bias[valid])),float(np.max(bias[valid]))],'relative':base64.b64encode(encoded.tobytes()).decode()};a.out.write_text('// Official BZ DTM derived local relief, no absolute elevation data.\nexport const SELLA_FLANK_SOURCE=Object.freeze('+json.dumps(out,separators=(',',':'))+');\n',encoding='utf-8');print('source nodes',valid.sum(),'km2',out['sourceAreaApproxKm2'],'relative RMS',out['sourceRelativeRmsM'],'ranges relative',np.min(residual[valid]),np.max(residual[valid]),'bias',out['sourceBiasRemovedRangeM'],'source files',len(meta),'packet',a.out.stat().st_size)
