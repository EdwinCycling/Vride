"""Render-only clipping of source DTM triangles; does not modify road/terrain observations."""
import argparse,base64,json,pathlib,struct,zlib,math,hashlib
import numpy as np
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
from sellaronda_pordoi_corridor_proof import tracked_manifest_sha256

def run(out):
    def load(n):return json.loads((out/n).read_text())
    dtm=load('pordoi-seam-dtm-context.json'); pav=load('pordoi-seam-pavement-support.json');r=load('pordoi-native-qa-ribbon.json');proof=load('pordoi-corridor-source-check.json')
    origin=np.array([r['localRenderTransformSuggestion']['originE'],r['localRenderTransformSuggestion']['originN']])
    grid={}
    for t in dtm['tiles']:
        buf=zlib.decompress(base64.b64decode(t['data']));i=0
        while i<len(buf):
            row,col,count=struct.unpack_from('<HHH',buf,i);i+=6
            for j in range(count):
                h=struct.unpack_from('<f',buf,i)[0];i+=4
                e=t['transform'][2]+(col+j+.5)*t['transform'][0];n=t['transform'][5]+(row+.5)*t['transform'][4];grid[(math.floor(e*2),math.floor(n*2))]=h
    assert len(grid)==dtm['expectedCellCount']
    source=r['candidateAtGradeSamples'];f={s['stationProjectedM']:s['fit']['crossSlope'] for s in proof['sections'] if s.get('fit')}
    chain=[s['projectedChainageM'] for s in source]; heights=[s['observedAtGradeCandidateZ'] for s in source]; cross=[f[s] for s in chain]
    def ends(s):
        p=np.array(s['sourceAxisXY'])-origin;n=np.array(s['normalXY']);station=s['stationProjectedM'];z=np.interp(station,chain,heights);slope=np.interp(station,chain,cross)
        return [[*(p+n*d),z+slope*d] for d in (-s['pavementInteriorLeftM'],s['pavementInteriorRightM'])]
    def ground(e,n):
        e,n=np.array([e,n])+origin;x=math.floor(e*2-.5);y=math.floor(n*2-.5);u=e*2-.5-x;v=n*2-.5-y
        a,b,c,d=[grid[k] for k in ((x,y),(x+1,y),(x,y+1),(x+1,y+1))]
        return a+(b-a)*u+(c-a)*v if u+v<=1 else d+(c-d)*(1-u)+(b-d)*(1-v)
    quads=[]; cells=set();road=[];skirts=[];delta=[]; held=[]
    for a,b,l in zip(pav['sections'],pav['sections'][1:],pav['links']):
        if not l['clipSupported']:held.append(l['fromStation']);continue
        aa,ab=ends(a);ba,bb=ends(b);q=Polygon([aa[:2],ba[:2],bb[:2],ab[:2]])
        if not q.is_valid or q.area<=0:raise ValueError(l)
        quads.append(q);road.extend([aa,ba,ab,ab,ba,bb]);minx,miny,maxx,maxy=q.bounds
        for x in range(math.floor((minx+origin[0])*2-.5)-1,math.floor((maxx+origin[0])*2-.5)+2):
            for y in range(math.floor((miny+origin[1])*2-.5)-1,math.floor((maxy+origin[1])*2-.5)+2):cells.add((x,y))
        # Sample each boundary at <= .125m; skirts meet the original triangle surface.
        for p,q in ((aa,ba),(ab,bb)):
            breaks=np.linspace(0,1,1+max(8,math.ceil(np.linalg.norm(np.array(q[:2])-np.array(p[:2]))/.125)))
            # Add exact crossings with original terrain triangles (x,y,x+y lines at lattice offsets).
            p0=np.array(p[:2])+origin;q0=np.array(q[:2])+origin
            for v,w,off in ((p0[0]*2,q0[0]*2,.5),(p0[1]*2,q0[1]*2,.5),(sum(p0)*2,sum(q0)*2,0)):
                if abs(w-v)>1e-10:
                    breaks=np.r_[breaks,[(k+off-v)/(w-v) for k in range(math.ceil(min(v,w)-off),math.floor(max(v,w)-off)+1) if 0<(k+off-v)/(w-v)<1]]
            pts=[(np.array(p)+(np.array(q)-p)*t).tolist() for t in np.unique(breaks)]
            for u,v in zip(pts,pts[1:]):
                gu=[*u[:2],ground(*u[:2])];gv=[*v[:2],ground(*v[:2])];delta.extend([u[2]-gu[2],v[2]-gv[2]])
                skirts.extend([u,v,gu,gu,v,gv])
    footprint=unary_union(quads)
    # Exact overlay with the very same terrain triangles used by Three.
    skip=[];residual=[];removed=original=remain=0.;max_plane_error=0.
    for x,y in sorted(cells):
        kk=((x,y),(x+1,y),(x,y+1),(x+1,y+1))
        if not all(k in grid for k in kk):continue
        pts=[np.array([(k[0]+.5)/2-origin[0],(k[1]+.5)/2-origin[1],grid[k]]) for k in kk]
        for side,indices in enumerate(((0,1,2),(1,3,2))):
            a,b,c=[pts[j] for j in indices];tri=Polygon([a[:2],b[:2],c[:2]])
            if not tri.intersects(footprint):continue
            cut=tri.intersection(footprint)
            if cut.area<1e-10:continue
            skip.append([x,y,side]);left=tri.difference(footprint);original+=tri.area;removed+=cut.area;remain+=left.area
            coef=np.linalg.solve(np.array([[*p[:2],1] for p in (a,b,c)]),np.array([p[2] for p in (a,b,c)]))
            pieces=constrained_delaunay_triangles(left)
            for piece in pieces.geoms:
                if piece.area<1e-12:continue
                for xx,yy in list(piece.exterior.coords)[:3]:
                    z=float(coef@np.array([xx,yy,1]));max_plane_error=max(max_plane_error,abs(z-ground(xx,yy)));residual.append([xx,yy,z])
    assert abs(original-remain-removed)<1e-6 and abs(removed-footprint.area)<1e-5
    assert max_plane_error<1e-6
    result={'status':'local-render-only-not-ride','immutableSourceManifestHashes':{n:tracked_manifest_sha256(out/n) for n in ('pordoi-seam-dtm-context.json','pordoi-seam-pavement-support.json','pordoi-native-qa-ribbon.json','pordoi-corridor-source-check.json')},'originEN':origin.tolist(),'skipTriangleKeys':skip,'residualTriangleVertices':residual,'candidateRoadTriangleVertices':road,'verticalBoundarySkirtVertices':skirts,'heldLinkStartStations':held,'sourceFullPavementWidth':None,'stats':{'sourceCells':len(grid),'supportedLinks':len(quads),'heldLinks':len(held),'footprintAreaM2':footprint.area,'clippedTerrainAreaM2':removed,'maxOutsideSourcePlaneDeltaM':max_plane_error,'maxSeamVerticalDeltaM':max(abs(d) for d in delta),'originalIntersectedTriangles':len(skip),'clippedResidualTriangles':len(residual)//3,'roadTriangles':len(road)//3,'skirtsTriangles':len(skirts)//3,'sourceRoadElevationsChanged':False,'sourceGroundElevationsChanged':False}}
    # Float64 exact little-endian arrays; compressed to avoid a large repeated JSON geometry artifact.
    for name in ('residualTriangleVertices','candidateRoadTriangleVertices','verticalBoundarySkirtVertices'):
        vertices=np.asarray(result.pop(name),dtype='<f8')
        result[name+'Encoded']={'encoding':'zlib-base64-f64le-triplets-ENZ','count':len(vertices),'data':base64.b64encode(zlib.compress(vertices.tobytes(),9)).decode()}
    (out/'pordoi-seam-render-overlay.json').write_text(json.dumps(result,separators=(',',':'))+'\n');print(result['stats'])
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--out',required=True,type=pathlib.Path);run(p.parse_args().out)
