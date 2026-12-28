"""Compile a real, lower-resolution SRTM background for the local study.

SRTM heights are EGM96. An optional median overlap adjustment aligns the
background approximately to the IGN preview. It is not a geoid conversion
and is never used for road profiles.
"""
import argparse
import hashlib
import gzip
import json
import math
import re
import tempfile
import zipfile
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling


def compile_context(source_path, inputs, output, buffer_m=35000, step=100, preview=None, require_full=False):
    if step not in (50,100,200) or buffer_m < 1000:
        raise ValueError("Unsupported context resolution or extent")
    source=json.loads(Path(source_path).read_text(encoding="utf-8"))
    ox,oy=source["origin"]
    points=[p for edge in source["edges"] for p in edge["points"]]
    west=math.floor((ox+min(p[0] for p in points)-buffer_m)/1000)*1000
    east=math.ceil((ox+max(p[0] for p in points)+buffer_m)/1000)*1000
    north=math.ceil((oy-min(p[1] for p in points)+buffer_m)/1000)*1000
    south=math.floor((oy-max(p[1] for p in points)-buffer_m)/1000)*1000
    width=(east-west)//step+1
    height=(north-south)//step+1
    if width*height>8_000_000: raise ValueError("Context extent is too large")
    transform=from_origin(west-step/2,north+step/2,step,step)
    grid=np.full((height,width),np.nan,dtype="float32")
    records=[]
    with tempfile.TemporaryDirectory(prefix="ventoux-srtm-") as tmp:
        for path in map(Path,inputs):
            digest=hashlib.sha256(path.read_bytes()).hexdigest()
            raster=path
            if path.name.lower().endswith(".hgt.gz"):
                name=path.name[:-3]
                if not re.fullmatch(r"[NS][0-9]{2}[EW][0-9]{3}[.]hgt",name,re.I):
                    raise ValueError("Unexpected HGT name")
                raster=Path(tmp)/name
                with gzip.open(path,"rb") as compressed:
                    raw=compressed.read(26_000_000)
                if len(raw) not in (1201*1201*2,3601*3601*2):
                    raise ValueError("Unexpected HGT size")
                raster.write_bytes(raw)
            if path.name.lower().endswith(".hgt.zip"):
                name=path.name[:-4]
                if not re.fullmatch(r"[NS][0-9]{2}[EW][0-9]{3}[.]hgt",name,re.I):
                    raise ValueError("Unexpected HGT name")
                with zipfile.ZipFile(path) as archive:
                    if archive.namelist()!=[name]: raise ValueError("Unexpected HGT archive contents")
                    raster=Path(tmp)/name
                    raster.write_bytes(archive.read(name))
            with rasterio.open(raster) as ds:
                if ds.crs is None or ds.crs.to_epsg()!=4326 or ds.count!=1:
                    raise ValueError("Expected geographic SRTM HGT")
                if ds.width not in (1201,3601) or ds.height!=ds.width:
                    raise ValueError("Unexpected SRTM grid dimensions")
                temp=np.full_like(grid,np.nan)
                reproject(rasterio.band(ds,1),temp,src_transform=ds.transform,src_crs=ds.crs,
                          src_nodata=ds.nodata,dst_transform=transform,dst_crs="EPSG:2154",
                          dst_nodata=np.nan,resampling=Resampling.bilinear)
                ok=np.isfinite(temp)&~np.isfinite(grid)
                grid[ok]=temp[ok]
                records.append({"file":path.name,"sha256":digest,"arcSeconds":3600/(ds.width-1)})
    if not np.isfinite(grid).any(): raise ValueError("No terrain coverage in study")
    if require_full and not np.isfinite(grid).all():
        raise ValueError("Incomplete context coverage")
    differences=[]
    if preview:
        root=Path(preview)
        manifest=json.loads((root/"compiled.json").read_text(encoding="utf-8"))
        detail_step=manifest["terrain"]["stepMeters"]
        n=1000//detail_step+1
        for tile in manifest["terrain"]["tiles"]:
            x0,y0,x1,y1=tile["bounds"]
            detail=np.fromfile(root/"tiles"/(tile["id"]+".u16"),dtype="<u2").reshape(n,n)/10
            for y in range(y1-2*step,y0,-step):
                row=round((north-y)/step)
                if not 0<=row<height: continue
                for x in range(x0+2*step,x1,step):
                    col=round((x-west)/step)
                    if not 0<=col<width or not np.isfinite(grid[row,col]): continue
                    h=detail[round((y1-y)/detail_step),round((x-x0)/detail_step)]
                    if h>=1500 and abs(h-grid[row,col])<100:
                        differences.append(h-float(grid[row,col]))
    offset=float(np.median(differences)) if len(differences)>=20 else 0
    valid=np.isfinite(grid)&(grid>=-30)&(grid<=5500)
    values=np.full(grid.shape,65535,dtype="<u2")
    values[valid]=np.rint(np.maximum(0,grid[valid]+offset)*10).astype("<u2")
    out=Path(output)
    if out.exists(): raise ValueError("Output exists; choose a fresh directory")
    out.mkdir(parents=True)
    payload=values.tobytes()
    (out/"terrain.u16").write_bytes(payload)
    aws=all(record["file"].lower().endswith(".hgt.gz") for record in records)
    metadata={"schema":"vride.ventoux.context.v1","projection":"EPSG:2154",
      "bounds":[west,south,east,north],"width":width,"height":height,"stepMeters":step,
      "encoding":"uint16-le-decimetres","noData":65535,"sha256":hashlib.sha256(payload).hexdigest(),
      "source":"Mapzen Terrain Tiles via AWS" if aws else "NASA/USGS SRTM via ArduPilot SRTM3 mirror","sourceFiles":records,
      "sourceUrl":"https://registry.opendata.aws/terrain-tiles/" if aws else "https://terrain.ardupilot.org/SRTM3/Eurasia/",
      "citationUrl":"https://github.com/tilezen/joerd/blob/master/docs/attribution.md" if aws else "https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm",
      "verticalDatum":"EGM96 with local median adjustment" if len(differences)>=20 else "EGM96",
      "localOffsetMeters":round(offset,3),"offsetSamples":len(differences),
      "use":"distant context only; not a road elevation or a geoid conversion",
      "validFraction":round(float(valid.mean()),4)}
    (out/"terrain.json").write_text(json.dumps(metadata,indent=2),encoding="utf-8")
    return metadata


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--source",required=True);p.add_argument("--input",action="append",required=True)
    p.add_argument("--output",required=True);p.add_argument("--preview")
    p.add_argument("--buffer",type=int,default=35000);p.add_argument("--step",type=int,default=100)
    p.add_argument("--require-full",action="store_true")
    a=p.parse_args()
    print(json.dumps(compile_context(a.source,a.input,a.output,a.buffer,a.step,a.preview,a.require_full),indent=2))
