"""Find open road-to-rail sightlines for repeatable browser checks."""
import argparse
import json
from pathlib import Path
import math
import numpy as np
from scipy.spatial import cKDTree
from tools.albula.compile import Heights, ORIGIN

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--scene',type=Path,required=True)
    p.add_argument('--height-cache',type=Path,required=True)
    p.add_argument('--output',type=Path,required=True)
    a=p.parse_args()
    data=json.loads(a.scene.read_text()); ground=Heights(a.height_cache)
    rail=[];distance=0
    for segment in data['rail']:
        for x,z,y,_ in segment['points']:
            if rail:
                delta=math.hypot(x-rail[-1][0],z-rail[-1][1])
                if delta<.01:continue
                distance+=delta
            rail.append((x,z,y,distance,segment['tunnel']))
    coords=np.array([p[:2] for p in rail]);tree=cKDTree(coords)
    def height(x,z):
        try:return ground.sample(x+ORIGIN[0],ORIGIN[1]-z)
        except (FileNotFoundError,ValueError):return None
    results=[];road_offset=0
    for ei,e in enumerate(data['edges']):
        points=e['points'];profile=e['elevationProfile']
        for i in range(2,len(points)-2,20):
            x,z=points[i];y=profile[i][1]
            dx,dz=points[i+2][0]-points[i-2][0],points[i+2][1]-points[i-2][1]
            norm=math.hypot(dx,dz) or 1;dx/=norm;dz/=norm
            for j in tree.query_ball_point([x,z],450):
                rx,rz,ry,rd,tunnel=rail[j]
                if tunnel:continue
                vx,vz=rx-x,rz-z;d=math.hypot(vx,vz)
                if d<75:continue
                dot=(vx*dx+vz*dz)/d
                if abs(dot)<.77:continue
                clear=True
                for t in np.arange(.08,.98,.05):
                    h=height(x+vx*t,z+vz*t)
                    line=(y+1.65)*(1-t)+(ry+3.1)*t
                    if h is None or h>line-1.0:clear=False;break
                if not clear:continue
                results.append({'edge':ei,'fraction':profile[i][0]/e['lengthMeters'],
                    'reverse':dot<0,'distance':round(d),'railMeters':round(rd),
                    'roadMeters':round(road_offset+profile[i][0]),'angle':round(math.degrees(math.acos(abs(dot))),1)})
        road_offset+=e['lengthMeters']
    # Select separated, near-centreline views for reproducible inspection.
    chosen=[]
    for r in sorted(results,key=lambda v:v['angle']+abs(v['distance']-180)/35):
        if all(abs(r['roadMeters']-s['roadMeters'])>2500 for s in chosen):
            r['trainSeconds']=round(35+(r['railMeters']-70)/11,2);chosen.append(r)
        if len(chosen)>=12:break
    # Choose a departure phase with several possible encounters at a typical
    # cycling speed. The actual encounters depend on the rider's speed.
    road_length=road_offset
    rail_length=distance-70
    period=2*(rail_length/11+35)
    offsets=np.arange(0,period,5)
    times=np.array([(2*road_length-r['roadMeters'] if r['reverse'] else r['roadMeters'])/ (25/3.6)
                    for r in results])
    positions=np.array([r['railMeters'] for r in results])
    bins=np.array([int((2*road_length-r['roadMeters'] if r['reverse'] else r['roadMeters'])//1000) for r in results])
    best=(-1,0)
    for offset in offsets:
        t=(times+offset)%period
        travel=rail_length/11
        d=np.where(t<35,0,np.where(t<35+travel,(t-35)*11,
          np.where(t<70+travel,rail_length,rail_length-(t-70-travel)*11)))+70
        count=len(set(bins[np.abs(d-positions)<85]))
        if count>best[0]:best=(count,float(offset))
    print('Suggested initial train phase',best[1],'seconds,',best[0],'encounter bins')
    a.output.write_text(json.dumps(chosen,indent=2)+'\n')
    print(f'{len(results)} open sightlines; {len(chosen)} checkpoints')
    print(json.dumps(chosen,indent=2))
if __name__=='__main__':main()
