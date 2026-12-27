"""Derive a relative 30 m Sella high-ridge packet from the exact published DEM.
Input is the public GLO-30 tile reprojected to the existing 445x445 grid.
No raw source raster is copied into the product.
"""
import argparse, base64, hashlib, json
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parents[1]

def main():
 p=argparse.ArgumentParser();p.add_argument('--raw',type=Path,required=True);p.add_argument('--out',type=Path,default=ROOT/'assets/simulated-sella-ridge-source.mjs');a=p.parse_args()
 r=json.loads((ROOT/'assets/simulated-routes/sellaronda.json').read_text());raw=np.load(a.raw);assert raw.shape==(445,445) and raw.dtype==np.float32 and np.isfinite(raw).all();digest=hashlib.sha256(raw.tobytes()).hexdigest();assert digest=='6586a6c27539910e9c007655347ca49ec4079d1bb58224e0d066dc9473e249af'
 blurred=raw.copy()
 for _ in range(2):
  b=np.pad(blurred,1,mode='edge');blurred=(b[:-2,:-2]+2*b[:-2,1:-1]+b[:-2,2:]+2*b[1:-1,:-2]+4*b[1:-1,1:-1]+2*b[1:-1,2:]+b[2:,:-2]+2*b[2:,1:-1]+b[2:,2:])/16
 enc=base64.b64encode(np.rint(blurred[::2,::2]).astype('<i2').tobytes()).decode();assert enc==r['terrain'],'Published coarse DEM changed'
 coarse=np.frombuffer(base64.b64decode(enc),'<i2').reshape((223,223)).astype(float);x,z=np.meshgrid(np.arange(92,263),np.arange(172,323));u=x/2;v=z/2;i=u.astype(int);j=v.astype(int);u-=i;v-=j;base=coarse[j,i]*(1-u)*(1-v)+coarse[j+1,i]*(1-u)*v+coarse[j+1,i+1]*u*v+coarse[j,i+1]*u*(1-v)
 delta=np.rint((raw[z,x]-base)*10).astype('<i2');assert np.max(np.abs(delta))<32767
 out=dict(schema='vride.sella-ridge-relative.v1',originEPSG25832=[716000+r['centerX'],5156000-r['centerZ']],x0=-3900,z0=-1500,nx=171,nz=151,step=30,scale=.1,sourceTile=r['tiles'][0],sourceLicense='Copernicus WorldDEM-30 (DLR 2010–2014, Airbus 2014–2018), provided under COPERNICUS by European Union; see simulated-routes/NOTICE.md',sourceGridSha256=digest,coarseSha256=hashlib.sha256(base64.b64decode(enc)).hexdigest(),relative=base64.b64encode(delta.tobytes()).decode())
 a.out.write_text('// Derived 30m ridge residual, not an absolute elevation grid.\nexport const SELLA_RIDGE_SOURCE=Object.freeze('+json.dumps(out,separators=(',',':'),ensure_ascii=False)+');\n',encoding='utf-8');print('relative nodes',delta.size,'range m',float(delta.min()/10),float(delta.max()/10),'bytes',a.out.stat().st_size)
if __name__=='__main__':main()
