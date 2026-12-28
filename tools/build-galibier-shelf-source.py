"""One existing 1m IGN LiDAR HD MNT tile; exact at-grade source road link, local cut/toe evidence only."""
import argparse,pathlib,json,math,hashlib,base64
import numpy as np
from shapely.geometry import shape,box,mapping
from rasterio.features import rasterize
from rasterio.transform import from_origin
p=argparse.ArgumentParser();p.add_argument('--tiles',type=pathlib.Path,required=True);p.add_argument('--ign',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
E0,N0,E1,N1=968380,6447610,968490,6447700;W=E1-E0+1;H=N1-N0+1;O=[954495.8,6459032.305];file='ign-mnt-1m-968000-6447500.bil32';data=(a.tiles/file).read_bytes();job=next(q for q in json.loads((a.tiles/'manifest.json').read_text()) if q['file']==file);assert hashlib.sha256(data).hexdigest()==job['sha256'];h=np.frombuffer(data,dtype='<f4').reshape(500,500);x=np.arange(E0-968000,E1-968000+1);y=np.arange(6448000-N1,6448000-N0+1);arr=(h[y[:,None]-1,x[None,:]-1]+h[y[:,None]-1,x[None,:]]+h[y[:,None],x[None,:]-1]+h[y[:,None],x[None,:]])/4;assert np.isfinite(arr).all();raw=np.round((arr-2400)*100).astype('<i2');assert np.max(np.abs(raw*.01+2400-arr))<.0051
j=json.loads((a.ign/'manifest.json').read_text());source_id='troncon_de_route.2315075';rect=box(E0,N0,E1,N1);geoms=[];jobs=[];road=None
for name,buf in [('troncon_de_route',7),('batiment',12),('surface_hydrographique',12),('troncon_hydrographique',9),('construction_lineaire',6),('zone_de_vegetation',5)]:
 f='00-'+name+'.json';b=(a.ign/f).read_bytes();m=next(r for r in j['jobs'] if r['file']==f);assert hashlib.sha256(b).hexdigest()==m['sha256'];n=0
 for row in json.loads(b)['features']:
  if row['id']==source_id:
   assert row['properties']['position_par_rapport_au_sol']=='0' and row['properties']['largeur_de_chaussee']==5.5 and row['properties']['nombre_de_voies']==2;road=row;continue
  q=shape(row['geometry']);q=q if q.is_valid else q.buffer(0)
  if q.is_empty or not q.intersects(rect.buffer(buf)):continue
  geoms.append(q.buffer(buf));n+=1
 jobs.append({'file':f,'sha256':m['sha256'],'url':m['url'],'bufferM':buf,'features':n})
assert road;coords=road['geometry']['coordinates'];local=[(round(v[0]-O[0],3),round(O[1]-v[1],3),v[2]) for v in coords if E0-10<=v[0]<=E1+10 and N0-10<=v[1]<=N1+10];assert len(local)>6;mask=rasterize([(mapping(g),1) for g in geoms],out_shape=(H-1,W-1),transform=from_origin(E0,N1,1,1),all_touched=True,fill=0,dtype=np.uint8) if geoms else np.zeros((H-1,W-1),dtype=np.uint8)
source={'schema':'vride.galibier-shelf-source.v1','originEPSG2154':O,'boundsEPSG2154':[E0,N0,E1,N1],'width':W,'height':H,'stepM':1,'heightBaseM':2400,'scaleM':.01,'license':'IGN LiDAR HD MNT and BD TOPO, Licence Ouverte v2.0','sourceJob':job,'featureJobs':jobs,'sourceLink':{'id':source_id,'stableId':road['properties']['cleabs'],'widthM':5.5,'lanes':2,'groundPosition':0,'verticalPrecisionM':road['properties']['precision_altimetrique'],'horizontalPrecisionM':road['properties']['precision_planimetrique'],'localPoints':local},'heightSha256':hashlib.sha256(raw.tobytes()).hexdigest(),'maskSha256':hashlib.sha256(np.packbits(mask.ravel(),bitorder='little').tobytes()).hexdigest(),'protectedCells':int(mask.sum()),'ground':base64.b64encode(raw.tobytes()).decode(),'mask':base64.b64encode(np.packbits(mask.ravel(),bitorder='little').tobytes()).decode()};a.out.write_text('// IGN LiDAR HD MNT / BD TOPO, exact bounded derived 1m source support.\nexport const GALIBIER_SHELF=Object.freeze('+json.dumps(source,separators=(',',':'))+');\n');print({k:v for k,v in source.items() if k not in ('ground','mask','sourceJob','featureJobs')}, [(q['file'],q['features']) for q in jobs])
