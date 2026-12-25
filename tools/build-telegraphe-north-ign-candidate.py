#!/usr/bin/env python3
"""Derive a review-only D902 north climb from independently downloaded public IGN WFS/WMS.
No network, Strava, private QA, source smoothing, terrain-to-road substitution or runtime activation.
"""
import argparse
import bisect
import collections
import hashlib
import json
import math
from pathlib import Path
import struct

WFS='https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=BDTOPO_V3%3Atroncon_de_route&outputFormat=application%2Fjson&srsName=EPSG%3A2154&bbox='
WFS_S=WFS+'968700%2C6458000%2C971200%2C6463900%2CEPSG%3A2154&count=1000'
WFS_N=WFS+'969000%2C6460000%2C974000%2C6468000%2CEPSG%3A2154&count=10000'
WMS='https://data.geopf.fr/wms-r/wms?service=WMS&version=1.3.0&request=GetMap&layers=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&styles=&crs=EPSG%3A2154&format=image%2Fx-bil%3Bbits%3D32&bbox=970160%2C6460640%2C972880%2C6463584&width=340&height=368'
LIC='Licence Ouverte / Open Licence 2.0'
LICENSE_URL='https://github.com/etalab/Licence-Ouverte/blob/master/LO.md'
START=(972681.49979079,6463375.70475091)
GROUND_BOUNDS=(970160,6460640,972880,6463584)
GRID=(340,368)
SNAPSHOT_SHA={
    'fine-2307460.bil32': 'd4a91540af191316e166e2cd869b2f9b7f0e689e1513c234fc255ba3d0d8aeb9',
    'fine-2307579.bil32': '1ce1b870a1753b41ec34c0ea8ad3e9359cd36f70d0929ab2849599d788ea1b9e',
    'fine-2309837.bil32': 'f65b082083aa3597e083cefee46a0a5d08edf4e4ac31e788b3eb2afb5f394b39',
    'fine-2309859.bil32': 'dd711e9070b25273c2a0901c7240d1627255ecedeb0d941a3700a1ff5cda4c73',
    'fine-2309936.bil32': 'f3481ec82c8bcf24458e8e0d0ba7508273f37e993a54bf649cb7428539fc6f18',
    'ign-ground-8m.bil32': '52bd4d72a753aa055981af24803194f4f7eced7503c1bbdf449f06f907d0ba71',
    'ign-roads-north.json': 'e9edff0f784aad52e3874ddf447441d94009036c4a431f6fd30aea175df23ee8',
    'ign-roads.json': 'be87033d9722a138f61af2f88ffc9e48735b4be70fbefe0606b6e5572772acdd',
}

def sha(raw): return hashlib.sha256(raw).hexdigest()
def require(condition,reason):
    if not condition: raise ValueError(reason)
def source_bytes(folder,name):
    raw=(folder/name).read_bytes()
    require(sha(raw)==SNAPSHOT_SHA[name],f'source snapshot changed: {name}; re-review before regeneration')
    return raw
def xy(p): return tuple(p[:2])
def proper_cross(a,b,c,d):
    def side(p,q,r):return (q[1]-p[1])*(r[2]-p[2])-(q[2]-p[2])*(r[1]-p[1])
    return side(a,b,c)*side(a,b,d)<0 and side(c,d,a)*side(c,d,b)<0

def make_candidate(folder):
    all_features={}; inputs=[]
    for name,url,count in [('ign-roads.json',WFS_S,603),('ign-roads-north.json',WFS_N,2797)]:
        raw=source_bytes(folder,name); j=json.loads(raw)
        require(j['numberMatched']==j['numberReturned']==count==len(j['features']),'WFS response incomplete or changed; regenerate and review')
        inputs.append({'file':name,'url':url,'sha256':sha(raw),'timestamp':j['timeStamp'],'featureCount':count})
        for f in j['features']:
            if f['id'] in all_features:
                require(f==all_features[f['id']],'overlapping WFS snapshots disagree')
            all_features[f['id']]=f
    roads={i:f for i,f in all_features.items() if f['properties'].get('cpx_numero')=='D902'}
    graph=collections.defaultdict(list)
    for i,f in roads.items():
        p=f['properties']; c=f['geometry']['coordinates']
        require(f['geometry']['type']=='LineString' and len(c)>1 and all(len(q)==3 and all(math.isfinite(v) for v in q) for q in c),'invalid 3D source edge')
        require(p['precision_altimetrique']==1.5 and p['methode_d_acquisition_altimetrique']=='Photogrammétrie','unverified source road-Z')
        require(p['sens_de_circulation']=='Double sens' and p['prive'] is False and p['etat_de_l_objet']=='En service','direction/access uncertainty')
        graph[xy(c[0])].append(i); graph[xy(c[-1])].append(i)
    require(len(roads)==88 and START in graph and len(graph[START])==1 and sorted(map(len,graph.values()))==[1,1]+[2]*87,'D902 topology changed or branched')
    junction=[f['id'] for f in all_features.values() if f['properties'].get('cpx_numero')=='D1006' and START in (xy(f['geometry']['coordinates'][0]),xy(f['geometry']['coordinates'][-1]))]
    require(len(junction)==2,'D1006 connection not confirmed')
    vertices=[]; edges=[]; last=None; chainage=0; node=START; used=set()
    while True:
        choices=[i for i in graph[node] if i not in used]
        if not choices: break
        require(len(choices)==1,'ambiguous path')
        i=choices[0]; f=roads[i]; p=f['properties']; c=f['geometry']['coordinates']; reverse=xy(c[0])!=node
        if reverse:c=c[::-1]
        require(last is None or c[0]==last,'source XY/Z seam mismatch')
        start=max(0,len(vertices)-1)
        for q in c:
            if last==q:continue
            if last:
                ds=math.hypot(q[0]-last[0],q[1]-last[1]);require(ds>0,'zero horizontal step with elevation change');chainage+=ds
            vertices.append([chainage,*q]);last=q
        edges.append({'id':i,'stableId':p['cleabs'],'startVertex':start,'endVertex':len(vertices)-1,'reversedFromSource':reverse,
                      'relativeGround':int(p['position_par_rapport_au_sol']), 'precisionMeters':p['precision_altimetrique'],
                      'horizontalPrecisionMeters':p['precision_planimetrique'],'widthMeters':p['largeur_de_chaussee'],
                      'twoWay':True,'communeCodes':[p['insee_commune_gauche'],p['insee_commune_droite']],
                      'modified':p['date_modification']})
        used.add(i); node=xy(c[-1])
    require(used==set(roads),'disconnected D902 source')
    peak=max(range(len(vertices)),key=lambda i:vertices[i][3]);require(peak==863,'summit candidate changed; review')
    vertices=vertices[:peak+1];edges=[e for e in edges if e['startVertex']<peak]
    edges[-1]['endVertex']=peak

    # Road is linked photogrammetric Z. Ground below is a separate context sample from the MNT.
    raw=source_bytes(folder,'ign-ground-8m.bil32');w,h=GRID;require(len(raw)==w*h*4,'invalid terrain tile')
    terrain=struct.unpack('<'+'f'*(w*h),raw);require(all(math.isfinite(v) and 500<v<3000 for v in terrain),'unexpected terrain pixel / nodata / byte order')
    xmin,ymin,xmax,ymax=GROUND_BOUNDS
    def ground(x,y):
        cx=(x-xmin)/8-.5;cy=(ymax-y)/8-.5;ix=math.floor(cx);iy=math.floor(cy);rx=cx-ix;ry=cy-iy
        require(0<=ix<w-1 and 0<=iy<h-1,'ground coverage missing')
        a=terrain[iy*w+ix]*(1-rx)+terrain[iy*w+ix+1]*rx
        b=terrain[(iy+1)*w+ix]*(1-rx)+terrain[(iy+1)*w+ix+1]*rx
        return a*(1-ry)+b*ry
    ground_samples=[round(ground(x,y),4) for _,x,y,_ in vertices]
    # Diagnostics, not source modifications: 100m slope window and pointwise circumradius.
    stations=[v[0] for v in vertices]
    def height(s):
        i=bisect.bisect_right(stations,s)-1
        if i==len(vertices)-1:return vertices[i][3]
        a,b=vertices[i:i+2];return a[3]+(b[3]-a[3])*(s-a[0])/(b[0]-a[0])
    grades=[]
    for s in stations:
        lo=max(0,s-50);hi=min(stations[-1],s+50);grades.append((100*(height(hi)-height(lo))/(hi-lo),s))
    radii=[]
    for a,b,c in zip(vertices,vertices[1:],vertices[2:]):
        ab=math.hypot(a[1]-b[1],a[2]-b[2]);bc=math.hypot(b[1]-c[1],b[2]-c[2]);ca=math.hypot(c[1]-a[1],c[2]-a[2]);area2=abs((b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]))
        if area2>1e-8:radii.append((ab*bc*ca/(2*area2),b[0]))
    crossings=[(a[0],c[0]) for i,(a,b) in enumerate(zip(vertices,vertices[1:])) for c,d in zip(vertices[i+2:],vertices[i+3:]) if proper_cross(a,b,c,d)]
    grade_min,grade_max=min(grades),max(grades)
    ascent=sum(max(0,b[3]-a[3]) for a,b in zip(vertices,vertices[1:]));descent=sum(max(0,a[3]-b[3]) for a,b in zip(vertices,vertices[1:]))
    atgrade=[];bridge=[]
    for e in edges:
        j,k=e['startVertex'],e['endVertex']; deltas=[vertices[i][3]-ground_samples[i] for i in range(j,k+1)]
        if e['relativeGround']==1:bridge.append({'id':e['id'],'fromM':stations[j],'toM':stations[k],'roadMinusGroundRangeM':[min(deltas),max(deltas)]})
        else:atgrade.extend(deltas)
    # Five independently fetched 1m terrain patches around the raised-road features.
    # They improve context, but neither MNT product is a deck survey or underpass clearance proof.
    fine_times=['07:40:00','07:40:00','07:40:01','07:40:01','07:40:02']
    for gate,retrieved in zip(bridge,fine_times):
        e=next(e for e in edges if e['id']==gate['id']);j,k=e['startVertex'],e['endVertex'];segment=vertices[j:k+1]
        x0=math.floor(min(p[1] for p in segment))-40;y0=math.floor(min(p[2] for p in segment))-40
        x1=math.ceil(max(p[1] for p in segment))+40;y1=math.ceil(max(p[2] for p in segment))+40
        fw,fh=x1-x0,y1-y0
        fine_url=WMS.split('&bbox=')[0]+'&bbox='+'%2C'.join(map(str,[x0,y0,x1,y1]))+f'&width={fw}&height={fh}'
        name='fine-'+e['id'].split('.')[-1]+'.bil32';fraw=source_bytes(folder,name)
        require(len(fraw)==fw*fh*4,'invalid fine terrain patch')
        fine=struct.unpack('<'+'f'*(fw*fh),fraw)
        require(all(math.isfinite(z) and 500<z<3000 for z in fine),'unexpected fine terrain pixel / nodata')
        def fine_ground(x,y):
            cx=x-x0-.5;cy=y1-y-.5;ix=math.floor(cx);iy=math.floor(cy);rx=cx-ix;ry=cy-iy
            require(0<=ix<fw-1 and 0<=iy<fh-1,'fine ground coverage missing')
            a=fine[iy*fw+ix]*(1-rx)+fine[iy*fw+ix+1]*rx
            b=fine[(iy+1)*fw+ix]*(1-rx)+fine[(iy+1)*fw+ix+1]*rx
            return a*(1-ry)+b*ry
        fine_samples=[round(fine_ground(x,y),4) for _,x,y,_ in segment]
        delta=[p[3]-z for p,z in zip(segment,fine_samples)]
        near=[(p[0],p[3]-round(fine_ground(p[1],p[2]),4)) for i,p in enumerate(vertices) if (i<j or i>k) and x0+.5<=p[1]<x1-.5 and y0+.5<p[2]<=y1-.5]
        gate['fineTerrain']={'url':fine_url,'retrievalTimestampUtc':'2026-12-25T'+retrieved+'Z','rawSha256':sha(fraw),'boundsEPSG2154':[x0,y0,x1,y1],
                           'gridWidthHeight':[fw,fh],'requestedResolutionMeters':1,'validRasterSamples':len(fine),'groundSamplesM':fine_samples,
                           'roadMinusFineGroundRangeM':[min(delta),max(delta)],'nearbyRoadMinusFineGroundRangeM':[min(d for s,d in near),max(d for s,d in near)] if near else None}
    return {'schema':'vride.real-road-source-candidate.v1','id':'telegraphe-north-ign','status':'source-candidate-not-startable','publicCatalogue':False,'trainerEligible':False,
      'source':{'product':'BD TOPO 3.5','serviceLayer':'BDTOPO_V3:troncon_de_route','catalog':'https://www.data.gouv.fr/datasets/bd-topo-r','license':LIC,'licenseUrl':LICENSE_URL,
                'attribution':'IGN — BD TOPO; retrieved 2026-12-25 UTC; derived ordered subset of D902 road vertices, no source changes','crs':'EPSG:2154','privateInputs':False,'osmDerived':False,'inputs':inputs},
      'start':{'description':'Saint-Michel-de-Maurienne, D902 Rue du Galibier at D1006 junction','communeCode':'73261','junctionD1006Ids':sorted(junction)},
      'end':{'description':'Highest linked D902 road vertex on Col du Télégraphe north approach, commune Valloire; pass sign not independently verified','communeCode':'73306'},
      'verticesFormat':['stationHorizontalM','eastingM','northingM','originalRoadZM'],'vertices':vertices,'edges':edges,
      'terrain':{'kind':'bare-earth-context-only','source':'IGN LiDAR HD MNT','catalog':'https://www.data.gouv.fr/datasets/mnt-lidar-hd','license':LIC,'licenseUrl':LICENSE_URL,
                 'url':WMS,'retrievalTimestampUtc':'2026-12-25T07:37:53Z','rawSha256':sha(raw),'boundsEPSG2154':GROUND_BOUNDS,'gridWidthHeight':GRID,'requestedResolutionMeters':8,
                 'nativeProductResolutionMeters':0.5,'sampleMethod':'bilinear over pixel centres; row zero north; float32 little-endian','validRasterSamples':len(terrain),'samples':ground_samples},
      'diagnostics':{'lengthM':stations[-1],'ascentM':ascent,'descentM':descent,'grade100mMinPercentAtM':grade_min,'grade100mMaxPercentAtM':grade_max,
                     'minimumRawVertexCircumradiusMAtStation':min(radii),'vertexRadiusBelow10mCount':sum(r<10 for r,s in radii),'properXYSegmentCrossings':crossings,
                     'bridgeGates':bridge,'atGradeRoadMinusCoarseGroundRangeM':[min(atgrade),max(atgrade)]},
      'gates':['Validate all five raised-road features with actual bridge deck / clearance and terrain contact, F/R.','Refine terrain at road verge/hairpins and verify terrain seams and source Z uncertainty; no road alteration.','Native browser route-selection, both directions, gradient transition and real-world signs/scenery.','Source attribution accessible in ride and catalogue; no OSM source used here; if added, isolate and provide separate ODbL 1.0 source offer and attribution.','Only review-approved route may be exposed or trainer-enabled.']}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_folder',type=Path);p.add_argument('output_json',type=Path);a=p.parse_args()
    result=make_candidate(a.source_folder);a.output_json.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8');print(json.dumps(result['diagnostics'],indent=2))
