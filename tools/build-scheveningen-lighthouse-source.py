"""Representative Scheveningen lighthouse source envelope from active public BGT + AHN.
3DBAG exact identity checked, its unreliable LoD2.2 geometry is deliberately NOT copied.
"""
from pathlib import Path
import argparse,json,hashlib,numpy as np,rasterio
from shapely.geometry import shape,Point
from shapely import transform as transform_shape
from pyproj import Transformer
A=argparse.ArgumentParser();A.add_argument('--bgt-cache',type=Path,required=True);A.add_argument('--dtm',type=Path,required=True);A.add_argument('--dsm',type=Path,required=True);A.add_argument('--bag3d',type=Path,required=True);a=A.parse_args();root=Path(__file__).resolve().parents[1]
BAG='0518100000303706';proj=Transformer.from_crs(4326,28992,always_xy=True).transform;found=[]
for f in a.bgt_cache.glob('78000_457000-pand-*.json'):
 for v in json.loads(f.read_bytes())['features']:
  pp=v['properties'];g=v.get('geometry')
  if pp.get('bag_pnd')!=BAG or pp.get('status')!='bestaand' or pp.get('eind_registratie') or pp.get('termination_date') or pp.get('relatieve_hoogteligging',0)!=0 or not g:continue
  q=transform_shape(shape(g),proj,interleaved=False);found.append((q,v,f))
assert len(found)==1,'Must resolve one active public footprint';q,feat,bgtfile=found[0];g=q.geoms[0] if q.geom_type=='MultiPolygon' and len(q.geoms)==1 else q;assert g.geom_type=='Polygon' and not g.interiors
ring=list(g.exterior.coords)[:-1];assert len(ring)==13;cx,cn=g.centroid.x,g.centroid.y;local=[[round(e-cx,5),round(cn-n,5)] for e,n in ring];shaft=g.simplify(.025,preserve_topology=True);assert len(shaft.exterior.coords)==13 and shaft.hausdorff_distance(g)<.025;shaftLocal=[[round(e-cx,5),round(cn-n,5)] for e,n in list(shaft.exterior.coords)[:-1]]
# Actual public ground around the monument, source only; no absolute source
# heights shipped into runtime placement. Relative height envelope from DSM.
pts=[]
for buffer in [1,2,3]:
 p=g.buffer(buffer);pts.extend([(p.exterior.interpolate(s).x,p.exterior.interpolate(s).y) for s in np.linspace(0,p.exterior.length,int(p.exterior.length/.5)+1)])
with rasterio.open(a.dtm) as ds:
 assert ds.crs.to_epsg() in (28992,7415) and ds.res==(0.5,0.5);z=np.array([v[0] for v in ds.sample(pts)]);z=z[(z>-20)&(z<80)];assert len(z)>100;nDtm=len(z);ground=float(np.median(z));groundSpread=float(np.ptp(z))
rd=[]
for e in np.arange(np.floor(g.bounds[0]*2)/2+.25,np.ceil(g.bounds[2]*2)/2,.5):
 for n in np.arange(np.floor(g.bounds[1]*2)/2+.25,np.ceil(g.bounds[3]*2)/2,.5):
  if g.covers(Point(e,n)):rd.append((e,n))
with rasterio.open(a.dsm) as ds:
 assert ds.crs.to_epsg() in (28992,7415) and ds.res==(0.5,0.5);z=np.array([v[0] for v in ds.sample(rd)]);good=z[(z>-20)&(z<80)];assert len(good)>=len(rd)*.98;relative=good-ground;robust=float(np.percentile(relative,98));peak=float(max(relative));
assert 36<robust<39 and 37<peak<40
j=json.loads(a.bag3d.read_bytes());attrs=j['feature']['CityObjects']['NL.IMBAG.Pand.'+BAG]['attributes'];assert attrs['status']=='Pand in gebruik' and attrs['b3_rmse_lod22']>10
# Model height rounded downward to 0.1m within robust measured upper envelope.
height=float(np.floor(robust*10)/10);assert 36.5<height<39
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
source={'name':'Scheveningen Vuurtoren','bagId':BAG,'rceMonument':18111,'regionOriginRD':[round(cx,5),round(cn,5)],'boundsRD':[round(v,5) for v in g.bounds],'footprintAreaM2':round(g.area,4),'ringXZ':local,'shaftRingXZ':shaftLocal,'heightM':height,'measuredRelative':{'DTMgroundSamples':int(len(z)),'DTMgroundSpreadM':round(groundSpread,4),'DSMfootprintSamples':int(len(good)),'DSMrelativeP98M':round(robust,4),'DSMrelativePeakM':round(peak,4)},'modelKind':'authored representative 12-sided cast iron lighthouse, exact active BGT footprint and AHN measured relative envelope, not 3DBAG mesh or measured lantern details','sourceStatus':{'BGT':'bestaand, active registration, ground-level','3DBAG':'Pand in gebruik','3DBAGLoD22RejectedRMSE':attrs['b3_rmse_lod22']},'sourceSHA256':{'BGT':sha(bgtfile),'DTM':sha(a.dtm),'DSM':sha(a.dsm),'3DBAGIdentity':sha(a.bag3d)},'sourceReference':['https://monumentenregister.cultureelerfgoed.nl/monumenten/18111','https://www.rijkswaterstaat.nl/water/projectenoverzicht/vuurtoren-scheveningen','https://www.nationaalarchief.nl/onderzoeken/archief/2.12.34/beschrijving/context','https://api.3dbag.nl/collections/pand/items/NL.IMBAG.Pand.'+BAG], 'attribution':'PDOK BGT CC0, AHN6/PDOK CC BY 4.0 (derived relative dimensions); 3DBAG by TU Delft 3D Geoinformation Research Group and 3DGI CC BY 4.0 (identity and rejected quality only); original representative styling informed by RCE, RWS and Nationaal Archief; no copied image or source mesh'}
# Fix count of valid DTM boundary samples, stored before DSM reuse.
source['measuredRelative']['DTMgroundSamples']=nDtm
p=root/'assets/simulated-coast-scheveningen-lighthouse-source.mjs';p.write_text('// Derived public measured footprint and relative height envelope. No source mesh or absolute heights.\nexport const SCHEVENINGEN_LIGHTHOUSE_SOURCE='+json.dumps(source,separators=(',',':'))+';\n',encoding='utf-8');print(source)
