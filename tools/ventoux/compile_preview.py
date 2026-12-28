"""Build a local, explicitly partial preview from genuine available IGN tiles.

Only contiguous road sections with terrain coverage are included. Preview
outputs cannot be promoted by the world adapter.
"""
import argparse, json, math
from pathlib import Path
import numpy as np
from import_lidar import load_source, tile_plan, rounded_road, station, compile_study

def preview_source(source, tile_dir, min_length=150):
    root=Path(tile_dir)
    available={t['id'] for t in tile_plan(source)
      if (root/t['filename']).is_file() or (root/t['filename'].replace('_MNT_O_','_MNT_')).is_file()}
    if not available: raise ValueError('No planned IGN tiles available')
    ox,oy=source['origin'];nodes=dict(source['nodes']);edges=[];itineraries={};routes=[]
    def covered(x,z):
        # Leave space for rounding and terrain sampling at the edge of coverage.
        return all(f'{math.floor((ox+x+dx)/1000):04d}_{math.floor((oy-z+dy)/1000)+1:04d}' in available
                   for dx in (-12,12) for dy in (-12,12))
    for edge in source['edges']:
        p=rounded_road(edge['points']);s=station(p);n=max(1,math.ceil(s[-1]/5))
        distances=np.linspace(0,s[-1],n+1)
        xy=np.column_stack([np.interp(distances,s,p[:,0]),np.interp(distances,s,p[:,1])])
        mask=[covered(x,z) for x,z in xy];start=None;part=0
        for i,ok in enumerate(mask+[False]):
            if ok and start is None: start=i
            if ok or start is None: continue
            end=i-1
            if distances[end]-distances[start]>=min_length:
                eid=f"preview-{edge['id']}-{part}";part+=1
                a=edge['from'] if start==0 else eid+'-a'
                b=edge['to'] if end==len(xy)-1 else eid+'-b'
                for node,index in ((a,start),(b,end)):
                    if node not in nodes: nodes[node]={'point':np.round(xy[index],2).tolist()}
                pts=np.round(xy[start:end+1],2).tolist()
                length=float(distances[end]-distances[start])
                edges.append({**edge,'id':eid,'from':a,'to':b,'points':pts,'lengthMeters':length})
                itineraries[eid]=[eid]
                routes.append({'id':eid,'name':eid,'kind':'preview','parts':[eid]})
                if edge.get('allowedDirections',{}).get('reverse'):
                    itineraries[eid+'-back']=['-'+eid]
                    routes.append({'id':eid+'-back','name':eid+'-back','kind':'preview','parts':[eid+'-back']})
            start=None
    if not edges: raise ValueError('No contiguous covered road sections')
    result={**source,'nodes':nodes,'edges':edges,'itineraries':itineraries,'previewRoutes':routes}
    missing=[t['id'] for t in tile_plan(result,0) if t['id'] not in available]
    if missing: raise ValueError('Rounded preview crosses missing tiles: '+', '.join(missing))
    return result

def compile_preview(source, tiles, output):
    partial=preview_source(source,tiles)
    directory=Path(tiles)
    available=[t for t in tile_plan(source) if (directory/t['filename']).is_file()
      or (directory/t['filename'].replace('_MNT_O_','_MNT_')).is_file()]
    # Include the available surroundings as terrain, without inventing road
    # coverage where a tile is missing.
    compile_study(partial,tiles,output,buffer_m=0,step=5,extra_tiles=available)
    manifest=Path(output)/'compiled.json'
    data=json.loads(manifest.read_text(encoding='utf-8'))
    data['schema']='vride.ventoux.preview.v1'
    data['terrain']['coverage']='partial, local review only'
    by_id={e['id']:e for e in data['edges']}
    for route in data['previewRoutes']:
        edge=by_id[route['id'].removesuffix('-back')]
        reverse=route['id'].endswith('-back')
        profile=edge['elevationProfile']
        start,end=(profile[-1][1],profile[0][1]) if reverse else (profile[0][1],profile[-1][1])
        center=edge['points'][len(edge['points'])//2]
        name,node=min(data['anchors'].items(),key=lambda item:math.dist(center,data['nodes'][item[1]]['point']))
        label={'bedoin':'Bédoin','malaucene':'Malaucène','sault':'Sault','summit':'Sommet','reynard':'Chalet Reynard'}[name]
        route['name']=f"{label} · {edge['lengthMeters']/1000:.1f} km · {start:.0f}–{end:.0f} m · {'terug' if reverse else 'heen'}"
    manifest.write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
    return len(data['edges'])

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--source',required=True);p.add_argument('--tiles',required=True);p.add_argument('--output',required=True)
    a=p.parse_args()
    print('Compiled local preview sections',compile_preview(load_source(a.source),a.tiles,a.output))
