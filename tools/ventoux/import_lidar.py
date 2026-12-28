"""Plan 1 km LiDAR tiles and compile locally supplied IGN GeoTIFFs. No network access."""
import argparse, json, math, hashlib, tempfile
from functools import lru_cache
from pathlib import Path
import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, box

def is_lambert93(crs):
    """IGN's WMS GeoTIFF may omit EPSG authority IDs and the RGF93 datum."""
    if crs is None: return False
    if crs.to_epsg()==2154: return True
    from pyproj import CRS
    try:
        candidate=CRS.from_wkt(crs.to_wkt())
        if candidate.name!='EPSG:2154' or not candidate.is_projected: return False
        op=candidate.coordinate_operation
        if not op or op.method_name not in ('Lambert Conic Conformal (2SP)','Lambert Conic Conformal (2SP) Belgium'): return False
        expected={'Latitude of false origin':46.5,'Longitude of false origin':3.,
          'Latitude of 1st standard parallel':49.,'Latitude of 2nd standard parallel':44.,
          'Easting at false origin':700000.,'Northing at false origin':6600000.}
        actual={p.name:p.value for p in op.params}
        return (all(k in actual and abs(actual[k]-v)<1e-7 for k,v in expected.items())
          and all(abs(axis.unit_conversion_factor-1)<1e-9 for axis in candidate.axis_info)
          and abs(candidate.ellipsoid.semi_major_metre-6378137)<.01
          and abs(candidate.ellipsoid.inverse_flattening-298.257222101)<.0001)
    except (ValueError,TypeError,AttributeError): return False

def load_source(path):
    d=json.loads(Path(path).read_text(encoding='utf-8-sig'))
    if d.get('schema')!='vride.ventoux.study.v1' or d.get('projection')!='EPSG:2154':
        raise ValueError('Unexpected source schema/projection')
    return d

def tile_plan(source, buffer_m=500, itineraries=None):
    if buffer_m<0: raise ValueError('Buffer must be non-negative')
    ox,oy=source['origin']
    edges=source['edges']
    if itineraries:
        unknown=set(itineraries)-set(source.get('itineraries',{}))
        if unknown: raise ValueError('Unknown itineraries: '+', '.join(sorted(unknown)))
        ids={token.lstrip('-') for name in itineraries for token in source['itineraries'][name]}
        edges=[e for e in edges if e['id'] in ids]
    if not edges: raise ValueError('No roads selected')
    lines=[LineString([(ox+x,oy-z) for x,z in e['points']]) for e in edges]
    tree=STRtree(lines)
    x0=min(l.bounds[0] for l in lines)-buffer_m; x1=max(l.bounds[2] for l in lines)+buffer_m
    y0=min(l.bounds[1] for l in lines)-buffer_m; y1=max(l.bounds[3] for l in lines)+buffer_m
    tiles=[]
    for ix in range(math.floor(x0/1000),math.floor(x1/1000)+1):
        for iy in range(math.floor(y0/1000)+1,math.ceil(y1/1000)+1):
            area=box(ix*1000,(iy-1)*1000,(ix+1)*1000,iy*1000)
            if len(tree.query(area,predicate='dwithin',distance=buffer_m)):
                name=f'LHD_FXX_{ix:04d}_{iy:04d}_MNT_O_0M50_LAMB93_IGN69.tif'
                tiles.append({'id':f'{ix:04d}_{iy:04d}','filename':name,
                              'bounds':[ix*1000,(iy-1)*1000,(ix+1)*1000,iy*1000]})
    return tiles

def rounded_road(points):
    """Quadratic fillets stay within 8 m of OSM controls; endpoints stay exact."""
    pts=np.asarray(points,dtype=float); out=[pts[0]]
    for a,b,c in zip(pts,pts[1:],pts[2:]):
        ab=b-a; bc=c-b; la=np.linalg.norm(ab); lb=np.linalg.norm(bc)
        if la<.01 or lb<.01: continue
        cut=min(8.,la*.25,lb*.25)
        p=b-ab/la*cut; q=b+bc/lb*cut
        out.append(p)
        for t in (.25,.5,.75,1.):
            out.append((1-t)**2*p+2*(1-t)*t*b+t*t*q)
    out.append(pts[-1])
    return np.asarray(out)

def station(points):
    return np.r_[0,np.cumsum(np.linalg.norm(np.diff(points,axis=0),axis=1))]

def compile_study(source, tile_dir, out_dir, buffer_m=500, step=10, extra_tiles=()):
    import rasterio
    if step not in (2,5,10,20,25): raise ValueError('Unsupported terrain step')
    planned=tile_plan(source,buffer_m)
    plan=list({t['id']:t for t in [*planned,*extra_tiles]}.values())
    tile_dir=Path(tile_dir); out_dir=Path(out_dir)
    def tile_path(t):
        canonical=tile_dir/t['filename']
        alternate=tile_dir/t['filename'].replace('_MNT_O_','_MNT_')
        return canonical if canonical.is_file() else alternate
    missing=[t['filename'] for t in plan if not tile_path(t).is_file()]
    if missing: raise ValueError(f'{len(missing)} missing IGN tiles; first: {missing[0]}')
    if out_dir.exists(): raise ValueError('Output already exists; choose a new directory: '+str(out_dir))
    out_dir.parent.mkdir(parents=True,exist_ok=True)
    temporary=tempfile.TemporaryDirectory(prefix='ventoux-import-',dir=out_dir.parent)
    stage=Path(temporary.name)
    ox,oy=source['origin']; datasets={}
    try:
        for t in plan:
            path=tile_path(t)
            ds=rasterio.open(path)
            if not is_lambert93(ds.crs) or abs(abs(ds.res[0])-.5)>.001 or abs(abs(ds.res[1])-.5)>.001:
                ds.close(); raise ValueError('Expected 0.5 m EPSG:2154 IGN tile: '+t['filename'])
            if ds.count!=1: ds.close(); raise ValueError('Expected a single elevation band')
            x0,y0,x1,y1=t['bounds']
            if max(abs(ds.bounds.left-x0),abs(ds.bounds.right-x1),abs(ds.bounds.bottom-y0),abs(ds.bounds.top-y1))>.26:
                ds.close(); raise ValueError('Unexpected IGN tile extent: '+t['filename'])
            with path.open('rb') as f:
                digest=hashlib.file_digest(f,'sha256').hexdigest()
            t['sourceSha256']=digest
            t['sourceFilename']=path.name
            metadata=path.with_suffix('.json')
            if metadata.is_file():
                record=json.loads(metadata.read_text(encoding='utf-8-sig'))
                if record.get('name')!=path.stem:
                    ds.close(); raise ValueError('Mismatched IGN metadata: '+t['filename'])
                t['sourceMetadata']=record
            request_metadata=path.with_suffix('.request.json')
            if request_metadata.is_file():
                record=json.loads(request_metadata.read_text(encoding='utf-8-sig'))
                if record.get('sha256','').lower()!=digest:
                    ds.close(); raise ValueError('Mismatched download checksum: '+t['filename'])
                t['downloadMetadata']=record
            datasets[t['id']]=ds
        from rasterio.windows import Window
        @lru_cache(maxsize=128)
        def raster_block(key,br,bc):
            ds=datasets[key]; size=256
            return ds.read(1,window=Window(bc*size,br*size,min(size,ds.width-bc*size),
                                           min(size,ds.height-br*size)),masked=True)
        def sample(x,y):
            key=f'{math.floor(x/1000):04d}_{math.floor(y/1000)+1:04d}'
            ds=datasets.get(key)
            if ds is None: raise ValueError('No tile for '+key)
            row,col=ds.index(x,y)
            # IGN's 50 cm raster has a quarter-metre offset from the tile grid.
            row=max(0,min(ds.height-1,row)); col=max(0,min(ds.width-1,col))
            block=raster_block(key,row//256,col//256)
            v=block[row%256,col%256]
            if np.ma.is_masked(v) or not np.isfinite(v) or not 0<=float(v)<=4000:
                raise ValueError(f'No valid terrain at {x},{y}')
            return float(v)
        edges=[]
        for edge in source['edges']:
            p=rounded_road(edge['points']); s=station(p); length=float(s[-1])
            count=max(1,math.ceil(length/5)); ds=np.linspace(0,length,count+1)
            xy=np.column_stack([np.interp(ds,s,p[:,0]),np.interp(ds,s,p[:,1])])
            raw=np.asarray([sample(ox+x,oy-z) for x,z in xy])
            # Symmetric filtering suppresses raster noise, with exact shared endpoints.
            filtered=raw.copy()
            for i in range(1,len(raw)-1):
                lo=max(0,i-3);hi=min(len(raw),i+4)
                weights=np.exp(-.5*((ds[lo:hi]-ds[i])/8.)**2)
                filtered[i]=np.dot(raw[lo:hi],weights)/weights.sum()
            edges.append({**edge,'points':np.round(xy,2).tolist(),'stations':None,
                          'lengthMeters':round(length,3),
                          'sourceElevationProfile':[[round(float(d),3),round(float(h),2)] for d,h in zip(ds,raw)],
                          'elevationProfile':[[round(float(d),3),round(float(h),2)] for d,h in zip(ds,filtered)]})
        terrain_dir=stage/'tiles';terrain_dir.mkdir()
        for t in plan:
            x0,y0,x1,y1=t['bounds']; n=1000//step+1
            values=np.empty((n,n),dtype='<u2')
            ds=datasets[t['id']]
            xs=np.clip(x0+np.arange(n)*step,x0+.001,x1-.001)
            ys=np.clip(y1-np.arange(n)*step,y0+.001,y1-.001)
            cols=np.floor((xs-ds.transform.c)/ds.transform.a).astype(int)
            rows=np.floor((ys-ds.transform.f)/ds.transform.e).astype(int)
            cols=np.clip(cols,0,ds.width-1);rows=np.clip(rows,0,ds.height-1)
            raster=ds.read(1,masked=True)
            grid=raster[np.ix_(rows,cols)]
            if np.ma.getmaskarray(grid).any() or not np.isfinite(grid).all() or grid.min()<0 or grid.max()>4000:
                raise ValueError('Invalid elevation in '+t['filename'])
            values=np.rint(np.asarray(grid)*10).astype('<u2')
            (terrain_dir/(t['id']+'.u16')).write_bytes(values.tobytes())
        result={**source,'schema':'vride.ventoux.compiled.v1','edges':edges,
                'terrain':{'projection':'EPSG:2154','stepMeters':step,'encoding':'uint16-le-decimetres',
                           'tiles':plan,'source':'IGN LiDAR HD MNT, Licence Ouverte 2.0',
                           'sourceResolutionMeters':0.5,'corridorBufferMeters':buffer_m}}
        (stage/'compiled.json').write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
        stage.rename(out_dir)
    finally:
        for ds in datasets.values(): ds.close()
        temporary.cleanup()

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--source',required=True);p.add_argument('--plan',required=True)
    p.add_argument('--tiles');p.add_argument('--output');p.add_argument('--buffer',type=int,default=500)
    p.add_argument('--itinerary',action='append',help='Plan one named source itinerary; repeat to combine')
    p.add_argument('--step',type=int,default=10)
    a=p.parse_args();source=load_source(a.source)
    if a.itinerary and (a.tiles or a.output): p.error('--itinerary is for planning only; compile the full plan')
    plan=tile_plan(source,a.buffer,a.itinerary)
    Path(a.plan).write_text(json.dumps({'source':'IGN LiDAR HD MNT','license':'Licence Ouverte 2.0',
      'portal':'https://cartes.gouv.fr/telechargement/IGNF_MNT-LIDAR-HD',
      'itineraries':a.itinerary or 'all','tiles':plan},indent=2),encoding='utf-8')
    print(len(plan),'tiles planned')
    if a.tiles or a.output:
        if not (a.tiles and a.output): p.error('--tiles and --output must be supplied together')
        compile_study(source,a.tiles,a.output,a.buffer,a.step)
        print('Compiled',a.output)
