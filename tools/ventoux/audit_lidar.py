"""Audit local IGN coverage along the actual rounded road geometry."""
import argparse, hashlib, json, math
from pathlib import Path
import numpy as np
import rasterio
from import_lidar import is_lambert93, load_source, rounded_road, station, tile_plan

def audit(source, directory, spacing=5):
    directory=Path(directory)
    if spacing<=0: raise ValueError('Spacing must be positive')
    planned=tile_plan(source); datasets={}; inventory=[]
    try:
        for tile in planned:
            path=directory/tile['filename']
            if not path.is_file(): path=directory/tile['filename'].replace('_MNT_O_','_MNT_')
            if not path.is_file(): continue
            ds=rasterio.open(path);datasets[tile['id']]=ds
            if not is_lambert93(ds.crs) or ds.count!=1 or not np.allclose(ds.res,(.5,.5)):
                raise ValueError('Invalid IGN raster: '+path.name)
            if max(abs(a-b) for a,b in zip(ds.bounds,tile['bounds']))>.26:
                raise ValueError('Unexpected bounds: '+path.name)
            with path.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
            meta=path.with_suffix('.json')
            record=json.loads(meta.read_text(encoding='utf-8-sig')) if meta.is_file() else {}
            if record and record.get('name')!=path.stem: raise ValueError('Metadata mismatch: '+path.name)
            inventory.append({'id':tile['id'],'filename':path.name,'sha256':digest,
                'acquisitionStart':record.get('metadata',{}).get('date_debut_acquisition'),
                'acquisitionEnd':record.get('metadata',{}).get('date_fin_acquisition')})
        ox,oy=source['origin']; edges={}
        for edge in source['edges']:
            p=rounded_road(edge['points']);s=station(p);n=max(1,math.ceil(s[-1]/spacing))
            d=np.linspace(0,s[-1],n+1)
            xs=ox+np.interp(d,s,p[:,0]);ys=oy-np.interp(d,s,p[:,1])
            groups={}
            for x,y in zip(xs,ys):
                key=f'{math.floor(x/1000):04d}_{math.floor(y/1000)+1:04d}'
                if key in datasets: groups.setdefault(key,[]).append((float(x),float(y)))
            values=[]
            for key,coords in groups.items():
                ds=datasets[key]
                # The official raster can be offset by a quarter metre at tile edges.
                for x,y in coords:
                    row,col=ds.index(x,y)
                    row=max(0,min(ds.height-1,row));col=max(0,min(ds.width-1,col))
                    v=ds.read(1,window=((row,row+1),(col,col+1)),masked=True)[0,0]
                    if not np.ma.is_masked(v) and np.isfinite(v) and 0<=v<=4000: values.append(float(v))
            edges[edge['id']]={'samples':len(d),'valid':len(values),
                'minMeters':round(min(values),2) if values else None,
                'maxMeters':round(max(values),2) if values else None}
        def summarize(ids):
            records=[edges[k] for k in sorted(set(ids))]
            count=sum(r['samples'] for r in records);valid=sum(r['valid'] for r in records)
            return {'samples':count,'valid':valid,'percent':round(100*valid/count,2) if count else 0}
        itineraries={name:summarize([t.lstrip('-') for t in tokens])
                     for name,tokens in source['itineraries'].items()}
        return {'source':'IGN LiDAR HD MNT','license':'Licence Ouverte 2.0',
            'sampleSpacingMeters':spacing,'plannedTiles':len(planned),'localTiles':len(inventory),
            'allEdges':summarize(edges),'itineraries':itineraries,'inventory':inventory,'edges':edges}
    finally:
        for ds in datasets.values(): ds.close()

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--source',required=True);p.add_argument('--tiles',required=True)
    p.add_argument('--output',required=True);p.add_argument('--spacing',type=float,default=5)
    a=p.parse_args();result=audit(load_source(a.source),a.tiles,a.spacing)
    with Path(a.output).open('x',encoding='utf-8') as f: json.dump(result,f,indent=2,ensure_ascii=False)
    print(json.dumps({k:result[k] for k in ('plannedTiles','localTiles','allEdges')},indent=2))
