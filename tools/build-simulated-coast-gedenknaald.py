"""Source-backed memorial point, mapped pavement, and public AHN relative sanity envelope."""
from pathlib import Path
import argparse,hashlib,json,numpy as np,rasterio
from shapely.geometry import shape,Point,Polygon
from shapely import transform
from pyproj import Transformer
A=argparse.ArgumentParser();A.add_argument('--bgt',type=Path,required=True);A.add_argument('--dtm',type=Path,required=True);A.add_argument('--dsm',type=Path,required=True);a=A.parse_args();root=Path(__file__).resolve().parents[1]
F=Transformer.from_crs(4326,28992,always_xy=True).transform
mFile=a.bgt/'78000_458000-straatmeubilair-0.json';pFile=a.bgt/'78000_458000-onbegroeidterreindeel-0.json'
def find(f,id):return next(j for j in json.loads(f.read_bytes())['features'] if j['id']==id and j['properties']['status']=='bestaand' and not j['properties']['eind_registratie'])
m=find(mFile,'47561046-f057-5a12-a405-c2724abf5595');p=find(pFile,'135bc888-af3b-52de-8ff5-ba53bc66c905');assert m['properties']['plus_type']=='kunstobject' and p['properties']['plus_fysiek_voorkomen']=='sierbestrating'
pt=transform(shape(m['geometry']),F,interleaved=False);plaza=transform(shape(p['geometry']),F,interleaved=False);assert plaza.covers(pt)
e,n=pt.x,pt.y;gps=Point(*F(4.2698077559648,52.105882969914));assert pt.distance(gps)<2
coords=list(plaza.exterior.coords)[:-1];axis=np.array(coords[1])-coords[0];axis/=np.linalg.norm(axis);ortho=np.array([-axis[1],axis[0]])
base=np.array([e,n])+np.array([axis*x+ortho*y for x,y in [(-2.55,-2.55),(2.55,-2.55),(2.55,2.55),(-2.55,2.55)]])
assert plaza.buffer(.03).covers(Polygon(base))
ring=[[round(float(x-e),5),round(float(n-y),5)]for x,y in base]
pts=[(x,y)for x in np.arange(e-5,e+5,.5)for y in np.arange(n-5,n+5,.5)]
with rasterio.open(a.dtm)as d,rasterio.open(a.dsm)as s:
 assert d.crs.to_epsg() in (28992,7415) and s.crs.to_epsg() in (28992,7415) and d.res==s.res==(.5,.5)
 dd=np.array([v[0]for v in d.sample(pts)]);ss=np.array([v[0]for v in s.sample(pts)]);r=np.array([np.hypot(x-e,y-n)for x,y in pts]);g=dd[(dd>-20)&(dd<80)&(r>3.5)];h=ss[(ss>-20)&(ss<80)&(r<3)];assert len(g)>100 and len(h)>70
 spread=float(np.ptp(g));peak=float(max(h)-np.median(g));assert spread<.25 and 16<peak<17
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
source={'name':'Gedenknaald landing Willem I in 1813','rceMonument':18112,'bgtPointId':m['id'],'bgtPlazaId':p['id'],'regionOriginRD':[round(e,5),round(n,5)],'boundsRD':[round(float(x),5)for x in Polygon(base).bounds],'ringXZ':ring,'plazaAreaM2':round(plaza.area,4),'officialGPSDistanceM':round(pt.distance(gps),4),'historicBaseWidthM':5.1,'heightM':14.5,'historicOriginalHeightM':16,'AHN6relativePeakM':round(peak,4),'AHN6relativeP98M':round(float(np.percentile(h,98)-np.median(g)),4),'groundSpreadM':round(spread,4),'sourceSHA256':{'BGTPoint':sha(mFile),'BGTPlaza':sha(pFile),'DTM':sha(a.dtm),'DSM':sha(a.dsm)},'sourceReference':['https://monumentenregister.cultureelerfgoed.nl/monumenten/18112','https://bkdh.nl/kunstwerken/gedenknaald-landing-willem-i/','https://www.scheveningentoenennu.nl/herdenking/1865/index.html'],'attribution':'PDOK BGT CC0, AHN6/PDOK CC BY 4.0 derived relative dimensions. Original representative landmark based on public historic description and Buitenkunst Den Haag documented dimensions; no copied photographs.'}
(root/'assets/simulated-coast-gedenknaald-source.mjs').write_text('// Exact mapped public artwork point and representative historical dimensions. No source absolute ground height.\nexport const COAST_GEDENKNAALD_SOURCE='+json.dumps(source,separators=(',',':'))+';\n',encoding='utf-8')
print(source)
