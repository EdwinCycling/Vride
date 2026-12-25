"""Independent official ground and road proximity evidence; no actual road elevation claim."""
import argparse, pathlib, json, sqlite3, hashlib, math
import rasterio
from pyproj import Transformer
from shapely import from_wkb
from shapely.geometry import shape, Point
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

def main():
 p=argparse.ArgumentParser();p.add_argument('--raw',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
 paths={f:a.raw/f for f in ('tin-sella.tif','bz-roads.json','bz-bridges.json','viabilita_gestione_pat.gpkg')}; shas={f:hashlib.sha256(g.read_bytes()).hexdigest() for f,g in paths.items()}
 source=json.loads((a.out/'sellaronda-osm-source.json').read_text()); candidate=json.loads((a.out/'sellaronda-candidate.json').read_text()); nodes={e['id']:e for e in source['elements'] if e['type']=='node'}
 ids=sorted({n for d in candidate['directions'].values() for n in d['nodeIds']}); t=Transformer.from_crs(4326,32632,always_xy=True); loc={i:t.transform(nodes[i]['lon'],nodes[i]['lat']) for i in ids}; points=[Point(loc[i]) for i in ids]
 with rasterio.open(paths['tin-sella.tif']) as dem:
  assert dem.crs.to_epsg()==32632 and dem.res==(10,10)
  pixels=dem.read(1); cells={}; missing=[]
  for i,(x,y) in loc.items():
   row,col=dem.index(x,y)
   z=float(pixels[row,col]) if 0<=row<dem.height and 0<=col<dem.width else None
   if z is None or not math.isfinite(z) or z==dem.nodata: missing.append(i);continue
   cells[(row,col)]=z
  assert not missing,missing
  ground={'license':'CC BY 4.0','attribution':'Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023), TINITALY 1.1, DOI 10.13127/tinitaly/1.1','kind':'ground-only, not roadway/bridge/tunnel heights','sourceUrl':'https://tinitaly.pi.ingv.it/TINItaly_1_1/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=TINItaly_1_1__tinitaly_dem&subset=E%28710390%2C722620%29&subset=N%285150480%2C5160360%29&format=image%2Ftiff','sha256':shas['tin-sella.tif'],'epsg':32632,'transform':list(dem.transform)[:6],'width':dem.width,'height':dem.height,'nodata':dem.nodata,'samplesRowColMeters':[[r,c,z] for (r,c),z in sorted(cells.items())]}
  ground_stats={'coveredRoadNodes':len(loc)-len(missing),'noDataRoadNodes':len(missing),'uniqueGroundCells':len(cells),'minGroundM':min(cells.values()),'maxGroundM':max(cells.values())}
  for label,d in candidate['directions'].items():
   zs=[cells[dem.index(*loc[i])] for i in d['nodeIds']]; ground_stats[label]={'rawPositiveGroundDeltaM':round(sum(max(y-x,0) for x,y in zip(zs,zs[1:])),1),'rawPositiveGroundDeltaWarning':'not climbing meters; noisy 10m ground samples'}
   for marker in d['passes']:
    print(label,marker['name'],cells[dem.index(*loc[marker['roadNodeId']])],marker['markerElevationTag'])
 (a.out/'sellaronda-ground-cells.json').write_text(json.dumps(ground,separators=(',',':'))+'\n')
 # Local 2-D official road proximity, never use as a replacement for OSM road coordinates.
 bz=json.loads(paths['bz-roads.json'].read_text(encoding='utf-8-sig')); bzlines=[]
 for f in bz['features']:
  p=f['properties']; c=(p.get('CATEGORY') or '').split(', ')
  if 'SS' in c and f['geometry'] and p.get('IS_MAIN_ROAD')==1: bzlines.append(transform(t.transform,shape(f['geometry'])))
 tn=sqlite3.connect(paths['viabilita_gestione_pat.gpkg']); tr=Transformer.from_crs(25832,32632,always_xy=True)
 tnlines=[]
 for blob,ref in tn.execute('select shape,cod_ser from viabilita_gestione_pat_v where cod_ser in (?,?,?)',('SS 48','SS 242','SS 243')):
  if blob:
   h=8+{0:0,1:32,2:48,3:48,4:64}[(blob[3]>>1)&7]; tnlines.append(transform(tr.transform,from_wkb(blob[h:])))
 print('official lines',len(bzlines),len(tnlines))
 def prox(lines):
  if not lines:return [math.inf]*len(points)
  tree=STRtree(lines); return [points[i].distance(lines[int(j)]) for i,j in enumerate(tree.nearest(points))]
 bd=prox(bzlines);td=prox(tnlines); combined=[min(x,y) for x,y in zip(bd,td)]
 stats={'ground':ground_stats,'officialRoadProximity':{'samples':len(points),'bolzanoWithin15m':sum(x<=15 for x in bd),'trentoWithin15m':sum(x<=15 for x in td),'combinedWithin15m':sum(x<=15 for x in combined),'combinedWithin30m':sum(x<=30 for x in combined),'warning':'distance is to official 2-D same-network state road sources; Veneto official source unavailable; not coverage certification'},'structures':{k:{'edgeCount':len(d['rigidStructures']),'wayIds':sorted(set(e['wayId'] for e in d['rigidStructures']))} for k,d in candidate['directions'].items()},'rawOfficialInputHashes':shas}
 # Bridge catalogue is corroboration only. Explicit property allowlist; never export images/URLs.
 from shapely.geometry import LineString
 structures={}
 for direction in candidate['directions'].values():
  for edge in direction['rigidStructures']:
   if edge['bridge']:
    idx=edge['edgeIndex']; n1,n2=direction['nodeIds'][idx:idx+2];structures.setdefault(edge['wayId'],[]).append(LineString([loc[n1],loc[n2]]))
 bridge_matches=[]
 for feat in json.loads(paths['bz-bridges.json'].read_text(encoding='utf-8-sig'))['features']:
  if not feat['geometry']:continue
  geom=transform(t.transform,shape(feat['geometry'])); dd,wid=min((geom.distance(line),wid) for wid,lines in structures.items() for line in lines)
  if dd<=20:
   props=feat['properties'];bridge_matches.append({'officialId':props['ID'],'roadCode':props['CODE_IT'],'stationKm':props['ADMINISTRATIVE_KM'],'maxSpanM':props['MAX_LIGHT'],'nearestOsmBridgeWay':wid,'distanceM':round(dd,2)})
 stats['bolzanoBridgeCorroboration']=bridge_matches
 # Village marker corroboration: nearest source road node, not fabricated position on road.
 markers=[]
 for n in source['elements']:
  if n['type']!='node' or n.get('tags',{}).get('place') not in ('town','village','hamlet'):continue
  xy=t.transform(n['lon'],n['lat']);i=min(ids,key=lambda i:math.dist(xy,loc[i]));d=math.dist(xy,loc[i]);
  if d<650:markers.append({'osmNodeId':n['id'],'name':n['tags'].get('name'),'place':n['tags']['place'],'nearestRoadNode':i,'distanceMeters':round(d,1)})
 stats['villages']=markers; print(json.dumps(stats,ensure_ascii=True,indent=2)); (a.out/'sellaronda-source-check.json').write_text(json.dumps(stats,ensure_ascii=True,indent=2)+'\n')
if __name__=='__main__': main()
