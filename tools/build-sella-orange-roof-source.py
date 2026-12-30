import argparse,json,pathlib,math,base64,hashlib,struct
from shapely.geometry import shape,Point
from shapely.geometry.polygon import orient
from shapely import constrained_delaunay_triangles
parser=argparse.ArgumentParser(description='Build original representative orange roof from exact BZ CC0 source footprint');parser.add_argument('--source-file',type=pathlib.Path,required=True);parser.add_argument('--out',type=pathlib.Path,required=True);args=parser.parse_args();src=args.source_file;assert src.name=='building-720000-5159000.json'; q=next(x for x in json.loads(src.read_text())['features'] if x['properties']['ID']==1151201); polygon=orient(shape(q['geometry']),sign=1);assert polygon.is_valid and not polygon.interiors; O=[716527.4756763623,5155429.7860590685]; eave=7.45; rise=3.4; slope=.46
# Original representative hipped roof: a continuous distance-to-eaves shape,
# reproducing neither photographs nor survey heights. Multiple wings follow
# the exact source footprint; all roof triangles and walls remain inside it.
roofH=lambda p:eave+min(rise,slope*polygon.boundary.distance(Point(*p)))
pt=lambda p,y:[p[0]-O[0],y,O[1]-p[1]]
wall=[];roof=[];tri_area=0.;peak=0.
for A,B in zip(polygon.exterior.coords[:-1],polygon.exterior.coords[1:]):wall+=pt(A,0)+pt(B,0)+pt(B,eave)+pt(A,0)+pt(B,eave)+pt(A,eave)
def mid(a,b):return ((a[0]+b[0])/2,(a[1]+b[1])/2)
# One shared subdivision depth for all constrained triangles, including seams.
triangles=[list(orient(p,sign=1).exterior.coords)[:3] for p in constrained_delaunay_triangles(polygon).geoms]
max_edge=max(math.dist(a,b) for t in triangles for a,b in zip(t,t[1:]+t[:1]));depth=math.ceil(math.log2(max_edge/2.5));
def emit_uniform(a,b,c,n):
 if n==0:
  y=[roofH(p) for p in (a,b,c)];global peak,tri_area;peak=max(peak,*y);roof.extend(sum((pt(p,h) for p,h in zip((a,b,c),y)),[]));tri_area+=abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2;return
 ab,bc,ca=mid(a,b),mid(b,c),mid(c,a)
 for t in [(a,ab,ca),(ab,b,bc),(ca,bc,c),(ab,bc,ca)]:emit_uniform(*t,n-1)
for t in triangles:emit_uniform(*t,depth)
assert abs(tri_area-polygon.area)<.001,(tri_area,polygon.area)
make=lambda a:base64.b64encode(struct.pack('<'+'f'*len(a),*a)).decode();id='bz-'+hashlib.sha256(b'BZ-ring-1151201').hexdigest()[:12];row={'id':id,'sourceId':1151201,'sourceZone':'Corvara','zone':'Corvara','use':q['properties']['CURRENT_USE'],'packet':src.name,'sourceAreaM2':polygon.area,'sourceFootprint':[[round(x-O[0],5),round(O[1]-y,5)] for x,y in polygon.exterior.coords[:-1]],'representativeEaveM':eave,'representativeRoofRiseM':round(peak-eave,3),'roofType':'hipped','roofStyle':'terracotta','foundationCapM':1.30,'wall':make(wall),'roof':make(roof)};source={'originEPSG25832':O,'sourceBuildings':1,'sourceFiles':[{'file':src.name,'sha256':hashlib.sha256(src.read_bytes()).hexdigest()}],'representativeHeights':True,'visualOnly':True,'sourceRoofReference':'AGEA 2023 orthophoto 1m tile 720000/5159000, orange multi-wing hipped representative roof; no measured roof height','buildings':[row]};out=args.out;out.write_text('// Exact BZ CC0 footprint with original source-inspired representative roof.\nexport const SELLA_ORANGE_ROOF_SOURCE='+json.dumps(source,separators=(',',':'))+';\n',encoding='utf-8');print(id,'area',polygon.area,'roof tris',len(roof)//9,'eave',eave,'rise',peak-eave,'bytes',out.stat().st_size)
