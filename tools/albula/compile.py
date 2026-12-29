"""Compile the Albula corridor from local swisstopo rasters and OSM geometry.

The output includes compressed, independently streamed terrain packs. All
coordinates in the runtime are relative to the LV95 origin. Raw rasters never
enter the repository.
"""
import argparse
from functools import lru_cache
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image
import rasterio
from shapely.geometry import shape, LineString
from shapely.ops import unary_union
from shapely.prepared import prep
from tools.albula.download_terrain import tile_plan

ORIGIN = (2780000, 1167000)
STEP = 5


def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, separators=(',', ':'), ensure_ascii=False) + '\n')


def local(p):
    return [round(p[0]-ORIGIN[0], 2), round(ORIGIN[1]-p[1], 2)]


def tile_id(x, y):
    return f'{int(x)//1000}-{int(y)//1000}'


class Heights:
    def __init__(self, cache):
        self.cache = cache

    @lru_cache(maxsize=32)
    def array(self, tile):
        with rasterio.open(self.cache/'height'/f'{tile}.tif') as ds:
            if ds.crs.to_epsg()!=2056 or ds.shape!=(500,500):
                raise ValueError(f'Unexpected height grid {tile}')
            x,y=map(int,tile.split('-'))
            if tuple(ds.bounds)!=(x*1000,y*1000,(x+1)*1000,(y+1)*1000):
                raise ValueError(f'Incorrect swisstopo tile bounds {tile}: {ds.bounds}')
            return ds.read(1)

    def sample(self, x, y):
        tile=tile_id(x,y)
        data=self.array(tile)
        tx,ty=map(int,tile.split('-'))
        u=np.clip((x-tx*1000)/2-.5,0,499)
        v=np.clip(((ty+1)*1000-y)/2-.5,0,499)
        i,j=int(u),int(v)
        ii,jj=min(499,i+1),min(499,j+1)
        a,b=u-i,v-j
        h=float(data[j,i]*(1-a)*(1-b)+data[j,ii]*a*(1-b)+
                data[jj,i]*(1-a)*b+data[jj,ii]*a*b)
        if not 0<h<6500:
            raise ValueError(f'No valid height at {x},{y}: {h}')
        return h


def structure(tags):
    if tags.get('tunnel') in ('yes','building_passage','true','1'):
        return 'tunnel'
    if tags.get('bridge') not in (None,'no','false','0'):
        return 'bridge'
    return 'ground'


def path_arrays(records, heights):
    xy=np.array([records[0]['xy'][0]]+[s['xy'][1] for s in records],dtype=float)
    distances=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
    raw=np.array([heights.sample(*p) for p in xy])
    types=[structure(r['tags']) for r in records]
    # Ground elevations at tunnel/bridge entrances estimate the continuous deck.
    i=0
    while i<len(types):
        if types[i]=='ground':
            i+=1
            continue
        j=i+1
        while j<len(types) and types[j]==types[i]:
            j+=1
        raw[i:j+1]=np.interp(distances[i:j+1],[distances[i],distances[j]],[raw[i],raw[j]])
        i=j
    return xy,distances,raw,types


def resample_road(records, heights):
    xy,d,h,types=path_arrays(records,heights)
    keep=np.r_[True,np.diff(d)>.001]
    xy,d,h=xy[keep],d[keep],h[keep]
    # A bounded, gentle smoothing of OSM's polyline preserves switchbacks.
    smooth=xy.copy()
    for i in range(1,len(xy)-1):
        target=xy[i]*.75+(xy[i-1]+xy[i+1])*.125
        delta=target-xy[i]
        smooth[i]+=delta*min(1,1.5/(np.linalg.norm(delta) or 1))
    d2=np.r_[0,np.cumsum(np.linalg.norm(np.diff(smooth,axis=0),axis=1))]
    ds=np.r_[np.arange(0,d2[-1],STEP),d2[-1]]
    points=np.column_stack([np.interp(ds,d2,smooth[:,axis]) for axis in (0,1)])
    raw=np.interp(ds,d2,h)
    # A 25 m triangular window suppresses DEM surface noise.
    weights=np.array([1,2,3,4,5,4,3,2,1],dtype=float);weights/=weights.sum()
    filtered=np.convolve(np.pad(raw,4,mode='edge'),weights,mode='valid')
    filtered[0],filtered[-1]=raw[0],raw[-1]
    result=[local(p) for p in points]
    profile=[[round(float(s),3),round(float(y),2)] for s,y in zip(ds,filtered)]
    source=[[round(float(s),3),round(float(y),2)] for s,y in zip(ds,raw)]
    return result,profile,source,ds[-1]


def railway(records, heights):
    xy,d,h,types=path_arrays(records,heights)
    runs=[]
    i=0
    while i<len(types):
        j=i+1
        while j<len(types) and types[j]==types[i]:
            j+=1
        ss=np.r_[np.arange(d[i],d[j],5),d[j]]
        xx=np.interp(ss,d[i:j+1],xy[i:j+1,0])
        yy=np.interp(ss,d[i:j+1],xy[i:j+1,1])
        hh=np.interp(ss,d[i:j+1],h[i:j+1])
        points=[]
        for x,y,z in zip(xx,yy,hh):
            p=local((x,y))
            points.append([*p,round(float(z),2),round(heights.sample(x,y),2)])
        runs.append({'points':points,'tunnel':types[i]=='tunnel','bridge':types[i]=='bridge'})
        i=j
    return runs


def polygons(g):
    if g.geom_type=='Polygon':
        yield g
    elif g.geom_type in ('MultiPolygon','GeometryCollection'):
        for part in g.geoms:
            yield from polygons(part)


def lines(g):
    if g.geom_type=='LineString':
        yield g
    elif g.geom_type in ('MultiLineString','GeometryCollection'):
        for part in g.geoms:
            yield from lines(part)


def features(source, heights, network):
    result=[];water=[];streams=[]
    near_road=prep(unary_union([LineString([leg['forward'][0]['xy'][0]]+
                    [s['xy'][1] for s in leg['forward']]).buffer(85) for leg in network['legs']]))
    for f in source['features']:
        geom=shape(f['geometry'])
        if f['kind']=='stream':
            for line in lines(geom):
                coords=list(line.coords)
                # OSM streams often have sparse nodes. Densify on the DEM.
                sample=[line.interpolate(s) for s in np.r_[np.arange(0,line.length,8),line.length]]
                streams.append({'id':f['id'],'points':[[*local((p.x,p.y)),round(heights.sample(p.x,p.y),2)] for p in sample],
                                'width':float(f['tags'].get('width','3')) if str(f['tags'].get('width','3')).replace('.','',1).isdigit() else 3})
            continue
        for n,poly in enumerate(polygons(geom)):
            if poly.area<2:
                continue
            ring=[local(p) for p in poly.exterior.coords]
            holes=[[local(p) for p in hole.coords] for hole in poly.interiors]
            record={'osmId':f['id']+(f'-{n}' if n else ''),'kind':f['kind'],
                    'ring':ring,'holes':holes,'tags':f['tags']}
            if f['kind']=='building':
                building=f['tags'].get('building')
                model=None
                if building in ('church','chapel'):
                    model='church'
                elif (building in ('house','residential','yes') and 55<poly.area<240 and
                      near_road.intersects(poly) and int(f['id'][1:])%3==0):
                    model='engadine-house'
                if model:
                    rect=list(poly.minimum_rotated_rectangle.exterior.coords)[:4]
                    a,b=max(zip(rect,rect[1:]+rect[:1]),key=lambda pair:math.dist(*pair))
                    length=math.dist(a,b)
                    if length:
                        center=poly.minimum_rotated_rectangle.centroid
                        dx,dy=(b[0]-a[0])/length,(b[1]-a[1])/length
                        cross=[(p[0]-center.x)*(-dy)+(p[1]-center.y)*dx for p in rect]
                        record['model']={'kind':model,'center':local((center.x,center.y)),
                          'length':round(length,2),'width':round(max(cross)-min(cross),2),
                          'angle':round(math.atan2(-dy,dx),5)}
            if f['kind']=='water':
                shore=[heights.sample(*p) for p in list(poly.exterior.coords)[::max(1,len(poly.exterior.coords)//50)]]
                record['surfaceHeight']=round(float(np.median(shore)),2)
                water.append(record)
            else:
                result.append(record)
    return result,water,streams


def terrain_packs(tiles, cache, out, heights):
    out.mkdir(parents=True,exist_ok=True)
    grids={};images={};specs=[];provenance=[]
    for tile in tiles:
        tx,ty=map(int,tile.split('-'))
        key=f'{tx}_{ty+1}'
        # Source raster values are cell-centred, with clamped edge samples.
        src=heights.array(tile).astype(np.float64)
        u=np.clip(np.arange(201)*STEP/2-.5,0,499)
        v=u.copy()
        ix=np.floor(u).astype(int);iy=np.floor(v).astype(int)
        jx=np.minimum(ix+1,499);jy=np.minimum(iy+1,499)
        a=(u-ix)[None,:];b=(v-iy)[:,None]
        h=src[iy[:,None],ix[None,:]]*(1-a)*(1-b)+src[iy[:,None],jx[None,:]]*a*(1-b)+src[jy[:,None],ix[None,:]]*(1-a)*b+src[jy[:,None],jx[None,:]]*a*b
        if not np.all((h>0)&(h<6500)):
            raise ValueError('Invalid tile '+tile)
        grids[key]=h
        with rasterio.open(cache/'image'/f'{tile}.tif') as ds:
            if ds.crs.to_epsg()!=2056 or ds.shape!=(500,500):
                raise ValueError('Unexpected image grid '+tile)
            if tuple(ds.bounds)!=(tx*1000,ty*1000,(tx+1)*1000,(ty+1)*1000):
                raise ValueError(f'Incorrect swisstopo image bounds {tile}: {ds.bounds}')
            rgb=np.moveaxis(ds.read([1,2,3]),0,-1)
        im=Image.fromarray(rgb)
        buf=io.BytesIO();im.save(buf,format='WEBP',quality=86,method=5)
        images[key]=buf.getvalue()
        specs.append({'id':key,'bounds':[tx*1000,ty*1000,(tx+1)*1000,(ty+1)*1000]})
        for layer in ('height','image'):
            provenance.append(json.loads((cache/layer/f'{tile}.json').read_text()))
    # Both neighbouring meshes use the same height at the shared boundary.
    for key in grids:
        x,y=map(int,key.split('_'))
        right=f'{x+1}_{y}'
        south=f'{x}_{y-1}'
        if right in grids:
            edge=(grids[key][:,-1]+grids[right][:,0])/2
            grids[key][:,-1]=edge;grids[right][:,0]=edge
        if south in grids:
            edge=(grids[key][-1,:]+grids[south][0,:])/2
            grids[key][-1,:]=edge;grids[south][0,:]=edge
    index={};packs=[]
    for start in range(0,len(specs),12):
        name=f'pack-{start//12:02d}.gz';blob=bytearray()
        for spec in specs[start:start+12]:
            key=spec['id'];height=np.rint(grids[key]*10).astype('<u2').tobytes()
            image=images[key]
            index[key]={'pack':name,'heightOffset':len(blob),'heightLength':len(height)}
            blob.extend(height)
            index[key].update(imageOffset=len(blob),imageLength=len(image))
            blob.extend(image)
        encoded=gzip.compress(bytes(blob),compresslevel=6,mtime=0)
        (out/name).write_bytes(encoded)
        packs.append({'file':name,'bytes':len(encoded),'sha256':hashlib.sha256(encoded).hexdigest()})
    dump(out/'pack-index.json',{'schema':'vride.albula.packs.v1','tiles':index,'packs':packs})
    return specs,provenance


def main():
    p=argparse.ArgumentParser()
    for key in ('network','features','cache','output'):
        p.add_argument('--'+key,type=Path,required=True)
    a=p.parse_args()
    network=json.loads(a.network.read_text())
    source=json.loads(a.features.read_text())
    heights=Heights(a.cache)
    tiles=tile_plan(a.network)
    specs,provenance=terrain_packs(tiles,a.cache,a.output/'compiled',heights)
    edges=[]
    for i,leg in enumerate(network['legs']):
        points,profile,raw,length=resample_road(leg['forward'],heights)
        forward=[leg['forward'][0]['xy'][0]]+[s['xy'][1] for s in leg['forward']]
        reverse=[leg['reverse'][0]['xy'][0]]+[s['xy'][1] for s in leg['reverse']]
        if forward!=list(reversed(reverse)):
            raise ValueError('Distinct reverse paths require separate edges')
        edges.append({'id':f'albula-road-{i+1}','from':leg['from'],'to':leg['to'],
                      'points':points,'lengthMeters':round(float(length),3),
                      'elevationProfile':profile,'sourceElevationProfile':raw,
                      'allowedDirections':{'forward':True,'reverse':True},
                      'osmWayIds':sorted({s['way'] for s in leg['forward']})})
    fs,water,streams=features(source,heights,network)
    data={'schema':'vride.albula.scene.v1','origin':ORIGIN,
          'terrain':{'stepMeters':STEP,'tiles':specs},
          'ortho':{'tiles':[{'id':s['id']} for s in specs]},
          'anchors':{k:{'name':v['name'],'point':local(v['xy'])} for k,v in network['anchors'].items()},
          'edges':edges,'features':fs,'water':water,'streams':streams,
          'rail':railway(network['rail'],heights)}
    dump(a.output/'compiled'/'compiled.json',data)
    dump(a.output/'compiled'/'source-manifest.json',{'schema':'vride.albula.sources.v1',
        'osm':network['source'],'swisstopo':provenance,'projection':'EPSG:2056',
        'verticalReference':'LN02 (swissALTI3D); bridge and tunnel decks estimated from portals',
        'terrainStepMeters':STEP,'imageResolutionMeters':2,'origin':ORIGIN})
    # ODbL source offer includes the mapped geometry used to make the scene.
    with gzip.GzipFile(filename=str(a.output/'compiled'/'osm-source.json.gz'),mode='wb',mtime=0) as f:
        f.write(json.dumps({'network':network,'features':source},separators=(',',':'),ensure_ascii=False).encode())
    print('Compiled',len(specs),'tiles,',len(fs),'land features,',len(water),'water bodies,',
          len(data['rail']),'rail runs',flush=True)


if __name__=='__main__':
    main()
