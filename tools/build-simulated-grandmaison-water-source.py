"""Rebuild representative Grand-Maison lake from authorized public IGN WFS snapshot and current virtual terrain.
Requires Python shapely 2.2/numpy. No network, source elevation retention or private input.
"""
import argparse,base64,hashlib,json,math,pathlib
import numpy as np
from shapely import constrained_delaunay_triangles
from shapely.geometry import shape,Polygon,Point
from shapely.ops import transform,unary_union
p=argparse.ArgumentParser();p.add_argument('--ign',type=pathlib.Path,required=True);p.add_argument('--terrain',type=pathlib.Path,default=pathlib.Path('assets/simulated-routes/france.json'));p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
raw=a.ign.read_bytes();data=json.loads(raw);feature=next(f for f in data['features'] if f['id']=='surface_hydrographique.937048');reg=json.loads(a.terrain.read_bytes());terrain=base64.b64decode(reg['terrain']);h=np.frombuffer(terrain,dtype='<i2').reshape((661,661));origin=(938000+reg['centerX'],6443000-reg['centerZ']);x0=z0=-19800;step=60
source=transform(lambda x,y,*unused:(x-origin[0],origin[1]-y),shape(feature['geometry']));assert source.is_valid

def poly_parts(g):
 if g.geom_type=='Polygon':yield g
 elif hasattr(g,'geoms'):
  for p in g.geoms:yield from poly_parts(p)

def ground(x,z):
 ix=int(math.floor((x-x0)/step));iz=int(math.floor((z-z0)/step));u=(x-x0)/step-ix;v=(z-z0)/step-iz;a,b,c,d=map(float,[h[iz,ix],h[iz+1,ix],h[iz+1,ix+1],h[iz,ix+1]])
 return a+(d-a)*u+(b-a)*v if u+v<=1 else c+(b-c)*(1-u)+(d-c)*(1-v)
level=1688.02;pieces=[];triangles=[]
for iz in range(math.floor((source.bounds[1]-z0)/step),math.floor((source.bounds[3]-z0)/step)+1):
 for ix in range(math.floor((source.bounds[0]-x0)/step),math.floor((source.bounds[2]-x0)/step)+1):
  x,z=x0+ix*step,z0+iz*step;a0=(x,z,float(h[iz,ix]));b=(x,z+step,float(h[iz+1,ix]));c=(x+step,z+step,float(h[iz+1,ix+1]));d=(x+step,z,float(h[iz,ix+1]));
  for t in ((a0,b,d),(b,c,d)):
   coords=[]
   for p,q in zip(t,t[1:]+t[:1]):
    if p[2]<=level:coords.append(p[:2])
    if (p[2]<=level)!=(q[2]<=level):
     u=(level-p[2])/(q[2]-p[2]);coords.append((p[0]+u*(q[0]-p[0]),p[1]+u*(q[1]-p[1])))
   if len(coords)<3:continue
   for p in poly_parts(Polygon(coords).intersection(source)):
    if p.area<=1e-5:continue
    pieces.append(p)
    for tri in constrained_delaunay_triangles(p).geoms:
     if tri.area>1e-5:triangles.append(tri)
water=unary_union(pieces);boundary=water.boundary
rings=[[[round(x,3),round(z,3)] for x,z in ring.coords] for p in poly_parts(source) for ring in [p.exterior,*p.interiors]]
shore=[[[round(x,3),round(z,3),round(ground(x,z),4)] for x,z in ring.coords] for p in poly_parts(water) for ring in [p.exterior,*p.interiors]]
T=[]
for tri in triangles:
 coords=list(tri.exterior.coords)[:3]
 if (coords[1][0]-coords[0][0])*(coords[2][1]-coords[0][1])-(coords[1][1]-coords[0][1])*(coords[2][0]-coords[0][0])>0:coords.reverse()
 t=[[round(x,3),round(z,3),round(boundary.distance(Point(x,z)),3)] for x,z in coords]
 if abs((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[1][1]-t[0][1])*(t[2][0]-t[0][0]))>1e-5:T.append(t)
s={'sourceId':feature['properties']['cleabs'],'featureId':feature['id'],'modified':feature['properties']['date_modification'],'origin':origin,'grid':[x0,z0,step,660,660],'terrainSHA256':hashlib.sha256(terrain).hexdigest(),'sourceAreaM2':round(source.area,3),'waterAreaM2':round(water.area,3),'sourceRings':rings,'shore':shore,'triangles':T,'sourceLicense':'IGN BD TOPO Licence Ouverte 2.0','waterY':1688.045,'clipY':level,'ignSnapshotSHA256':hashlib.sha256(raw).hexdigest(),'ignSource':'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3%3Asurface_hydrographique&BBOX=938000%2C6452500%2C950000%2C6466000%2CEPSG%3A2154&OUTPUTFORMAT=application%2Fjson&SRSNAME=EPSG%3A2154&COUNT=1000'}
a.out.write_text('// Generated from public IGN BD TOPO XY and existing virtual terrain (see docs). No source elevation.\nexport const SIMULATED_GRANDMAISON_WATER_SOURCE='+json.dumps(s,separators=(',',':'),ensure_ascii=False)+';\n',encoding='utf-8');print('Wrote',len(T),'rendered triangles, source area',source.area,'water area',water.area)
