"""Reproject Mapzen SRTM into background-only Albula context and horizon grids."""
import argparse
import gzip
import hashlib
import json
import tempfile
from pathlib import Path
import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling
from tools.albula.compile import Heights


def compile_grid(bounds,step,inputs,cache,out):
    west,south,east,north=bounds
    width,height=(east-west)//step+1,(north-south)//step+1
    transform=from_origin(west-step/2,north+step/2,step,step)
    grid=np.full((height,width),np.nan,dtype='float32')
    records=[]
    with tempfile.TemporaryDirectory(prefix='albula-srtm-') as tmp:
        for path in inputs:
            name=path.name[:-3]
            raw=gzip.open(path,'rb').read(26_000_000)
            if len(raw) not in (1201*1201*2,3601*3601*2):
                raise ValueError(f'Invalid HGT {path}')
            target=Path(tmp)/name
            target.write_bytes(raw)
            with rasterio.open(target) as ds:
                if ds.crs.to_epsg()!=4326:
                    raise ValueError(f'Invalid HGT projection {path}')
                temp=np.full_like(grid,np.nan)
                reproject(rasterio.band(ds,1),temp,src_transform=ds.transform,src_crs=ds.crs,
                          src_nodata=ds.nodata,dst_transform=transform,dst_crs='EPSG:2056',
                          dst_nodata=np.nan,resampling=Resampling.bilinear)
                ok=np.isfinite(temp)&~np.isfinite(grid)
                grid[ok]=temp[ok]
            records.append({'file':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
                'url':f'https://elevation-tiles-prod.s3.amazonaws.com/skadi/{path.name[:3]}/{path.name}'})
    heights=Heights(cache)
    differences=[]
    # Estimate only the local median difference. This is not a geoid conversion.
    for tile in sorted((cache/'height').glob('*.tif')):
        x,y=map(int,tile.stem.split('-'))
        for e,n in ((x*1000+250,y*1000+750),(x*1000+750,y*1000+250)):
            i,j=round((e-west)/step),round((north-n)/step)
            if 0<=i<width and 0<=j<height and np.isfinite(grid[j,i]):
                delta=heights.sample(west+i*step,north-j*step)-float(grid[j,i])
                if abs(delta)<30:
                    differences.append(delta)
    offset=float(np.median(differences)) if differences else 0
    valid=np.isfinite(grid)&(grid>=-30)&(grid<=6000)
    values=np.full(grid.shape,65535,dtype='<u2')
    values[valid]=np.rint(np.maximum(0,grid[valid]+offset)*10).astype('<u2')
    payload=values.tobytes()
    out.mkdir(parents=True,exist_ok=True)
    (out/'terrain.u16').write_bytes(payload)
    meta={'schema':'vride.albula.context.v1','projection':'EPSG:2056',
          'bounds':bounds,'width':width,'height':height,'stepMeters':step,
          'encoding':'uint16-le-decimetres','noData':65535,
          'sha256':hashlib.sha256(payload).hexdigest(),
          'source':'Mapzen Terrain Tiles via AWS, SRTM',
          'sourceUrl':'https://registry.opendata.aws/terrain-tiles/',
          'citationUrl':'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
          'sourceFiles':records,'verticalDatum':'EGM96 with local median adjustment',
          'localOffsetMeters':round(offset,3),'offsetSamples':len(differences),
          'use':'Background only, never road profiles or train elevations',
          'validFraction':round(float(valid.mean()),4)}
    (out/'terrain.json').write_text(json.dumps(meta,indent=2)+'\n')
    print(out,meta['validFraction'],meta['localOffsetMeters'],flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--inputs',required=True,type=Path)
    p.add_argument('--cache',required=True,type=Path)
    p.add_argument('--output',required=True,type=Path)
    a=p.parse_args()
    inputs=sorted(a.inputs.glob('*.hgt.gz'))
    if len(inputs)!=12:
        raise ValueError('Expected the 12 documented HGT tiles')
    compile_grid([2735000,1130000,2835000,1205000],100,inputs,a.cache,a.output/'context')
    compile_grid([2690000,1085000,2880000,1250000],200,inputs,a.cache,a.output/'horizon')
